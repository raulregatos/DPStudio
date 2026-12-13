import { and, asc, eq, gt, isNull } from "drizzle-orm";
import type { Tx } from "@/db";
import { clientes, correos, reservas } from "@/db/esquema";
import { dinero, diaSemana, fechaHora, fechaLarga, hora } from "@/dominio/formato";
import { cancelacionConDevolucion, type Causa } from "@/dominio/transiciones";
import { HORA, sumarHoras } from "@/dominio/plazos";
import { tokenReserva } from "./claves";
import { leerAjustes, type Ajustes, type Ctx } from "./contexto";
import { PLANTILLAS, rellenar, type Campo, type Plantilla } from "./plantillas";

export type Reserva = typeof reservas.$inferSelect;
export type Cliente = typeof clientes.$inferSelect;

export const enlaceChat = (instagram: string) => `https://ig.me/m/${encodeURIComponent(instagram)}`;
export const enlacePerfil = (instagram: string) =>
  `https://www.instagram.com/${encodeURIComponent(instagram)}/`;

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

export function textoDevolucion(r: Reserva, ahora: Date, zona: string): string {
  const h = r.cancelacionGratisH;
  const hayDinero = r.senalImporte !== null;
  if (!hayDinero) return "Si no puedes venir, cancela cuanto antes.";
  return cancelacionConDevolucion(r, ahora)
    ? `Si cancelas antes del ${fechaHora(sumarHoras(r.inicio, -h), zona)}, se te devolverá la señal.`
    : `Quedan menos de ${h} horas para la sesión, así que la señal no se devuelve si cancelas tú.`;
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
    tipo: r.tipoNombre, descripcion: r.descripcion, direccion: a.direccion,
    fecha: fechaLarga(r.inicio, z), dia: diaSemana(r.inicio, z),
    inicio: hora(r.inicio, z), fin: hora(r.fin, z),
    limite: r.venceEn ? fechaHora(r.venceEn, z) : "",
    importe: r.senalImporte === null ? "" : dinero(r.senalImporte),
    instrucciones: a.instruccionesSenal,
    devolucion: textoDevolucion(r, ctx.ahora, z),
    motivo: r.motivo ?? "",
    causa: textoCausa(r.causa, para, a),
    quien,
    senal: textoSenal(r, para),
    senal_propuesta:
      r.propuestaSenal === null ? "" : `Si aceptas, te pedirá una señal de ${dinero(r.propuestaSenal)} para confirmarla.`,
    senal_pedida:
      r.estado === "esperando_senal" && r.senalImporte !== null
        ? `Le hemos pedido la señal de ${dinero(r.senalImporte)}.`
        : "",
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
const RESPUESTA_DIRECTA: Plantilla[] = ["solicitud_productor", "mitad_plazo_productor", "pago_declarado_productor"];
const CON_CHAT: Plantilla[] = ["sin_respuesta_productor", "caducada_productor", "cancelada_productor"];

/** Guarda el aviso en la misma transacción que el cambio que lo provoca. */
export async function guardarAviso(
  tx: Tx, ctx: Ctx, a: Ajustes, r: Reserva, c: Cliente, plantilla: Plantilla,
) {
  const { para, ...original } = PLANTILLAS[plantilla];
  const texto = a.textos[plantilla] ?? original;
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
    botones.push({ texto: "Ver otros huecos", url: ctx.urlBase });
  } else {
    botones.push({ texto: BOTON[plantilla] ?? "Ver mi reserva", url: enlaceCliente(ctx, r.id) });
  }
  await tx
    .insert(correos)
    .values({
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

/**
 * Envía lo que quede pendiente. Si un envío falla, se reintenta en las siguientes pasadas durante una hora:
 * después, lo más probable es que la dirección esté mal escrita.
 */
export async function enviarPendientes(ctx: Ctx) {
  const haceUnaHora = new Date(ctx.ahora.getTime() - HORA);
  const lista = await ctx.db
    .select()
    .from(correos)
    .where(and(isNull(correos.enviadoEn), gt(correos.creadoEn, haceUnaHora)))
    .orderBy(asc(correos.creadoEn))
    .limit(50);
  if (lista.length === 0) return;
  const a = await leerAjustes(ctx.db);
  for (const m of lista) {
    // Se marca antes de enviar: la tarea periódica puede coincidir con la petición y mandarlo dos veces.
    const [mio] = await ctx.db
      .update(correos)
      .set({ enviadoEn: ctx.ahora })
      .where(and(eq(correos.id, m.id), isNull(correos.enviadoEn)))
      .returning({ id: correos.id });
    if (!mio) continue;
    try {
      await ctx.correo.enviar(m, { nombre: a.estudio, responderA: a.emailProductor });
    } catch (e) {
      console.error(`No se pudo enviar el aviso ${m.clave}`, e instanceof Error ? e.message : e);
      await ctx.db.update(correos).set({ enviadoEn: null }).where(eq(correos.id, m.id));
    }
  }
}
