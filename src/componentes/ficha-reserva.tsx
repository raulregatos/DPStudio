import { DateTime } from "luxon";
import Link from "next/link";
import { notFound } from "next/navigation";
import { diasAbiertos, type Intervalo } from "@/dominio/disponibilidad";
import { dinero, duracionMin, fechaHora } from "@/dominio/formato";
import { precioReserva, sesionConExtras } from "@/dominio/precios";
import { DIAS_PARA_MARCAR_AUSENCIA, ESTADOS_PENDIENTES, ESTADOS_QUE_BLOQUEAN } from "@/dominio/tipos";
import { cancelacionEnPlazo, pideAsistencia } from "@/dominio/transiciones";
import { conflictosManuales } from "@/servicios/agenda";
import { enlaceChat, enlacePerfil, textoCausa, textoSenal, type Reserva } from "@/servicios/avisos";
import { leerAjustes, type Ajustes, type Ctx } from "@/servicios/contexto";
import { antecedentes, caducarVencidas, leerHistorial, leerReserva, type Antecedentes, type Ficha } from "@/servicios/reservas";
import { Cuando } from "./cuando";
import { Desplegable, Formulario, type AccionFormulario } from "./formulario";
import { PistaReserva } from "./pista-reserva";

const HISTORIAL: Record<string, string> = {
  solicitar: "El cliente envió la solicitud",
  confirmar: "Confirmaste la sesión",
  pedir_senal: "Pediste una señal",
  proponer: "Propusiste otra hora",
  rechazar: "Rechazaste la solicitud",
  senal_recibida: "Marcaste la señal como recibida",
  senal_no_llegada: "Dijiste que la señal no había llegado",
  cancelar_cliente: "El cliente canceló",
  cancelar_productor: "Cancelaste la sesión",
  cancelar_peticion: "El cliente te pidió cancelar fuera de plazo, y lo hiciste",
  no_presentado: "Marcaste que no se presentó",
  aceptar_propuesta: "El cliente aceptó la otra hora",
  rechazar_propuesta: "El cliente rechazó la otra hora",
  he_pagado: "El cliente dijo que había pagado",
  asistire: "El cliente confirmó que viene",
  caducar: "Venció el plazo",
  realizar: "Terminó la sesión",
  avisar_mitad: "Te recordamos que faltaba tu respuesta",
  recordar: "Enviamos el recordatorio al cliente",
  avisar_sin_respuesta: "Te avisamos de que no había contestado",
  aviso_simple: "Enviamos el aviso del día anterior",
  recrear: "Recuperaste la reserva caducada",
};

export function situacion(r: Reserva, a: Ajustes): string {
  const limite = r.venceEn ? fechaHora(r.venceEn, a.reglas.zona) : "";
  switch (r.estado) {
    case "solicitada":
      return r.propuestaPendiente
        ? `Has propuesto esta hora. El cliente puede aceptarla hasta el ${limite}.`
        : `Responde antes del ${limite} o el hueco se liberará.`;
    case "esperando_senal":
      return r.senalDeclaradaEn
        ? `Dice que ha pagado ${dinero(r.senalImporte ?? 0)}. Compruébalo en tu cuenta antes del ${limite}.`
        : `Le has pedido una señal de ${dinero(r.senalImporte ?? 0)}. Puede enviarla hasta el ${limite}.`;
    case "confirmada":
      return [
        "Sesión confirmada.",
        r.senalRecibidaEn && `Señal de ${dinero(r.senalImporte ?? 0)} recibida.`,
        r.asistenciaEn ? "El cliente ha dicho que viene." : pideAsistencia(r) && "Aún no ha contestado al recordatorio.",
      ].filter(Boolean).join(" ");
    case "realizada":
      return "Sesión realizada.";
    case "no_presentado":
      return ["No se presentó.", textoSenal(r, "productor")].join(" ");
    case "rechazada":
      return ["Rechazaste esta solicitud.", r.motivo].filter(Boolean).join(" ");
    case "caducada":
      return textoCausa(r.causa, "productor", a);
    case "cancelada":
      return [
        r.canceladaPor === "cliente" ? "El cliente ha cancelado" : "Has cancelado",
        r.tardia ? " con poca antelación. " : ". ",
        textoSenal(r, "productor"),
      ].join("");
  }
}

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/**
 * Ficha del productor. Con `directo` se ha abierto desde un email, sin entrar en el panel:
 * solo permite responder, y cuando ya está resuelta no enseña los datos del cliente.
 */
