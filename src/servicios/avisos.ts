import { and, asc, count, eq, gt, isNull, like, lt, not, or } from "drizzle-orm";
import { sesionConExtras } from "@/dominio/precios";
import type { Tx } from "@/db";
import { ajustes, correos, type clientes, type reservas } from "@/db/esquema";
import { dinero, diaSemana, fechaHora, fechaLarga, hora } from "@/dominio/formato";
import { cancelacionEnPlazo, type Causa } from "@/dominio/transiciones";
import { HORA, sumarHoras } from "@/dominio/plazos";
import { SERVICIO } from "@/dominio/servicio";
import { tokenReserva } from "./claves";
import { emailAdmin, type Ajustes, type Base, type Ctx } from "./contexto";
import { PLANTILLAS, rellenar, type Campo, type Plantilla } from "./plantillas";

export type Reserva = typeof reservas.$inferSelect;
export type Cliente = typeof clientes.$inferSelect;

export const enlaceChat = (instagram: string) => `https://ig.me/m/${encodeURIComponent(instagram)}`;
export const enlacePerfil = (instagram: string) =>
  `https://www.instagram.com/${encodeURIComponent(instagram)}/`;

/** La página del estudio, la que va en su bio. */
export const enlacePagina = (ctx: Pick<Ctx, "urlBase">, a: Pick<Ajustes, "slug">) => `${ctx.urlBase}/${a.slug}`;

export const enlaceCliente = (ctx: Pick<Ctx, "secreto" | "urlBase">, id: string) =>
  `${ctx.urlBase}/r/${tokenReserva(ctx.secreto, id, "reserva")}`;

/** Responde a una solicitud sin entrar en el panel. Solo va en los emails al productor. */
export const enlaceResponder = (ctx: Pick<Ctx, "secreto" | "urlBase">, id: string) =>
  `${ctx.urlBase}/responder/${tokenReserva(ctx.secreto, id, "responder")}`;

export function textoCausa(causa: Causa | null, para: "cliente" | "productor", a: Ajustes): string {
  const c = para === "cliente";
  switch (causa) {
    case "sin_respuesta":
      return c ? `${a.productor} no ha respondido a tiempo.` : "El plazo para responder ha vencido.";
    case "propuesta_sin_respuesta":
      return c ? "No respondiste a tiempo a la otra hora propuesta." : "El cliente no respondió a la hora que propusiste.";
    case "senal_vencida":
      return c ? "La señal no llegó dentro del plazo." : "No se marcó ninguna señal dentro del plazo.";
    case "pago_sin_comprobar":
      return c
        ? `Dijiste que habías pagado la señal, pero ${a.productor} no llegó a comprobarlo. Escríbele por Instagram para aclararlo o recuperar el dinero.`
        : "El cliente dijo que había pagado la señal y no llegaste a comprobarlo. Escríbele por Instagram para aclararlo.";
    default:
      return "";
  }
}

/** Hasta cuándo puede cancelar y qué pasa con la señal. */
export function textoCancelar(r: Reserva, a: Ajustes, ahora: Date): string {
  const senal = r.senalImporte !== null;
  if (cancelacionEnPlazo(r, ahora))
    return `Si no puedes venir, cancela antes del ${fechaHora(sumarHoras(r.inicio, -r.cancelacionGratisH), a.reglas.zona)}${senal ? " y se te devolverá la señal" : ""}.`;
  const yaNo = r.estado === "confirmada" ? "Queda poco y ya no se puede cancelar desde la web" : "Queda poco: cuando se confirme, ya no podrás cancelar desde la web";
  return `${yaNo}${senal ? ", y si no vienes la señal no se devuelve" : ""}. Si te surge algo, escribe a ${a.productor} por Instagram.`;
}

export function textoSenal(r: Reserva, para: "cliente" | "productor"): string {
  if (!r.senalDestino || r.senalImporte === null) return "";
  const importe = dinero(r.senalImporte);
  if (r.senalDestino === "devolver") {
    if (para === "cliente") return `Se te devolverá la señal de ${importe}.`;
    return r.senalRecibidaEn
      ? `Devuelve la señal de ${importe} por el mismo medio de pago.`
      : `El cliente dice que pagó la señal de ${importe}. Si te ha llegado, devuélvesela.`;
  }
  return para === "cliente"
    ? `El estudio puede quedarse la señal de ${importe}, según las condiciones que aceptaste.`
    : `Puedes quedarte la señal de ${importe}, o devolverla si lo prefieres.`;
}

