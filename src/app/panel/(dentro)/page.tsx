import Link from "next/link";
import { AgendaProductor, FilaReserva, RespuestaRapida, type Bloque } from "@/componentes/agenda-productor";
import { DetalleReserva, situacion } from "@/componentes/ficha-reserva";
import { Desplegable } from "@/componentes/formulario";
import { dinero, fechaCorta, hora, precioSesion } from "@/dominio/formato";
import { ESTADOS_QUE_BLOQUEAN, type Estado } from "@/dominio/tipos";
import { pideAsistencia } from "@/dominio/transiciones";
import { faltaPorHacer } from "@/servicios/puesta";
import { leerPanel, type Ficha } from "@/servicios/reservas";
import { paginaDelProductor } from "@/servicios/sesion-web";
import { accionProductor } from "./acciones";

export const dynamic = "force-dynamic";

const CERRADA: Partial<Record<Estado, string>> = {
  realizada: "Realizada",
  no_presentado: "No se presentó",
  rechazada: "Rechazada",
  caducada: "Caducada",
  cancelada: "Cancelada",
};

const esperaRespuesta = ({ reserva: r }: Ficha) =>
  (r.estado === "solicitada" && !r.propuestaPendiente) || (r.estado === "esperando_senal" && r.senalDeclaradaEn !== null);

