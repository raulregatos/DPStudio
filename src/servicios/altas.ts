import { and, count, desc, eq, gt, isNotNull, isNull, sql } from "drizzle-orm";
import { ESTUDIO_EN_BLANCO, repetido } from "@/db";
import { ajustes, codigosAcceso, invitaciones, reservas, sesionesProductor } from "@/db/esquema";
import { aSlug, problemaDeSlug } from "@/dominio/servicio";
import { identificar, urlEntrada, type Identidad } from "@/integraciones/google";
import { abrirSesion, AccesoDenegado, rutaSegura } from "./acceso";
import { hashToken, tokenNuevo } from "./claves";
import { credencialesDeGoogle, soltarCalendario } from "./conexion";
import { delEstudio, emailAdmin, estudioPorId, leerAjustes, type Base, type Ctx } from "./contexto";
import { DatosNoValidos } from "./reservas";
import type { Entrada } from "./sesion-web";

const DIA = 86_400_000;
export const DIAS_INVITACION = 30;
/** Cambia con el texto de /condiciones: así se sabe qué aceptó cada uno. */
export const VERSION_CONDICIONES = "2026-12-17";

/** Debe coincidir letra por letra con la dirección autorizada en Google. */
export const vueltaDeEntrada = (base: Pick<Base, "urlBase">) => `${base.urlBase}/entrar/vuelta`;

/** Prepara la ida a Google. Lo que devuelve en `entrada` hay que guardarlo en el navegador hasta la vuelta. */
export function empezarEntrada(base: Base, d: { siguiente?: string; invitacion?: string; unir?: boolean }): { url: string; entrada: Entrada } {
  const entrada: Entrada = { estado: tokenNuevo(), nonce: tokenNuevo(), verificador: tokenNuevo(), ...d, siguiente: rutaSegura(d.siguiente) };
  return { url: urlEntrada(credencialesDeGoogle(), vueltaDeEntrada(base), entrada), entrada };
}

export const quienVuelve = (base: Base, codigo: string, entrada: Entrada) =>
  identificar(credencialesDeGoogle(), codigo, vueltaDeEntrada(base), entrada);

const vigente = (base: Base) => and(isNull(invitaciones.usadaEn), gt(invitaciones.caducaEn, base.ahora));

/** Abre la sesión de quien ya tiene estudio. Con una invitación, empieza el alta. Para los demás no hay entrada. */
export async function entrarConGoogle(
  base: Base,
  quien: Identidad,
  invitacion?: string,
): Promise<{ sesion: string; aDonde: "panel" | "admin" } | { alta: string }> {
  const [suyo] = await base.db.select({ id: ajustes.id }).from(ajustes).where(eq(ajustes.googleId, quien.id));
  if (suyo && invitacion && (await invitacionVigente(base, invitacion))?.traspaso)
    throw new AccesoDenegado("Esta cuenta de Google ya tiene un estudio, y solo puede tener uno. Entra con la de quien se lo queda.");
  if (suyo) return { sesion: await abrirSesion(base, suyo.id, quien.email), aDonde: "panel" };

  // Quien entraba por email queda unido a su cuenta la primera vez que usa Google con ese mismo email.
  const [porEmail] = await base.db
    .update(ajustes)
    .set({ googleId: quien.id })
    .where(and(sql`lower(${ajustes.emailProductor}) = ${quien.email}`, isNull(ajustes.googleId)))
    .returning({ id: ajustes.id });
  if (porEmail) return { sesion: await abrirSesion(base, porEmail.id, quien.email), aDonde: "panel" };

  if (invitacion) {
    const alta = tokenNuevo();
    const [i] = await base.db
      .update(invitaciones)
      .set({ googleId: quien.id, email: quien.email, altaHash: hashToken(alta) })
      .where(and(eq(invitaciones.hash, hashToken(invitacion)), vigente(base)))
      .returning({ id: invitaciones.id });
    if (i) return { alta };
    throw new AccesoDenegado("Esta invitación ya se ha usado o ha caducado. Pide otra.");
  }
  if (quien.email === emailAdmin()) return { sesion: await abrirSesion(base, null, quien.email), aDonde: "admin" };
  throw new AccesoDenegado("Esta cuenta de Google no tiene ningún estudio. Para abrir uno hace falta una invitación.");
}

/** Desde dentro del panel: a partir de ahora también entra con esta cuenta. */
export async function unirGoogle(ctx: Ctx, quien: Identidad) {
  try {
    await ctx.db.update(ajustes).set({ googleId: quien.id }).where(eq(ajustes.id, ctx.estudio));
  } catch (e) {
    if (repetido(e) === "ajustes_google_id_unique") throw new DatosNoValidos("Esa cuenta de Google ya es de otro estudio.");
    throw e;
  }
}

