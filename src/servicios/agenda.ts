import { and, eq, gt, inArray } from "drizzle-orm";
import { sesionConExtras } from "@/dominio/precios";
import { clientes, reservas } from "@/db/esquema";
import type { Intervalo } from "@/dominio/disponibilidad";
import { MINUTO } from "@/dominio/plazos";
import { ESTADOS_QUE_BLOQUEAN } from "@/dominio/tipos";
import type { EventoCalendario } from "@/integraciones/calendario";
import { esUuid } from "./claves";
import { delEstudio, type Ctx } from "./contexto";

const DIA = 86_400_000;

const mismaHora = (a: Intervalo, b: Intervalo) =>
  a.inicio.getTime() === b.inicio.getTime() && a.fin.getTime() === b.fin.getTime();

/**
 * Todo lo que ocupa la agenda: reservas activas y eventos que el productor apunta a mano.
 * Un evento de reserva que el productor haya movido también ocupa su sitio nuevo.
 */
export async function ocupados(ctx: Ctx, desde: Date, hasta: Date, excluir?: string): Promise<Intervalo[]> {
  const [eventos, activas] = await Promise.all([
    ctx.calendario.eventos(new Date(desde.getTime() - DIA), new Date(hasta.getTime() + DIA)),
    ctx.db.select().from(reservas).where(and(delEstudio(ctx, reservas), inArray(reservas.estado, ESTADOS_QUE_BLOQUEAN))),
  ]);
  const porId = new Map(activas.map((r) => [r.id, r]));
  const conocidas = await reservasConocidas(ctx, eventos);
  const manuales = eventos.filter((e) => {
    if (!e.reservaId || !conocidas.has(e.reservaId)) return true;
    const r = porId.get(e.reservaId);
    return e.reservaId !== excluir && r !== undefined && !r.calendarioPendiente && !mismaHora(r, e);
  });
  return [...activas.filter((r) => r.id !== excluir), ...manuales];
}

/**
 * Cuándo está ocupado por algo que no es una reserva. Solo las horas: qué es se queda en su Google Calendar
 * y no sale de aquí.
 */
export async function eventosPropios(ctx: Ctx, desde: Date, hasta: Date): Promise<Intervalo[]> {
  const eventos = await ctx.calendario.eventos(desde, hasta);
  const conocidas = await reservasConocidas(ctx, eventos);
  return eventos.filter((e) => !e.reservaId || !conocidas.has(e.reservaId)).map(({ inicio, fin }) => ({ inicio, fin }));
}

export const conflictosManuales = (ctx: Ctx, r: Intervalo) => eventosPropios(ctx, r.inicio, r.fin);

/**
 * Reservas de estos eventos que siguen en la base de datos. Un evento cuya reserva ya no existe
 * (por ejemplo, tras vaciar los datos) cuenta como uno apuntado a mano.
 */
async function reservasConocidas(ctx: Ctx, eventos: EventoCalendario[]): Promise<Set<string>> {
  const ids = eventos.flatMap((e) => (e.reservaId && esUuid(e.reservaId) ? [e.reservaId] : []));
  if (ids.length === 0) return new Set();
  const filas = await ctx.db.select({ id: reservas.id }).from(reservas).where(and(delEstudio(ctx, reservas), inArray(reservas.id, ids)));
  return new Set(filas.map((f) => f.id));
}

/**
 * Lleva al calendario el estado actual de una reserva. Si falla, queda pendiente para la próxima pasada.
 * `otraVez`: la reserva cambió mientras se hablaba con Google, y lo que se llevó puede ser viejo.
 */
export async function sincronizar(ctx: Ctx, id: string, otraVez = 0): Promise<void> {
  const [fila] = await ctx.db
    .select()
    .from(reservas)
    .innerJoin(clientes, eq(clientes.id, reservas.clienteId))
    .where(and(delEstudio(ctx, reservas), eq(reservas.id, id), otraVez ? undefined : eq(reservas.calendarioPendiente, true)));
  if (!fila) return;
  const { reservas: r, clientes: c } = fila;
  try {
    if (["rechazada", "caducada", "cancelada"].includes(r.estado)) {
      await ctx.calendario.borrar(r.id);
    } else {
      const pendiente = r.estado === "solicitada" || r.estado === "esperando_senal";
      await ctx.calendario.guardar({
        reservaId: r.id,
        titulo: `${pendiente ? "PENDIENTE · " : ""}@${c.instagram} · ${sesionConExtras(r.tipoNombre, r.extras)}`,
        cliente: c.nombre,
        inicio: r.inicio,
        fin: r.fin,
        firme: !pendiente,
        enlace: `${ctx.urlBase}/panel/reservas/${r.id}`,
      });
    }
    const hecho = await ctx.db
      .update(reservas)
      .set({ calendarioPendiente: false, desajuste: null })
      .where(and(delEstudio(ctx, reservas), eq(reservas.id, id), eq(reservas.version, r.version)))
      .returning({ id: reservas.id });
    // Ha cambiado mientras tanto, por ejemplo confirmar y cancelar a la vez. Otra llamada lleva el cambio, pero puede haber
    // terminado antes que esta, que ha llevado lo viejo: se lleva otra vez lo actual.
    if (hecho.length === 0 && otraVez < 3) await sincronizar(ctx, id, otraVez + 1);
  } catch (e) {
    console.error(`No se pudo llevar al calendario la reserva ${id}`, e);
  }
}

/**
 * Compara las reservas futuras con su evento. Devuelve solo lo que ha cambiado desde la última vez;
 * nulo significa que el evento vuelve a estar en su sitio.
 */
export async function buscarDesajustes(
  ctx: Ctx,
): Promise<{ id: string; desajuste: "borrado" | "movido" | null }[]> {
  const activas = await ctx.db
    .select()
    .from(reservas)
    .where(
      and(
        delEstudio(ctx, reservas),
        inArray(reservas.estado, ESTADOS_QUE_BLOQUEAN),
        eq(reservas.calendarioPendiente, false),
        gt(reservas.inicio, ctx.ahora),
      ),
    );
  if (activas.length === 0) return [];
  const hasta = Math.max(...activas.map((r) => r.fin.getTime())) + 60 * DIA;
  const eventos = await ctx.calendario.sesiones(new Date(ctx.ahora.getTime() - 60 * DIA), new Date(hasta));
  const porReserva = new Map(eventos.map((e) => [e.reservaId, e]));
  return activas.flatMap((r) => {
    const e = porReserva.get(r.id);
    const desajuste = !e ? ("borrado" as const) : mismaHora(r, e) ? null : ("movido" as const);
    return desajuste !== r.desajuste ? [{ id: r.id, desajuste }] : [];
  });
}

export const finConMargen = (fin: Date, margenMin: number) => new Date(fin.getTime() + margenMin * MINUTO);
