import { and, count, desc, eq, gt, isNull, lt, or, sql } from "drizzle-orm";
import type { Tx } from "@/db";
import { ajustes, codigosAcceso, correos, sesionesProductor } from "@/db/esquema";
import { HORA, MINUTO } from "@/dominio/plazos";
import { codigoNuevo, coincide, hashCodigo, hashToken, tokenNuevo } from "./claves";
import { enviadosHoy, enviarPendientes, TOPE_CODIGOS, TOPE_DESCARGAS } from "./avisos";
import { delEstudio, emailAdmin, leerAjustes, type Base, type Ctx } from "./contexto";

export const DIAS_SESION = 90;
const VALIDEZ_MIN = 15;
const MAX_INTENTOS = 5;
const MAX_POR_EMAIL_HORA = 5;
/** Por estudio, para que las prisas o los abusos en uno no dejen sin códigos a los demás. */
const MAX_ESTUDIO_HORA = 30;
const MAX_ESTUDIO_DIA = 120;
/** A una misma persona, contando todos los estudios: que nadie le llene el buzón desde varias páginas. */
const MAX_POR_EMAIL_TOTAL = 10;

export class AccesoDenegado extends Error {}

/** Cada uso tiene sus límites por estudio, y su código no vale para los demás. */
type Uso = (typeof codigosAcceso.$inferSelect)["uso"];
type UsoDeCliente = Exclude<Uso, "productor">;

const deQuien = (estudio: number | null) =>
  estudio === null ? isNull(codigosAcceso.estudioId) : eq(codigosAcceso.estudioId, estudio);

async function dentroDelLimite(base: Base, estudio: number | null, uso: Uso, email: string): Promise<boolean> {
  const haceUnaHora = new Date(base.ahora.getTime() - HORA);
  const [n] = await base.db
    .select({
      dia: count(),
      hora: sql<number>`count(*) filter (where ${codigosAcceso.creadoEn} > ${haceUnaHora.toISOString()})`.mapWith(Number),
      suyos: sql<number>`count(*) filter (where ${codigosAcceso.creadoEn} > ${haceUnaHora.toISOString()} and ${codigosAcceso.email} = ${email})`.mapWith(Number),
    })
    .from(codigosAcceso)
    .where(and(deQuien(estudio), eq(codigosAcceso.uso, uso), gt(codigosAcceso.creadoEn, new Date(base.ahora.getTime() - 24 * HORA))));
  return n.suyos < MAX_POR_EMAIL_HORA && n.hora < MAX_ESTUDIO_HORA && n.dia < MAX_ESTUDIO_DIA;
}

async function crearCodigo(base: Base, estudioId: number | null, uso: Uso, email: string, hash: string) {
  const [c] = await base.db
    .insert(codigosAcceso)
    .values({ estudioId, uso, email, hash, creadoEn: base.ahora, caducaEn: new Date(base.ahora.getTime() + VALIDEZ_MIN * MINUTO) })
    .returning();
  return c;
}