/** Sin usar, una invitación con estudio es un traspaso: quien la abra se queda con él. Nulo: no vale. */
export async function invitacionVigente(base: Base, token: string): Promise<{ traspaso: string | null } | null> {
  const [i] = await base.db
    .select({ traspaso: ajustes.estudio })
    .from(invitaciones)
    .leftJoin(ajustes, eq(ajustes.id, invitaciones.estudioId))
    .where(and(eq(invitaciones.hash, hashToken(token)), vigente(base)));
  return i ?? null;
}

/** La invitación que está usando, ya con su cuenta. `clave` la tiene solo el navegador que volvió de Google. */
export async function altaEnCurso(base: Base, clave: string | undefined) {
  if (!clave) return null;
  const [i] = await base.db
    .select({ id: invitaciones.id, googleId: invitaciones.googleId, email: invitaciones.email, estudioId: invitaciones.estudioId, traspaso: ajustes.estudio })
    .from(invitaciones)
    .leftJoin(ajustes, eq(ajustes.id, invitaciones.estudioId))
    .where(and(eq(invitaciones.altaHash, hashToken(clave)), isNotNull(invitaciones.googleId), vigente(base)));
  return i ?? null;
}

/** Abre el estudio y gasta la invitación. Devuelve la sesión. */
export async function completarAlta(base: Base, clave: string | undefined, d: FormData): Promise<string> {
  const alta = await altaEnCurso(base, clave);
  if (!alta) throw new AccesoDenegado("La invitación ha caducado o ya se ha usado. Vuelve a abrir el enlace.");
  if (alta.estudioId !== null) return completarTraspaso(base, alta.id, alta.estudioId, { id: alta.googleId!, email: alta.email! }, d);
  const estudio = String(d.get("estudio") ?? "").trim();
  const slug = aSlug(String(d.get("slug") ?? ""));
  if (!estudio || estudio.length > 80) throw new DatosNoValidos("Escribe el nombre de tu estudio.");
  const problema = problemaDeSlug(slug);
  if (problema) throw new DatosNoValidos(problema);
  if (!d.has("acepto")) throw new DatosNoValidos("Para abrir el estudio hay que aceptar las condiciones.");
  try {
    const id = await base.db.transaction(async (tx) => {
      const [nuevo] = await tx
        .insert(ajustes)
        .values({
          ...ESTUDIO_EN_BLANCO,
          slug,
          estudio,
          emailProductor: alta.email!,
          googleId: alta.googleId,
          creadoEn: base.ahora,
          condicionesServicio: VERSION_CONDICIONES,
          condicionesServicioEn: base.ahora,
        })
        .returning({ id: ajustes.id });
      const gastadas = await tx
        .update(invitaciones)
        .set({ usadaEn: base.ahora, estudioId: nuevo.id, altaHash: null })
        .where(and(eq(invitaciones.id, alta.id), vigente(base)))
        .returning({ id: invitaciones.id });
      if (gastadas.length === 0) throw new AccesoDenegado("Esta invitación ya se ha usado.");
      return nuevo.id;
    });
    return await abrirSesion(base, id, alta.email!);
  } catch (e) {
    const cual = repetido(e);
    if (cual === "ajustes_slug_unique") throw new DatosNoValidos("Esa dirección ya la tiene otro estudio. Prueba con otra.");
    if (cual !== null) throw new DatosNoValidos("Tu cuenta ya tiene un estudio. Entra con Google.");
    throw e;
  }
}

/**
 * El estudio pasa a otra persona, con su página, sus ajustes y sus reservas. Quien lo tenía deja de entrar, y su calendario
 * se desconecta: la nueva tiene que conectar el suyo.
 */