function campos(
  ctx: Ctx, a: Ajustes, r: Reserva, c: Cliente, para: "cliente" | "productor",
): Partial<Record<Campo, string>> {
  const z = a.reglas.zona;
  const quien =
    r.canceladaPor === "cliente"
      ? para === "cliente" ? "Has cancelado" : `${c.nombre} ha cancelado`
      : para === "cliente" ? `${a.productor} ha cancelado` : "Has cancelado";
  return {
    nombre: c.nombre, productor: a.productor, estudio: a.estudio, instagram: c.instagram,
    tipo: sesionConExtras(r.tipoNombre, r.extras), descripcion: r.descripcion, direccion: a.direccion,
    fecha: fechaLarga(r.inicio, z), dia: diaSemana(r.inicio, z),
    inicio: hora(r.inicio, z), fin: hora(r.fin, z),
    limite: r.venceEn ? fechaHora(r.venceEn, z) : "",
    importe: r.senalImporte === null ? "" : dinero(r.senalImporte),
    instrucciones: a.instruccionesSenal,
    nota: a.notaConfirmacion,
    devolucion: textoCancelar(r, a, ctx.ahora),
    motivo: r.motivo ?? "",
    causa: textoCausa(r.causa, para, a),
    quien,
    senal: textoSenal(r, para),
    senal_propuesta:
      r.propuestaSenal === null ? "" : `Si aceptas, te pedirá una señal de ${dinero(r.propuestaSenal)} para confirmarla.`,
  };
}

const BOTON: Partial<Record<Plantilla, string>> = {
  solicitud_cliente: "Ver mi solicitud",
  confirmada_cliente: "Gestionar mi reserva",
  senal_cliente: "Ya he pagado",
  pago_no_llegado_cliente: "Ver mi reserva",
  propuesta_cliente: "Ver la propuesta",
  recordatorio_cliente: "Responder",
  aviso_simple_cliente: "Gestionar mi reserva",
  cancelada_cliente: "Ver mi reserva",
};
const OTROS_HUECOS: Plantilla[] = ["rechazada_cliente", "caducada_cliente"];
const RESPUESTA_DIRECTA: Plantilla[] = ["solicitud_productor", "pago_declarado_productor"];
const CON_CHAT: Plantilla[] = ["cancelada_productor"];

/** Guarda el aviso en la misma transacción que el cambio que lo provoca. */
export async function guardarAviso(
  tx: Tx, ctx: Ctx, a: Ajustes, r: Reserva, c: Cliente, plantilla: Plantilla,
) {
  const { para, ...texto } = PLANTILLAS[plantilla];
  const valores = campos(ctx, a, r, c, para);
  const botones: { texto: string; url: string }[] = [];
  if (para === "productor") {
    if (CON_CHAT.includes(plantilla)) botones.push({ texto: "Hablar por Instagram", url: enlaceChat(c.instagram) });
    botones.push(
      RESPUESTA_DIRECTA.includes(plantilla)
        ? { texto: "Ver y responder", url: enlaceResponder(ctx, r.id) }
        : { texto: "Ver la reserva", url: `${ctx.urlBase}/panel/reservas/${r.id}` },
    );
  } else if (OTROS_HUECOS.includes(plantilla)) {
    botones.push({ texto: "Ver otros huecos", url: enlacePagina(ctx, a) });
  } else {
    botones.push({ texto: BOTON[plantilla] ?? "Ver mi reserva", url: enlaceCliente(ctx, r.id) });
  }
  await tx
    .insert(correos)
    .values({
      estudioId: ctx.estudio,
      clave: `${r.id}:${plantilla}:${r.version}`,
      reservaId: r.id,
      para: para === "cliente" ? c.email : a.emailProductor,
      asunto: rellenar(texto.asunto, valores).replace(/\s+/g, " "),
      cuerpo: rellenar(texto.cuerpo, valores),
      botones,
      creadoEn: ctx.ahora,
    })
    .onConflictDoNothing();
}

