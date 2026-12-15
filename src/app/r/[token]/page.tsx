import type { Metadata } from "next";
import { sesionConExtras } from "@/dominio/precios";
import { notFound } from "next/navigation";
import { Barra, IrAReservar } from "@/componentes/barra";
import { Cuando } from "@/componentes/cuando";
import { Desplegable, Formulario } from "@/componentes/formulario";
import { PistaReserva } from "@/componentes/pista-reserva";
import { dinero, fechaHora } from "@/dominio/formato";
import { cancelacionEnPlazo, pideAsistencia } from "@/dominio/transiciones";
import { enlaceChat, textoCausa, textoCancelar, textoSenal, type Reserva } from "@/servicios/avisos";
import { leerAjustes, type Ajustes } from "@/servicios/contexto";
import { abrirEnlace } from "@/servicios/enlaces";
import { caducarVencidas, leerReserva } from "@/servicios/reservas";
import { accionCliente } from "./acciones";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Tu reserva", robots: { index: false } };

function titular(r: Reserva, a: Ajustes): { titulo: string; detalle: string } {
  const limite = r.venceEn ? fechaHora(r.venceEn, a.reglas.zona) : "";
  switch (r.estado) {
    case "solicitada":
      return r.propuestaPendiente
        ? {
            titulo: `${a.productor} te propone otra hora`,
            detalle: `Responde antes del ${limite}. Después, el hueco quedará libre.`,
          }
        : {
            titulo: "Solicitud enviada",
            detalle: `Todavía no está confirmada. Tendrás respuesta por email antes del ${limite}.`,
          };
    case "esperando_senal":
      return r.senalDeclaradaEn
        ? {
            titulo: "Pago por comprobar",
            detalle: `${a.productor} tiene que ver tu señal para confirmar la sesión. El hueco sigue guardado hasta el ${limite}.`,
          }
        : {
            titulo: "Falta la señal",
            detalle: `Envía ${dinero(r.senalImporte ?? 0)} antes del ${limite} para confirmar la sesión.`,
          };
    case "confirmada":
      return { titulo: "Sesión confirmada", detalle: `Te esperamos en ${a.direccion}.` };
    case "realizada":
      return { titulo: "Sesión terminada", detalle: "Gracias por venir." };
    case "no_presentado":
      return { titulo: "No viniste a la sesión", detalle: `Si es un error, escribe a ${a.productor}.` };
    case "rechazada":
      return { titulo: "No ha podido ser esta vez", detalle: r.motivo ?? `${a.productor} no puede atender tu solicitud.` };
    case "caducada":
      return { titulo: "La solicitud ha caducado", detalle: textoCausa(r.causa, "cliente", a) };
    case "cancelada":
      return {
        titulo: r.canceladaPor === "cliente" ? "Has cancelado" : `${a.productor} ha cancelado`,
        detalle: [r.motivo, textoSenal(r, "cliente")].filter(Boolean).join(" ") || "El hueco ha quedado libre.",
      };
  }
}