async function completarTraspaso(base: Base, invitacion: string, estudio: number, quien: Identidad, d: FormData): Promise<string> {
  if (!d.has("acepto")) throw new DatosNoValidos("Para quedarte con el estudio hay que aceptar las condiciones.");
  const ctx = await estudioPorId(base, estudio);
  if (!ctx) throw new AccesoDenegado("Ese estudio ya no existe.");
  const antes = await leerAjustes(ctx);
  try {
    await base.db.transaction(async (tx) => {
      const gastadas = await tx
        .update(invitaciones)
        .set({ usadaEn: base.ahora, altaHash: null })
        .where(and(eq(invitaciones.id, invitacion), vigente(base)))
        .returning({ id: invitaciones.id });
      if (gastadas.length === 0) throw new AccesoDenegado("Este enlace ya se ha usado.");
      await tx
        .update(ajustes)
        .set({
          googleId: quien.id, emailProductor: quien.email, googlePermiso: null, calendarioId: null, calendarioCuenta: null,
          condicionesServicio: VERSION_CONDICIONES, condicionesServicioEn: base.ahora,
        })
        .where(eq(ajustes.id, estudio));
      await tx.delete(sesionesProductor).where(eq(sesionesProductor.estudioId, estudio));
      await tx.delete(codigosAcceso).where(and(delEstudio(ctx, codigosAcceso), eq(codigosAcceso.uso, "productor")));
    });
  } catch (e) {
    if (repetido(e) !== null) throw new DatosNoValidos("Esa cuenta de Google o ese email ya son de otro estudio.");
    throw e;
  }
  // Con el traspaso hecho: si Google falla, lo único que queda son unos eventos en el calendario de quien lo tenía.
  await soltarCalendario(ctx, antes).catch((e) => console.error("No se ha podido vaciar el calendario anterior", e));
  return abrirSesion(base, estudio, quien.email);
}

// ---------- Administración ----------

/** Enlace para que otra persona se quede con un estudio que ya existe. El anterior, si lo había, deja de valer. */
export async function crearTraspaso(base: Base, estudio: number): Promise<string> {
  const ctx = await estudioPorId(base, estudio);
  if (!ctx) throw new DatosNoValidos("Ese estudio ya no existe.");
  await base.db.delete(invitaciones).where(and(eq(invitaciones.estudioId, estudio), isNull(invitaciones.usadaEn)));
  return nuevaInvitacion(base, `Traspaso de ${(await leerAjustes(ctx)).estudio}`, estudio);
}

export async function crearInvitacion(base: Base, nota: string): Promise<string> {
  const limpia = nota.trim();
  if (!limpia || limpia.length > 100) throw new DatosNoValidos("Escribe para quién es.");
  return nuevaInvitacion(base, limpia, null);
}

async function nuevaInvitacion(base: Base, nota: string, estudioId: number | null): Promise<string> {
  const token = tokenNuevo();
  await base.db.insert(invitaciones).values({
    hash: hashToken(token), nota, estudioId, creadaEn: base.ahora, caducaEn: new Date(base.ahora.getTime() + DIAS_INVITACION * DIA),
  });
  return `${base.urlBase}/alta/${token}`;
}

export const invitacionesPendientes = (base: Base) =>
  base.db
    .select({ id: invitaciones.id, nota: invitaciones.nota, caducaEn: invitaciones.caducaEn })
    .from(invitaciones)
    .where(vigente(base))
    .orderBy(desc(invitaciones.creadaEn));

export const anularInvitacion = (base: Base, id: string) =>
  base.db.delete(invitaciones).where(and(eq(invitaciones.id, id), isNull(invitaciones.usadaEn)));

/** Qué estudios hay y si se usan. De las reservas, solo cuántas: quiénes son los clientes es cosa de cada estudio. */
export const listarEstudios = (base: Base) =>
  base.db
    .select({
      id: ajustes.id,
      slug: ajustes.slug,
      estudio: ajustes.estudio,
      email: ajustes.emailProductor,
      creadoEn: ajustes.creadoEn,
      ultimaEntradaEn: ajustes.ultimaEntradaEn,
      suspendidoEn: ajustes.suspendidoEn,
      conCalendario: sql<boolean>`${ajustes.googlePermiso} is not null and ${ajustes.calendarioId} is not null`,
      // De los últimos 30 días.
      solicitudes: count(reservas.id),
      confirmadas: count(reservas.confirmadaEn),
      sinRespuesta: sql<number>`count(*) filter (where ${reservas.causa} = 'sin_respuesta')`.mapWith(Number),
      ausencias: sql<number>`count(*) filter (where ${reservas.estado} = 'no_presentado')`.mapWith(Number),
    })
    .from(ajustes)
    .leftJoin(reservas, and(eq(reservas.estudioId, ajustes.id), gt(reservas.creadaEn, new Date(base.ahora.getTime() - 30 * DIA))))
    .groupBy(ajustes.id)
    .orderBy(ajustes.id);

export async function suspender(base: Base, id: number, si: boolean) {
  await base.db.update(ajustes).set({ suspendidoEn: si ? base.ahora : null }).where(eq(ajustes.id, id));
}
