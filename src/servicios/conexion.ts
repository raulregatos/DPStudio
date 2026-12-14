import { and, count, eq, gt, inArray } from "drizzle-orm";
import { ajustes, reservas } from "@/db/esquema";
import { ESTADOS_QUE_BLOQUEAN } from "@/dominio/tipos";
import { CalendarioNoDisponible } from "@/integraciones/calendario";
import {
  CalendarioGoogle, canjearCodigo, cifrar, correoAparte, descifrar, FaltaCalendario, leerCredenciales, quitarDelPrincipal, retirarPermiso, urlPermiso,
} from "@/integraciones/google";
import { tokenNuevo } from "./claves";
import { contextoDe, delEstudio, esBeta, leerAjustes, type Ajustes, type Base, type Ctx } from "./contexto";
import { DatosNoValidos } from "./reservas";
import { ejecutarTareas } from "./tareas";

const activas = (ctx: Ctx) => and(delEstudio(ctx, reservas), inArray(reservas.estado, ESTADOS_QUE_BLOQUEAN), gt(reservas.inicio, ctx.ahora));

/** Debe coincidir letra por letra con la dirección autorizada en Google. */
export const direccionDeVuelta = (base: Pick<Base, "urlBase">) => `${base.urlBase}/panel/calendario/vuelta`;

export function credencialesDeGoogle() {
  const credenciales = leerCredenciales();
  if (!credenciales) throw new DatosNoValidos("Faltan las credenciales de Google en el archivo .env.local.");
  return credenciales;
}

export async function empezarConexion(ctx: Ctx): Promise<{ url: string; estado: string }> {
  const credenciales = credencialesDeGoogle();
  const a = await leerAjustes(ctx);
  const estado = tokenNuevo();
  return { url: urlPermiso(credenciales, direccionDeVuelta(ctx), estado, a.calendarioCuenta ?? a.emailProductor), estado };
}

const tituloDe = (a: Ajustes) => `Sesiones · ${a.estudio}`;

export async function terminarConexion(ctx: Ctx, codigo: string) {
  const credenciales = credencialesDeGoogle();
  const { permiso, cuenta } = await canjearCodigo(credenciales, codigo, direccionDeVuelta(ctx));
  const a = await leerAjustes(ctx);
  // Solo se guarda si de verdad funciona: crear el calendario y saber cuándo está ocupado.
  const calendario = new CalendarioGoogle(credenciales, permiso, a.calendarioId);
  const calendarioId = await calendario.prepararSesiones(tituloDe(a), a.reglas.zona);
  await calendario.eventos(ctx.ahora, new Date(ctx.ahora.getTime() + 60_000));
  await vaciarPrincipal(ctx, a);
  await ctx.db
    .update(ajustes)
    .set({ googlePermiso: cifrar(credenciales, permiso), calendarioId, calendarioCuenta: cuenta })
    .where(eq(ajustes.id, ctx.estudio));
  await llevarAlCalendarioNuevo(ctx);
}

/** Quien conectó con los permisos de antes tiene sus sesiones en el calendario principal. Si no se pueden quitar, se quedan. */
async function vaciarPrincipal(ctx: Ctx, a: Ajustes) {
  const credenciales = leerCredenciales();
  const antiguo = a.googlePermiso && !a.calendarioId && credenciales && descifrar(credenciales, a.googlePermiso);
  if (!antiguo) return;
  const suyas = await ctx.db.select({ id: reservas.id }).from(reservas).where(activas(ctx));
  await quitarDelPrincipal(credenciales, antiguo, suyas.map((r) => r.id)).catch((e) => console.error("No se han podido quitar las sesiones del calendario principal", e));
}

/** Ha borrado el calendario de sesiones: se crea otro y se vuelven a apuntar. */
export async function rehacerCalendario(ctx: Ctx, a: Ajustes) {
  if (!(ctx.calendario instanceof CalendarioGoogle)) return;
  const calendarioId = await ctx.calendario.prepararSesiones(tituloDe(a), a.reglas.zona);
  await ctx.db.update(ajustes).set({ calendarioId }).where(eq(ajustes.id, ctx.estudio));
  await ctx.db.update(reservas).set({ calendarioPendiente: true, desajuste: null }).where(activas(ctx));
}

/** Los eventos que ya están en Google se quedan. */
export async function desconectar(ctx: Ctx) {
  const a = await leerAjustes(ctx);
  if (!a.googlePermiso) return;
  const credenciales = leerCredenciales();
  const permiso = credenciales && descifrar(credenciales, a.googlePermiso);
  // Retirarlo en Google anula todos los permisos de esa cuenta para la web, también el de enviar los emails si sale del
  // mismo proyecto. Si Google no responde, se desconecta igualmente: puede retirarlo en su cuenta.
  if (permiso && (!esBeta() || correoAparte())) await retirarPermiso(permiso).catch(() => {});
  await ctx.db.update(ajustes).set({ googlePermiso: null }).where(eq(ajustes.id, ctx.estudio));
  await llevarAlCalendarioNuevo(ctx);
}

/** Tras un traspaso: quita las sesiones del calendario de quien lo tenía. `ctx` y `a` son de antes del cambio. */
export async function soltarCalendario(ctx: Ctx, a: Ajustes) {
  const suyas = await ctx.db.select({ id: reservas.id }).from(reservas).where(activas(ctx));
  // Quedan por apuntar en el calendario de la persona nueva.
  await ctx.db.update(reservas).set({ calendarioPendiente: true, desajuste: null }).where(activas(ctx));
  if (!a.googlePermiso) return;
  for (const { id } of suyas) await ctx.calendario.borrar(id);
  const credenciales = leerCredenciales();
  const permiso = credenciales && descifrar(credenciales, a.googlePermiso);
  if (permiso && (!esBeta() || correoAparte())) await retirarPermiso(permiso);
}

async function llevarAlCalendarioNuevo(ctx: Ctx) {
  await ctx.db.update(reservas).set({ calendarioPendiente: true, desajuste: null }).where(activas(ctx));
  await ejecutarTareas(await contextoDe(ctx.db, ctx.estudio));
}

export type EstadoConexion =
  | { tipo: "sin_credenciales" }
  | { tipo: "prueba"; reservasActivas: number }
  | { tipo: "conectado"; cuenta: string; calendario: string }
  /** Conectó cuando se pedían otros permisos. */
  | { tipo: "renovar" }
  | { tipo: "fallo"; mensaje: string };

export async function estadoConexion(ctx: Ctx): Promise<EstadoConexion> {
  if (!ctx.google) {
    if (!leerCredenciales()) return { tipo: "sin_credenciales" };
    const [{ n }] = await ctx.db.select({ n: count() }).from(reservas).where(activas(ctx));
    return { tipo: "prueba", reservasActivas: n };
  }
  const a = await leerAjustes(ctx);
  if (!a.calendarioId) return { tipo: "renovar" };
  try {
    await ctx.calendario.eventos(ctx.ahora, new Date(ctx.ahora.getTime() + 60_000));
    return { tipo: "conectado", cuenta: a.calendarioCuenta ?? "", calendario: tituloDe(a) };
  } catch (e) {
    if (e instanceof FaltaCalendario) return { tipo: "fallo", mensaje: "Has borrado el calendario «Sesiones». En unos minutos se creará otro, o vuelve a conectar." };
    if (e instanceof CalendarioNoDisponible) return { tipo: "fallo", mensaje: e.message };
    throw e;
  }
}