export default async function Agenda() {
  const ctx = await paginaDelProductor("/panel");
  const { ajustes: a, activas, cerradas, previas, agenda, propios } = await leerPanel(ctx);
  const falta = await faltaPorHacer(ctx, a);
  const z = a.reglas.zona;
  const porResponder = activas
    .filter(esperaRespuesta)
    .sort((x, y) => (x.reserva.venceEn?.getTime() ?? 0) - (y.reserva.venceEn?.getTime() ?? 0));
  const delCliente = activas.filter((f) => f.reserva.estado !== "confirmada" && !esperaRespuesta(f));
  const confirmadas = activas.filter((f) => f.reserva.estado === "confirmada");
  const limite = (f: Ficha) => (f.reserva.venceEn ? `antes del ${fechaCorta(f.reserva.venceEn, z)}, ${hora(f.reserva.venceEn, z)}` : "");

  const bloques = agenda.colocadas.map(({ cosa, fecha, desde, hasta, nivel }): Bloque => {
    const sitio = { fecha, desde, hasta, nivel };
    if (!cosa.reserva) return { ...sitio, id: cosa.evento.id, reserva: false, titulo: cosa.evento.titulo, detalle: "", aspecto: "propio" };
    const { reserva: r, cliente: c } = cosa.ficha;
    const pendiente = r.estado === "solicitada" || r.estado === "esperando_senal";
    return { ...sitio, id: r.id, reserva: true, titulo: `@${c.instagram}`, detalle: r.tipoNombre, aspecto: pendiente ? "pendiente" : "firme" };
  });

  const fila = (f: Ficha, nota: string) => {
    const { reserva: r, cliente: c } = f;
    const otros = ESTADOS_QUE_BLOQUEAN.includes(r.estado) ? (propios ?? []).filter((e) => e.inicio < r.fin && e.fin > r.inicio) : [];
    const rapida = esperaRespuesta(f);
    const precio = r.precioHora === null ? null : precioSesion(r.precioHora, r.inicio, r.fin);
    const cuando = `${fechaCorta(r.inicio, z)}, ${hora(r.inicio, z)}-${hora(r.fin, z)}`;
    return (
      <FilaReserva
        key={r.id}
        id={r.id}
        resumen={
          <span className="grid min-w-0 gap-0.5">
            <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
              <strong className="font-bold break-all">@{c.instagram}</strong>
              <span>{c.nombre}</span>
            </span>
            <span className="tabular-nums">{cuando}</span>
            <span className="text-tenue">
              {r.tipoNombre}
              {precio !== null && `, ${dinero(precio)}`}
            </span>
            {nota && <span className={rapida ? "font-medium" : "text-tenue"}>{nota}</span>}
            {rapida && otros.length > 0 && (
              <span className="font-medium">Tienes {otros.map((o) => `«${o.titulo}»`).join(", ")} a esa hora.</span>
            )}
          </span>
        }
        accion={
          rapida &&
          (r.estado === "solicitada" ? (
            <RespuestaRapida
              accion={accionProductor.bind(null, r.id, "confirmar")}
              boton={otros.length > 0 ? "Aceptar de todas formas" : "Aceptar"}
              visto={otros.length > 0}
              hecho={`Aceptada: @${c.instagram}, ${cuando}. Le llega un email.`}
            />
          ) : (
            <RespuestaRapida
              accion={accionProductor.bind(null, r.id, "senal_recibida")}
              boton="Señal recibida"
              visto={false}
              hecho={`Confirmada: @${c.instagram}, ${cuando}. Le llega un email.`}
            />
          ))
        }
      >
        {!rapida && <p>{situacion(r, a)}</p>}
        <DetalleReserva
          ficha={f}
          ajustes={a}
          ahora={ctx.ahora}
          previas={previas(c.id)}
          otros={otros}
          accion={(nombre) => accionProductor.bind(null, r.id, nombre)}
          enLista
        />
      </FilaReserva>
    );
  };

  return (
    <AgendaProductor
      dias={agenda.dias}
      escala={agenda.escala}
      bloques={bloques}
      aviso={
        (falta.length > 0 || propios === null) && (
          <p className="agenda-aviso">
            {falta.length > 0
              ? "Todavía nadie puede pedirte hora: falta terminar la puesta en marcha. "
              : "Ahora no se ve tu Google Calendar, y sin él nadie puede pedir sesiones. "}
            <Link href="/panel/ajustes" className="enlace">
              Ir a Ajustes
            </Link>
          </p>
        )
      }
      pendientes={
        <>
          <h1>
            {porResponder.length === 0
              ? "Nada por responder"
              : porResponder.length === 1
                ? "Una solicitud espera tu respuesta"
                : `${porResponder.length} solicitudes esperan tu respuesta`}
          </h1>
          {porResponder.length > 0 && (
            <ul>
              {porResponder.map((f) =>
                fila(f, f.reserva.senalDeclaradaEn ? `Dice que ha pagado. Compruébalo ${limite(f)}` : `Responde ${limite(f)}`),
              )}
            </ul>
          )}
        </>
      }
      resto={
        <>
          {delCliente.length > 0 && (
            <section>
              <h2>Esperando al cliente</h2>
              <ul>
                {delCliente.map((f) =>
                  fila(f, f.reserva.propuestaPendiente ? `Tiene que aceptar la otra hora ${limite(f)}` : `Tiene que enviar la señal ${limite(f)}`),
                )}
              </ul>
            </section>
          )}
          <section>
            <h2>Próximas sesiones</h2>
            {confirmadas.length === 0 ? (
              <p className="agenda-vacio">Aún no hay ninguna. Aparecerán aquí cuando aceptes una solicitud.</p>
            ) : (
              <ul>
                {confirmadas.map((f) => {
                  const r = f.reserva;
                  return fila(
                    f,
                    r.desajuste
                      ? "El evento del calendario ha cambiado. Revísala"
                      : r.asistenciaEn
                        ? "Ha confirmado que viene"
                        : pideAsistencia(r)
                          ? "Aún no ha contestado al recordatorio"
                          : "",
                  );
                })}
              </ul>
            )}
          </section>
          {cerradas.length > 0 && (
            <section className="agenda-cerradas">
              <Desplegable titulo="Últimos 30 días">
                <ul>{cerradas.map((f) => fila(f, CERRADA[f.reserva.estado] ?? ""))}</ul>
              </Desplegable>
            </section>
          )}
        </>
      }
    />
  );
}
