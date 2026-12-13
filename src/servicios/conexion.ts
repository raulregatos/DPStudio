import { and, count, eq, gt, inArray } from "drizzle-orm";
import { entorno, reservas } from "@/db/esquema";
import { ESTADOS_QUE_BLOQUEAN } from "@/dominio/tipos";
import { CalendarioNoDisponible } from "@/integraciones/calendario";
import {
  CalendarioGoogle, canjearCodigo, cifrar, descifrar, leerCredenciales, retirarPermiso, urlPermiso,
} from "@/integraciones/google";
import { tokenNuevo } from "./claves";
import { contextoDe, esBeta, type Ctx } from "./contexto";
import { DatosNoValidos } from "./reservas";
import { ejecutarTareas } from "./tareas";

const CLAVE = "google_permiso";
const activas = (ctx: Ctx) => and(inArray(reservas.estado, ESTADOS_QUE_BLOQUEAN), gt(reservas.inicio, ctx.ahora));

/** Debe coincidir letra por letra con la dirección autorizada en Google. */
export const direccionDeVuelta = (ctx: Pick<Ctx, "urlBase">) => `${ctx.urlBase}/panel/calendario/vuelta`;

export function empezarConexion(ctx: Ctx): { url: string; estado: string } {
  const credenciales = leerCredenciales();
  if (!credenciales) throw new DatosNoValidos("Faltan las credenciales de Google en el archivo .env.local.");
  const estado = tokenNuevo();
  return { url: urlPermiso(credenciales, direccionDeVuelta(ctx), estado), estado };
}

export async function terminarConexion(ctx: Ctx, codigo: string) {
  const credenciales = leerCredenciales();
  if (!credenciales) throw new DatosNoValidos("Faltan las credenciales de Google en el archivo .env.local.");
  const permiso = await canjearCodigo(credenciales, codigo, direccionDeVuelta(ctx));
  // Solo se guarda si de verdad permite leer el calendario.
  await new CalendarioGoogle(credenciales, permiso).nombre();
  const valor = cifrar(credenciales, permiso);
  await ctx.db.insert(entorno).values({ clave: CLAVE, valor }).onConflictDoUpdate({ target: entorno.clave, set: { valor } });
  await llevarAlCalendarioNuevo(ctx);
}

/** Vuelve al calendario de prueba. Los eventos que ya están en Google se quedan. */
export async function desconectar(ctx: Ctx) {
  const [guardado] = await ctx.db.select().from(entorno).where(eq(entorno.clave, CLAVE));
  if (!guardado) return;
  const credenciales = leerCredenciales();
  const permiso = credenciales && descifrar(credenciales, guardado.valor);
  // En la beta no se retira en Google: anularía todos los permisos de esa cuenta, también el de enviar los emails si es la misma.
  // Si Google no responde, se desconecta igualmente: el productor puede retirar el permiso en su cuenta.
  if (permiso && !esBeta()) await retirarPermiso(permiso).catch(() => {});
  await ctx.db.delete(entorno).where(eq(entorno.clave, CLAVE));
  await llevarAlCalendarioNuevo(ctx);
}

async function llevarAlCalendarioNuevo(ctx: Ctx) {
  await ctx.db.update(reservas).set({ calendarioPendiente: true, desajuste: null }).where(activas(ctx));
  await ejecutarTareas(await contextoDe(ctx.db));
}

export type EstadoConexion =
  | { tipo: "sin_credenciales" }
  | { tipo: "prueba"; reservasActivas: number }
  | { tipo: "conectado"; nombre: string }
  | { tipo: "fallo"; mensaje: string };

export async function estadoConexion(ctx: Ctx): Promise<EstadoConexion> {
  if (!ctx.google || !(ctx.calendario instanceof CalendarioGoogle)) {
    if (!leerCredenciales()) return { tipo: "sin_credenciales" };
    const [{ n }] = await ctx.db.select({ n: count() }).from(reservas).where(activas(ctx));
    return { tipo: "prueba", reservasActivas: n };
  }
  try {
    return { tipo: "conectado", nombre: await ctx.calendario.nombre() };
  } catch (e) {
    if (e instanceof CalendarioNoDisponible) return { tipo: "fallo", mensaje: e.message };
    throw e;
  }
}