export async function FichaReserva({
  ctx,
  id,
  accion,
  directo = false,
}: {
  ctx: Ctx;
  id: string;
  accion: (nombre: string) => AccionFormulario;
  directo?: boolean;
}) {
  await caducarVencidas(ctx);
  const ficha = await leerReserva(ctx, id);
  if (!ficha) notFound();
  const { reserva: r, cliente: c } = ficha;
  const a = await leerAjustes(ctx);
  const z = a.reglas.zona;
  const cabecera = (
    <div>
      {!directo && (
        <Link href="/panel" className="enlace inline-flex min-h-11 items-center">
          Volver a la agenda
        </Link>
      )}
      <h1 className="mt-2">
        {c.nombre}, {sesionConExtras(r.tipoNombre, r.extras).toLowerCase()}
      </h1>
      <p className="mt-2 max-w-[60ch] text-tenue">{situacion(r, a)}</p>
    </div>
  );
  const cuando = (
    <section className="grid grid-cols-1 gap-3">
      <Cuando inicio={r.inicio} fin={r.fin} zona={z} />
      <PistaReserva reserva={r} reglas={a.reglas} />
    </section>
  );
  const alPanel = (
    <Link href={`/panel/reservas/${r.id}`} className="enlace inline-flex min-h-11 w-fit items-center">
      Abrir en el panel
    </Link>
  );
  if (directo && !ESTADOS_PENDIENTES.includes(r.estado))
    return (
      <div className="grid grid-cols-1 gap-7">
        {cabecera}
        {cuando}
        {alPanel}
      </div>
    );

  const [previas, historial] = await Promise.all([
    antecedentes(ctx, [c.id], a.reglas.conservacionMeses),
    leerHistorial(ctx, r.id),
  ]);
  const activa = ESTADOS_QUE_BLOQUEAN.includes(r.estado);
  // Sin conexión con el calendario, la ficha sigue abriéndose.
  const otros = activa ? await conflictosManuales(ctx, r).catch(() => []) : [];

  return (
    <div className="@container grid grid-cols-1 gap-7">
      {cabecera}
      {cuando}
      <DetalleReserva ficha={ficha} ajustes={a} ahora={ctx.ahora} previas={previas(c.id)} otros={otros} accion={accion} directo={directo} />
      {directo ? (
        alPanel
      ) : (
        <section>
          <h2>Qué ha pasado</h2>
          <ol className="mt-3 grid gap-1.5">
            {historial.map((h) => (
              <li key={h.id} className="grid sm:grid-cols-[17rem_1fr]">
                <time className="text-tenue tabular-nums" dateTime={h.en.toISOString()}>
                  {fechaHora(h.en, z)}
                </time>
                {HISTORIAL[h.accion] ?? h.accion}
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

/** Qué se sabe del cliente y todo lo que se puede hacer. Lo comparten la ficha y la lista del panel. */
export function DetalleReserva({
  ficha: { reserva: r, cliente: c },
  ajustes: a,
  ahora,
  previas,
  otros,
  accion,
  directo = false,
  enLista = false,
}: {
  ficha: Ficha;
  ajustes: Ajustes;
  ahora: Date;
  previas: Antecedentes;
  /** Lo que tiene en su calendario a la misma hora. */
  otros: Intervalo[];
  accion: (nombre: string) => AccionFormulario;
  directo?: boolean;
  /** En la lista, aceptar y el aviso de que coincide con otro evento ya están a la vista. */
  enLista?: boolean;
}) {
  const z = a.reglas.zona;
  const activa = ESTADOS_QUE_BLOQUEAN.includes(r.estado);
  const precio = precioReserva(r);
  const sugerida = precio === null ? "" : String(Math.round((precio * a.reglas.porcentajeSenal) / 10_000));
  const porResponder = r.estado === "solicitada" && !r.propuestaPendiente;
  const empezada = ahora >= r.inicio;
  const puedeMarcarAusencia =
    (r.estado === "realizada" || (r.estado === "confirmada" && empezada)) &&
    ahora.getTime() <= r.fin.getTime() + DIAS_PARA_MARCAR_AUSENCIA * 86_400_000;
  const visto = otros.length > 0 && <input type="hidden" name="visto" value="1" />;
  const minutos = (r.fin.getTime() - r.inicio.getTime()) / 60_000;
  const local = DateTime.fromJSDate(r.inicio, { zone: z });
  const dias = diasAbiertos(a.reglas, ahora);

  return (
    <>
      {!enLista && otros.length > 0 && (
        <p className="aviso">
          Ya tienes algo en tu calendario a esa hora. Si sigues, se solaparán.
        </p>
      )}
      {!directo && r.desajuste && activa && (
        <section className="panel grid gap-3">
          <h2>{r.desajuste === "borrado" ? "Has borrado este evento del calendario" : "Has movido este evento en el calendario"}</h2>
          <p className="max-w-[60ch]">
            La reserva sigue igual y el cliente no sabe nada. Devuelve el evento a su sitio, o usa las opciones de abajo
            para cambiar la reserva.
          </p>
          <Formulario accion={accion("restaurar")} boton="Devolverlo a su sitio" clase="boton boton-claro" />
        </section>
      )}

      <section className="grid grid-cols-2 gap-x-6 gap-y-4 @lg:grid-cols-3">
        <div className="col-span-full empty:hidden">
          {r.descripcion && <p className="max-w-[65ch] whitespace-pre-line">«{r.descripcion}»</p>}
          {r.referenciaUrl && (
            <a className="enlace mt-1 inline-block break-all" href={r.referenciaUrl} target="_blank" rel="noreferrer nofollow">
              {r.referenciaUrl}
            </a>
          )}
        </div>
        <div>
          <p className="text-tenue">Antes contigo</p>
          <p>
            {previas.realizadas + previas.ausencias + previas.tardias === 0
              ? "Es su primera vez."
              : [
                  plural(previas.realizadas, "sesión realizada", "sesiones realizadas"),
                  plural(previas.ausencias, "ausencia", "ausencias"),
                  previas.tardias > 0 && plural(previas.tardias, "cancelación tardía", "cancelaciones tardías"),
                ].filter(Boolean).join(", ")}
          </p>
        </div>
        {precio !== null && (
          <div>
            <p className="text-tenue">Precio orientativo</p>
            <p>{dinero(precio)}</p>
          </div>
        )}
        <div className="@max-lg:col-span-full">
          <p className="text-tenue">Contacto</p>
          <p className="break-words">
            <a className="enlace" href={enlacePerfil(c.instagram)} target="_blank" rel="noreferrer">
              @{c.instagram}
            </a>
            <br />
            <a className="enlace" href={`mailto:${c.email}`}>
              {c.email}
            </a>
          </p>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4">
        <div className="grid gap-3 sm:flex sm:flex-wrap sm:items-start">
          {!enLista && porResponder && (
            <Formulario accion={accion("confirmar")} boton={otros.length ? "Aceptar de todas formas" : "Aceptar"}>
              {visto}
            </Formulario>
          )}
          {r.estado === "esperando_senal" && !(enLista && r.senalDeclaradaEn) && <Formulario accion={accion("senal_recibida")} boton="Señal recibida" />}
          {r.estado === "esperando_senal" && r.senalDeclaradaEn && (
            <Formulario accion={accion("senal_no_llegada")} boton="No me ha llegado" clase="boton boton-claro" />
          )}
          <a className="boton boton-claro" href={enlaceChat(c.instagram)} target="_blank" rel="noreferrer">
            Hablar por Instagram
          </a>
        </div>

        <div className="empty:hidden">
          {porResponder && a.usaSenal && (
            <Desplegable titulo="Pedir señal">
              <p className="max-w-[60ch]">
                El cliente recibirá tus instrucciones de pago. Cuando te llegue el dinero, vuelve aquí y márcalo.
              </p>
              <Formulario accion={accion("pedir_senal")} boton="Pedir señal">
                {visto}
                <CampoImporte valor={sugerida} obligatorio />
              </Formulario>
            </Desplegable>
          )}
          {r.estado === "solicitada" && (
            <Desplegable titulo="Proponer otra hora">
              <p className="max-w-[60ch]">El hueco actual quedará libre y guardaremos el nuevo hasta que el cliente conteste.</p>
              <Formulario accion={accion("proponer")} boton="Proponer esta hora">
                <div className="grid gap-4 @lg:grid-cols-3">
                  <label className="grid gap-1.5">
                    <span className="font-semibold">Día</span>
                    <input className="campo" type="date" name="fecha" required defaultValue={local.toISODate()!} min={dias[0]} />
                  </label>
                  <label className="grid gap-1.5">
                    <span className="font-semibold">Empieza a las</span>
                    <input className="campo" type="time" name="hora" step={900} required defaultValue={local.toFormat("HH:mm")} />
                  </label>
                  <label className="grid gap-1.5">
                    <span className="font-semibold">Dura</span>
                    <select className="campo" name="minutos" defaultValue={minutos}>
                      {duraciones(a.reglas.duracionMinH, a.reglas.duracionMaxH, minutos).map((m) => (
                        <option key={m} value={m}>
                          {duracionMin(m)}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                {a.usaSenal && <CampoImporte valor="" />}
              </Formulario>
            </Desplegable>
          )}
          {r.estado === "solicitada" && (
            <Desplegable titulo="Rechazar">
              <Formulario accion={accion("rechazar")} boton="Rechazar la solicitud" clase="boton boton-rec">
                <Motivo />
              </Formulario>
            </Desplegable>
          )}
          {!directo && (r.estado === "confirmada" || r.estado === "esperando_senal") && !empezada && (
            <Desplegable titulo="Cancelar">
              <p className="max-w-[60ch]">
                Avisaremos al cliente y el hueco quedará libre.
                {(r.senalRecibidaEn || r.senalDeclaradaEn) &&
                  ` Tendrás que devolverle la señal de ${dinero(r.senalImporte ?? 0)} si te ha llegado.`}
              </p>
              <Formulario accion={accion("cancelar")} boton="Cancelar la reserva" clase="boton boton-rec">
                {r.estado === "confirmada" && !cancelacionEnPlazo(r, ahora) && (
                  <label className="flex items-start gap-2">
                    <input type="checkbox" name="a_peticion" className="mt-0.5 size-5 shrink-0" />
                    <span>
                      Me lo ha pedido el cliente fuera de plazo. Queda en su historial
                      {r.senalRecibidaEn && " y puedes quedarte la señal"}.
                    </span>
                  </label>
                )}
                <Motivo />
              </Formulario>
            </Desplegable>
          )}
          {puedeMarcarAusencia && (
            <Desplegable titulo="No se presentó">
              <p className="max-w-[60ch]">Lo verás la próxima vez que pida sesión. No se puede deshacer.</p>
              <Formulario accion={accion("no_presentado")} boton="Marcar que no se presentó" clase="boton boton-rec" />
            </Desplegable>
          )}
          {r.estado === "caducada" && !empezada && (
            <Desplegable titulo="Recuperar la reserva">
              <p className="max-w-[60ch]">
                Si al final quieres darle la sesión, quedará confirmada a la misma hora, siempre que siga libre.
                {r.senalImporte !== null && ` Se marcará como recibida la señal de ${dinero(r.senalImporte)}.`}
              </p>
              <Formulario accion={accion("recrear")} boton="Recuperar y confirmar" />
            </Desplegable>
          )}
        </div>
      </section>
    </>
  );
}

function duraciones(minH: number, maxH: number, actual: number): number[] {
  const lista = new Set([actual]);
  for (let m = minH * 60; m <= maxH * 60; m += 30) lista.add(m);
  return [...lista].sort((x, y) => x - y);
}

const CampoImporte = ({ valor, obligatorio = false }: { valor: string; obligatorio?: boolean }) => (
  <label className="grid max-w-60 gap-1.5">
    <span className="font-semibold">{obligatorio ? "Importe en euros" : "Señal en euros (opcional)"}</span>
    <input className="campo" name="importe" inputMode="decimal" defaultValue={valor} required={obligatorio} />
  </label>
);

const Motivo = () => (
  <label className="grid gap-1.5">
    <span className="font-semibold">Mensaje para el cliente (opcional)</span>
    <textarea className="campo" name="motivo" rows={2} maxLength={500} />
  </label>
);
