import { and, count, desc, eq, gt, isNull, lt, sql } from "drizzle-orm";
import { codigosAcceso, correos, sesionesProductor } from "@/db/esquema";
import { HORA, MINUTO } from "@/dominio/plazos";
import { codigoNuevo, coincide, hashCodigo, hashToken, tokenNuevo } from "./claves";
import { enviarPendientes } from "./avisos";
import { leerAjustes, type Ctx } from "./contexto";

export const DIAS_SESION = 90;
const VALIDEZ_MIN = 15;
const MAX_INTENTOS = 5;
const MAX_POR_EMAIL_HORA = 5;
const MAX_TOTAL_HORA = 30;

export class AccesoDenegado extends Error {}

async function dentroDelLimite(ctx: Ctx, uso: "cliente" | "productor", email: string): Promise<boolean> {
  const haceUnaHora = new Date(ctx.ahora.getTime() - HORA);
  const [n] = await ctx.db
    .select({
      total: count(),
      suyos: sql<number>`count(*) filter (where ${codigosAcceso.email} = ${email})`.mapWith(Number),
    })
    .from(codigosAcceso)
    .where(and(eq(codigosAcceso.uso, uso), gt(codigosAcceso.creadoEn, haceUnaHora)));
  return n.suyos < MAX_POR_EMAIL_HORA && n.total < MAX_TOTAL_HORA;
}

async function crearCodigo(ctx: Ctx, uso: "cliente" | "productor", email: string, hash: string) {
  const [c] = await ctx.db
    .insert(codigosAcceso)
    .values({ uso, email, hash, creadoEn: ctx.ahora, caducaEn: new Date(ctx.ahora.getTime() + VALIDEZ_MIN * MINUTO) })
    .returning();
  return c;
}

/** Envía al cliente el código que demuestra que el email es suyo. */
export async function pedirCodigo(ctx: Ctx, email: string, para = "terminar tu solicitud") {
  if (!(await dentroDelLimite(ctx, "cliente", email)))
    throw new AccesoDenegado("Se han pedido demasiados códigos. Espera un rato y vuelve a intentarlo.");
  const { estudio } = await leerAjustes(ctx.db);
  const codigo = codigoNuevo();
  const c = await crearCodigo(ctx, "cliente", email, hashCodigo(ctx.secreto, email, codigo));
  await ctx.db.insert(correos).values({
    clave: `codigo:${c.id}`,
    para: email,
    asunto: `${codigo} es tu código para ${estudio}`,
    cuerpo: `Escribe este código para ${para}: ${codigo}\n\nCaduca en ${VALIDEZ_MIN} minutos. Si no lo has pedido tú, ignora este mensaje.`,
    creadoEn: ctx.ahora,
  });
  await enviarPendientes(ctx);
}

/** Devuelve el id del código. Se gasta al crear la solicitud, no antes: si el hueco falla, sigue valiendo. */
export async function comprobarCodigo(ctx: Ctx, email: string, codigo: string): Promise<string> {
  const [ultimo] = await ctx.db
    .select()
    .from(codigosAcceso)
    .where(and(eq(codigosAcceso.uso, "cliente"), eq(codigosAcceso.email, email)))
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

/** Envía el enlace de entrada. No dice si el email es el del productor. */
export async function pedirEnlace(ctx: Ctx, email: string, siguiente: string) {
  const a = await leerAjustes(ctx.db);
  if (email !== a.emailProductor.toLowerCase()) return;
  if (!(await dentroDelLimite(ctx, "productor", email))) return;
  const token = tokenNuevo();
  const c = await crearCodigo(ctx, "productor", email, hashToken(token));
  const url = new URL("/panel/entrar", ctx.urlBase);
  url.searchParams.set("token", token);
  url.searchParams.set("siguiente", rutaSegura(siguiente));
  await ctx.db.insert(correos).values({
    clave: `enlace:${c.id}`,
    para: a.emailProductor,
    asunto: "Tu enlace para entrar",
    cuerpo: `Pulsa el botón para entrar en el panel. El enlace sirve una vez y caduca en ${VALIDEZ_MIN} minutos.`,
    botones: [{ texto: "Entrar", url: url.toString() }],
    creadoEn: ctx.ahora,
  });
  await enviarPendientes(ctx);
}

/** Canjea el enlace por una sesión. Devuelve la clave que va en la cookie. */
export async function entrar(ctx: Ctx, token: string): Promise<string> {
  const [c] = await ctx.db
    .update(codigosAcceso)
    .set({ usadoEn: ctx.ahora })
    .where(
      and(
        eq(codigosAcceso.uso, "productor"),
        eq(codigosAcceso.hash, hashToken(token)),
        isNull(codigosAcceso.usadoEn),
        gt(codigosAcceso.caducaEn, ctx.ahora),
      ),
    )
    .returning();
  if (!c) throw new AccesoDenegado("Este enlace ya se ha usado o ha caducado. Pide otro.");
  const sesion = tokenNuevo();
  await ctx.db.insert(sesionesProductor).values({
    hash: hashToken(sesion),
    caducaEn: new Date(ctx.ahora.getTime() + DIAS_SESION * 24 * HORA),
  });
  return sesion;
}

export async function sesionValida(ctx: Ctx, sesion: string | undefined): Promise<boolean> {
  if (!sesion) return false;
  const [s] = await ctx.db
    .select()
    .from(sesionesProductor)
    .where(and(eq(sesionesProductor.hash, hashToken(sesion)), gt(sesionesProductor.caducaEn, ctx.ahora)));
  return s !== undefined;
}

export async function salir(ctx: Ctx, sesion: string | undefined) {
  if (sesion) await ctx.db.delete(sesionesProductor).where(eq(sesionesProductor.hash, hashToken(sesion)));
}

/** Solo rutas del panel: un enlace manipulado no puede llevar a otra web. */
export function rutaSegura(ruta: string | null | undefined): string {
  return ruta && /^\/panel(\/[\w/-]*)?$/.test(ruta) && !ruta.includes("//") ? ruta : "/panel";
}