/** Gmail admite 500 al día para toda la web. Los códigos se cortan antes, para que las confirmaciones sigan saliendo. */
export const TOPE_AVISO = 400;
export const TOPE_CODIGOS = 450;
/** Los de descargar beats, bastante antes: una tarde de muchas descargas no puede dejar sin reservas a toda la web. */
export const TOPE_DESCARGAS = 300;
const TOPE = 495;
const DIA = 24 * HORA;

export async function enviadosHoy(base: Base): Promise<number> {
  const [{ n }] = await base.db.select({ n: count() }).from(correos).where(gt(correos.enviadoEn, new Date(base.ahora.getTime() - DIA)));
  return n;
}

/** Avisa una vez al día a quien administra la web de que se acerca el tope. */
async function vigilarTope(base: Base, enviados: number) {
  const para = emailAdmin();
  if (enviados < TOPE_AVISO || !para) return;
  await base.db
    .insert(correos)
    .values({
      clave: `tope:${base.ahora.toISOString().slice(0, 10)}`,
      para,
      asunto: `Hoy se han enviado ${enviados} emails`,
      cuerpo: `Gmail deja enviar 500 al día. A partir de ${TOPE_CODIGOS}, la web deja de dar códigos y nadie puede pedir hora hasta que baje, para que las confirmaciones sigan saliendo.\n\nSi pasa a menudo, toca usar un servicio de emails con dominio propio.`,
      creadoEn: base.ahora,
    })
    .onConflictDoNothing();
}

/** Códigos y enlaces de entrada: pasado un rato no sirven, así que no se reenvían. */
const urgente = or(like(correos.clave, "codigo:%"), like(correos.clave, "enlace:%"))!;
const MINUTOS_URGENTE = 15;
/** Lo demás se intenta durante un día: una confirmación tiene que llegar aunque Gmail falle unas horas. */
const HORAS_INTENTANDO = 24;

/** Emails que llevan más de una hora sin poder salir, por estudio. Es señal de que algo va mal. */
export const correosAtascados = (base: Base) =>
  base.db
    .select({ estudio: correos.estudioId, n: count() })
    .from(correos)
    .where(
      and(
        isNull(correos.enviadoEn),
        not(urgente),
        lt(correos.creadoEn, new Date(base.ahora.getTime() - HORA)),
        gt(correos.creadoEn, new Date(base.ahora.getTime() - HORAS_INTENTANDO * HORA)),
      ),
    )
    .groupBy(correos.estudioId);

/** Envía lo que quede pendiente, de un estudio o de todos. */
export async function enviarPendientes(base: Base & { estudio?: number }) {
  const hace = (h: number) => new Date(base.ahora.getTime() - h * HORA);
  // La primera hora, en cada pasada. Después, solo al empezar cada hora, para no insistir sin parar.
  const desde = base.ahora.getUTCMinutes() < 10 ? hace(HORAS_INTENTANDO) : hace(1);
  const lista = await base.db
    .select({ m: correos, estudio: ajustes.estudio, responderA: ajustes.emailProductor })
    .from(correos)
    .leftJoin(ajustes, eq(ajustes.id, correos.estudioId))
    .where(
      and(
        isNull(correos.enviadoEn),
        or(and(not(urgente), gt(correos.creadoEn, desde)), and(urgente, gt(correos.creadoEn, hace(MINUTOS_URGENTE / 60)))),
        base.estudio === undefined ? undefined : eq(correos.estudioId, base.estudio),
      ),
    )
    .orderBy(asc(correos.creadoEn))
    .limit(50);
  if (lista.length === 0) return;
  const enviados = await enviadosHoy(base);
  await vigilarTope(base, enviados + lista.length);
  for (const { m, estudio, responderA } of lista.slice(0, Math.max(TOPE - enviados, 0))) {
    // Se marca antes de enviar: la tarea periódica puede coincidir con la petición y mandarlo dos veces.
    const [mio] = await base.db
      .update(correos)
      .set({ enviadoEn: base.ahora })
      .where(and(eq(correos.id, m.id), isNull(correos.enviadoEn)))
      .returning({ id: correos.id });
    if (!mio) continue;
    try {
      await base.correo.enviar(m, { nombre: estudio ?? SERVICIO, responderA: responderA ?? m.para });
    } catch (e) {
      console.error(`No se pudo enviar el aviso ${m.clave}`, e instanceof Error ? e.message : e);
      await base.db.update(correos).set({ enviadoEn: null }).where(eq(correos.id, m.id));
    }
  }
}