/** Envía al cliente el código que demuestra que el email es suyo. */
export async function pedirCodigo(ctx: Ctx, email: string, para = "terminar tu solicitud", uso: UsoDeCliente = "cliente") {
  if (!(await dentroDelLimite(ctx, ctx.estudio, uso, email)))
    throw new AccesoDenegado("Se han pedido demasiados códigos. Espera un rato y vuelve a intentarlo.");
  const [{ n }] = await ctx.db
    .select({ n: count() })
    .from(codigosAcceso)
    // A propósito, de todos los estudios.
    .where(and(eq(codigosAcceso.email, email), gt(codigosAcceso.creadoEn, new Date(ctx.ahora.getTime() - HORA))));
  if (n >= MAX_POR_EMAIL_TOTAL) throw new AccesoDenegado("Se han pedido demasiados códigos. Espera un rato y vuelve a intentarlo.");
  if ((await enviadosHoy(ctx)) >= (uso === "descarga" ? TOPE_DESCARGAS : TOPE_CODIGOS)) throw new AccesoDenegado("Ahora mismo no podemos enviar el código. Vuelve a intentarlo en unas horas.");
  const { estudio } = await leerAjustes(ctx);
  const codigo = codigoNuevo();
  const c = await crearCodigo(ctx, ctx.estudio, uso, email, hashCodigo(ctx.secreto, email, codigo));
  await ctx.db.insert(correos).values({
    estudioId: ctx.estudio,
    clave: `codigo:${c.id}`,
    para: email,
    asunto: `${codigo} es tu código para ${estudio}`,
    cuerpo: `Escribe este código para ${para}: ${codigo}\n\nCaduca en ${VALIDEZ_MIN} minutos. Si no lo has pedido tú, ignora este mensaje.`,
    creadoEn: ctx.ahora,
  });
  await enviarPendientes(ctx);
  // Si no ha salido, que lo sepa ahora en vez de esperar un código que no llega.
  const sinSalir = await ctx.db
    .delete(correos)
    .where(and(eq(correos.clave, `codigo:${c.id}`), isNull(correos.enviadoEn)))
    .returning({ id: correos.id });
  if (sinSalir.length === 0) return;
  await ctx.db.delete(codigosAcceso).where(and(delEstudio(ctx, codigosAcceso), eq(codigosAcceso.id, c.id)));
  throw new AccesoDenegado("No hemos podido enviar el código. Vuelve a intentarlo en unos minutos.");
}

/** Devuelve el id del código. Se gasta al crear la solicitud, no antes: si el hueco falla, sigue valiendo. */
export async function comprobarCodigo(ctx: Ctx, email: string, codigo: string, uso: UsoDeCliente = "cliente"): Promise<string> {
  const [ultimo] = await ctx.db
    .select()
    .from(codigosAcceso)
    .where(and(delEstudio(ctx, codigosAcceso), eq(codigosAcceso.uso, uso), eq(codigosAcceso.email, email)))
    .orderBy(desc(codigosAcceso.creadoEn))
    .limit(1);
  if (!ultimo || ultimo.usadoEn || ultimo.caducaEn <= ctx.ahora)
    throw new AccesoDenegado("El código ha caducado. Pide otro.");
  // El intento se cuenta antes de comparar, para que no se puedan probar muchos a la vez.
  const [vigente] = await ctx.db
    .update(codigosAcceso)
    .set({ intentos: sql`${codigosAcceso.intentos} + 1` })
    .where(and(eq(codigosAcceso.id, ultimo.id), lt(codigosAcceso.intentos, MAX_INTENTOS)))
    .returning();
  if (!vigente) throw new AccesoDenegado("Demasiados intentos con ese código. Pide otro.");
  if (!coincide(ultimo.hash, hashCodigo(ctx.secreto, email, codigo)))
    throw new AccesoDenegado("El código no es correcto. Revisa el último email que te enviamos.");
  await ctx.db.update(codigosAcceso).set({ intentos: 0 }).where(eq(codigosAcceso.id, ultimo.id));
  return ultimo.id;
}

/** Cada código sirve una vez. Va en la transacción de lo que permite hacer: si eso falla, sigue valiendo. */
export async function gastarCodigo(tx: Tx, ctx: Ctx, id: string) {
  const usados = await tx
    .update(codigosAcceso)
    .set({ usadoEn: ctx.ahora })
    .where(and(delEstudio(ctx, codigosAcceso), eq(codigosAcceso.id, id), isNull(codigosAcceso.usadoEn)))
    .returning({ id: codigosAcceso.id });
  if (usados.length === 0) throw new AccesoDenegado("Ese código ya se ha usado. Pide otro.");
}

