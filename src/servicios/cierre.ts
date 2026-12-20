import { and, count, eq, gt, inArray } from "drizzle-orm";
import { ajustes, clientes, descargas, extras, historialReserva, reservas, tiposSesion } from "@/db/esquema";
import { ESTADOS_QUE_BLOQUEAN } from "@/dominio/tipos";
import { desconectar } from "./conexion";
import { delEstudio, leerAjustes, type Ctx } from "./contexto";
import { DatosNoValidos } from "./reservas";

/** Todo lo que hay de un estudio, para llevárselo. Sin claves ni permisos. */
export async function datosDelEstudio(ctx: Ctx) {
  const { googlePermiso, googleId, calendarioId, textos, enlaceTexto, enlaceUrl, ...estudio } = await leerAjustes(ctx);
  void [googlePermiso, googleId, calendarioId, textos, enlaceTexto, enlaceUrl];
  const [sesiones, extrasDelEstudio, gente, pedidas, historial, bajadas] = await Promise.all([
    ctx.db.select().from(tiposSesion).where(delEstudio(ctx, tiposSesion)),
    ctx.db.select().from(extras).where(delEstudio(ctx, extras)),
    ctx.db.select().from(clientes).where(delEstudio(ctx, clientes)),
    ctx.db.select().from(reservas).where(delEstudio(ctx, reservas)),
    ctx.db
      .select({ reservaId: historialReserva.reservaId, accion: historialReserva.accion, estado: historialReserva.estado, en: historialReserva.en })
      .from(historialReserva)
      .innerJoin(reservas, eq(reservas.id, historialReserva.reservaId))
      .where(delEstudio(ctx, reservas)),
    ctx.db
      .select({ clienteId: descargas.clienteId, beatId: descargas.beatId, archivo: descargas.archivo, condiciones: descargas.condiciones, en: descargas.en })
      .from(descargas)
      .where(delEstudio(ctx, descargas)),
  ]);
  return { descargadoEn: ctx.ahora, estudio, sesiones, extras: extrasDelEstudio, clientes: gente, reservas: pedidas, historial, descargas: bajadas };
}

/** Borra el estudio con todo lo suyo. No se puede deshacer. */
export async function cerrarEstudio(ctx: Ctx, escrito: string) {
  const a = await leerAjustes(ctx);
  if (escrito.trim().toLowerCase() !== a.slug) throw new DatosNoValidos(`Para confirmarlo, escribe «${a.slug}».`);
  const [{ n }] = await ctx.db
    .select({ n: count() })
    .from(reservas)
    .where(and(delEstudio(ctx, reservas), inArray(reservas.estado, ESTADOS_QUE_BLOQUEAN), gt(reservas.fin, ctx.ahora)));
  // Quien tiene hora tiene que enterarse, y eso lo hace cancelar.
  if (n > 0) throw new DatosNoValidos(`Te ${n === 1 ? "queda 1 sesión o solicitud" : `quedan ${n} sesiones o solicitudes`}. Cancélalas o recházalas antes, para que les llegue el aviso.`);
  await desconectar(ctx);
  await ctx.db.delete(ajustes).where(eq(ajustes.id, ctx.estudio));
}