export default async function PaginaReserva({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const enlace = await abrirEnlace(token, "reserva");
  if (!enlace) notFound();
  const { ctx, id } = enlace;
  await caducarVencidas(ctx);
  const ficha = await leerReserva(ctx, id);
  if (!ficha) notFound();
  const { reserva: r } = ficha;
  const a = await leerAjustes(ctx);
  const z = a.reglas.zona;
  const { titulo, detalle } = titular(r, a);
  const accion = (nombre: string) => accionCliente.bind(null, token, nombre);
  const activa = ["solicitada", "esperando_senal", "confirmada"].includes(r.estado) && ctx.ahora < r.inicio;
  /** Confirmada y fuera de plazo: ya no puede cancelar. */
  const cerrojo = r.estado === "confirmada" && !cancelacionEnPlazo(r, ctx.ahora);
  const cerrada = ["rechazada", "caducada", "cancelada"].includes(r.estado);

  return (
    <>
      <Barra estudio={a.estudio} href={`/${a.slug}`} izquierda={<IrAReservar slug={a.slug} />} />
      <main className="pagina grid grid-cols-1 content-start gap-7">
        <div>
          <h1>{titulo}</h1>
          <p className="mt-2 max-w-[60ch] text-tenue">{detalle}</p>
        </div>

        <section className="grid grid-cols-1 gap-3">
          <Cuando inicio={r.inicio} fin={r.fin} zona={z} tachado={cerrada} />
          <PistaReserva reserva={r} reglas={a.reglas} />
          <p className="text-tenue">
            {sesionConExtras(r.tipoNombre, r.extras)}.{r.descripcion && ` ${r.descripcion}`}
          </p>
        </section>

        {r.estado === "solicitada" && r.propuestaPendiente && (
          <section className="grid gap-3">
            {r.propuestaSenal !== null && (
              <p>Si aceptas, tendrás que enviar una señal de {dinero(r.propuestaSenal)} para confirmarla.</p>
            )}
            {!cancelacionEnPlazo(r, ctx.ahora) && <p>{textoCancelar(r, a, ctx.ahora)}</p>}
            <div className="grid gap-3 sm:flex">
              <Formulario accion={accion("aceptar")} boton="Aceptar esta hora" />
              <Formulario accion={accion("rechazar")} boton="No puedo a esa hora" clase="boton boton-claro" />
            </div>
          </section>
        )}

        {r.estado === "esperando_senal" && !r.senalDeclaradaEn && (
          <section className="panel grid gap-4">
            <h2>Cómo enviarla</h2>
            <p className="whitespace-pre-line">{a.instruccionesSenal}</p>
            <p>{textoCancelar(r, a, ctx.ahora)}</p>
            <Formulario accion={accion("pagado")} boton="Ya he pagado" />
          </section>
        )}

        {r.estado === "confirmada" && a.notaConfirmacion && <p className="max-w-[65ch] whitespace-pre-line">{a.notaConfirmacion}</p>}
        {r.estado === "confirmada" && pideAsistencia(r) && ctx.ahora < r.inicio && (
          <section className="panel grid gap-4">
            <h2>¿Sigue en pie?</h2>
            <Formulario accion={accion("asistire")} boton="Asistiré" />
          </section>
        )}
        {r.estado === "confirmada" && r.asistenciaEn && ctx.ahora < r.inicio && (
          <p className="font-semibold">Has confirmado que vienes.</p>
        )}

        {activa && cerrojo && <p className="max-w-[65ch]">{textoCancelar(r, a, ctx.ahora)}</p>}
        {activa && !r.propuestaPendiente && !cerrojo && (
          <Desplegable titulo={r.estado === "confirmada" ? "No puedo ir" : "Cancelar la solicitud"}>
            <p>
              {r.estado !== "confirmada"
                ? r.senalDeclaradaEn
                  ? `El hueco quedará libre. Si la señal ha llegado, ${a.productor} te la devolverá.`
                  : "El hueco quedará libre y podrás hacer otra solicitud."
                : r.senalRecibidaEn === null
                  ? "El hueco quedará libre. Si quieres venir otro día, tendrás que hacer otra solicitud."
                  : `Se te devolverá la señal de ${dinero(r.senalImporte ?? 0)}.`}
            </p>
            <Formulario
              accion={accion("cancelar")}
              boton={r.estado === "confirmada" ? "Cancelar la sesión" : "Cancelar la solicitud"}
              clase="boton boton-rec"
            />
          </Desplegable>
        )}

        <div className="flex flex-wrap gap-x-6 gap-y-3">
          {cerrada && (
            <a className="boton" href={`/${a.slug}`}>
              Ver otros huecos
            </a>
          )}
          <a className="enlace flex min-h-11 items-center" href={enlaceChat(a.instagram)} target="_blank" rel="noreferrer">
            Escribir a {a.productor} por Instagram
          </a>
        </div>
      </main>
    </>
  );
}