/** Envía el enlace de entrada. No dice si el email es el de alguien. */
export async function pedirEnlace(base: Base, email: string, siguiente: string) {
  const [a] = await base.db.select({ id: ajustes.id }).from(ajustes).where(sql`lower(${ajustes.emailProductor}) = ${email}`);
  if (!a && email !== emailAdmin()) return;
  const estudioId = a?.id ?? null;
  if (!(await dentroDelLimite(base, estudioId, "productor", email))) return;
  const token = tokenNuevo();
  const c = await crearCodigo(base, estudioId, "productor", email, hashToken(token));
  const url = new URL("/panel/entrar", base.urlBase);
  url.searchParams.set("token", token);
  url.searchParams.set("siguiente", rutaSegura(siguiente));
  await base.db.insert(correos).values({
    estudioId,
    clave: `enlace:${c.id}`,
    para: email,
    asunto: "Tu enlace para entrar",
    cuerpo: `Pulsa el botón para entrar en el panel. El enlace sirve una vez y caduca en ${VALIDEZ_MIN} minutos.`,
    botones: [{ texto: "Entrar", url: url.toString() }],
    creadoEn: base.ahora,
  });
  await enviarPendientes(base);
}

/** Canjea el enlace por una sesión. Devuelve la clave que va en la cookie. */
export async function entrar(base: Base, token: string): Promise<string> {
  const [c] = await base.db
    .update(codigosAcceso)
    .set({ usadoEn: base.ahora })
    .where(
      and(
        eq(codigosAcceso.uso, "productor"),
        eq(codigosAcceso.hash, hashToken(token)),
        isNull(codigosAcceso.usadoEn),
        gt(codigosAcceso.caducaEn, base.ahora),
      ),
    )
    .returning();
  if (!c) throw new AccesoDenegado("Este enlace ya se ha usado o ha caducado. Pide otro.");
  return abrirSesion(base, c.estudioId, c.email);
}

/** `email` tiene que estar comprobado: decide si además administra la web. */
export async function abrirSesion(base: Base, estudioId: number | null, email: string): Promise<string> {
  const sesion = tokenNuevo();
  await base.db.insert(sesionesProductor).values({
    hash: hashToken(sesion),
    estudioId,
    admin: email !== "" && email === emailAdmin() ? email : null,
    caducaEn: new Date(base.ahora.getTime() + DIAS_SESION * 24 * HORA),
  });
  if (estudioId !== null) await base.db.update(ajustes).set({ ultimaEntradaEn: base.ahora }).where(eq(ajustes.id, estudioId));
  return sesion;
}

/** Para saber qué estudios se usan. Como mucho, una vez por hora. */
export async function anotarUso(ctx: Ctx) {
  const haceUnaHora = new Date(ctx.ahora.getTime() - HORA);
  await ctx.db
    .update(ajustes)
    .set({ ultimaEntradaEn: ctx.ahora })
    .where(and(eq(ajustes.id, ctx.estudio), or(isNull(ajustes.ultimaEntradaEn), lt(ajustes.ultimaEntradaEn, haceUnaHora))));
}

export interface Sesion {
  /** Nulo: administra la web y no tiene estudio. */
  estudio: number | null;
  admin: boolean;
}

export async function leerSesion(base: Base, sesion: string | undefined): Promise<Sesion | null> {
  if (!sesion) return null;
  const [s] = await base.db
    .select({ estudio: sesionesProductor.estudioId, admin: sesionesProductor.admin })
    .from(sesionesProductor)
    .where(and(eq(sesionesProductor.hash, hashToken(sesion)), gt(sesionesProductor.caducaEn, base.ahora)));
  return s ? { estudio: s.estudio, admin: s.admin !== null && s.admin === emailAdmin() } : null;
}

export async function salir(base: Base, sesion: string | undefined) {
  if (sesion) await base.db.delete(sesionesProductor).where(eq(sesionesProductor.hash, hashToken(sesion)));
}

/** Solo rutas del panel o de administración: un enlace manipulado no puede llevar a otra web. */
export function rutaSegura(ruta: string | null | undefined): string {
  return ruta && /^\/(panel(\/[\w/-]*)?|admin)$/.test(ruta) && !ruta.includes("//") ? ruta : "/panel";
}
