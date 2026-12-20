import { and, desc, eq, gt, inArray, isNull, lte } from "drizzle-orm";
import { DateTime } from "luxon";
import { clientes, correos, descargas, sesionesCliente } from "@/db/esquema";
import { leerBeat } from "@/dominio/beats";
import { MINUTO } from "@/dominio/plazos";
import { beatsDeCarpeta, descargaEnDrive, type Beat } from "@/integraciones/drive";
import { comprobarCodigo, gastarCodigo, pedirCodigo } from "./acceso";
import { tieneBeats } from "./beats";
import { hashToken, tokenNuevo } from "./claves";
import { guardarCliente } from "./clientes";
import { delEstudio, leerAjustes, type Ajustes, type Ctx } from "./contexto";
import { DatosNoValidos } from "./reservas";

/** Cuánto se recuerda quién es, en ese navegador y para ese estudio. */
export const DIAS_IDENTIFICADO = 30;
/** Volver a tocar el mismo beat antes de esto no es otra descarga. */
const REPETIDA_MIN = 10;
/** A esta hora del estudio sale el resumen del día. */
const HORA_RESUMEN = 20;
export const MAX_EN_PANEL = 200;
const MAX_EN_RESUMEN = 40;

/** No ha dicho quién es, o ya ha caducado. */
export class SinIdentificar extends Error {}

export const permiteDescargas = (a: Pick<Ajustes, "beatsCarpeta" | "beatsDescargas" | "suspendidoEn">) =>
  a.beatsDescargas && !a.suspendidoEn && tieneBeats(a);

/** Lo que acepta quien descarga. Es igual para todos los estudios. */
export const condicionesDeDescarga = (a: Pick<Ajustes, "productor" | "estudio">) =>
  `Para escribir y grabar maquetas. Para publicarlo, háblalo antes con ${a.productor || a.estudio}.`;

async function exigirDescargas(ctx: Ctx): Promise<Ajustes> {
  const a = await leerAjustes(ctx);
  if (!permiteDescargas(a)) throw new DatosNoValidos("Ahora mismo no se pueden descargar los beats de esta página.");
  return a;
}

/** El id viene del navegador: solo vale si está en la carpeta de ese estudio. */
async function beatDeSuCarpeta(ctx: Ctx, a: Ajustes, id: string): Promise<Beat> {
  const beats = await beatsDeCarpeta(a.beatsCarpeta, ctx.urlBase).catch(() => null);
  if (!beats) throw new DatosNoValidos("Ahora mismo no se puede descargar. Vuelve a intentarlo en un rato.");
  const beat = beats.find((b) => b.id === id);
  if (!beat) throw new DatosNoValidos("Ese beat ya no está. Recarga la página para ver los de ahora.");
  return beat;
}

export async function pedirCodigoDeDescarga(ctx: Ctx, email: string) {
  await exigirDescargas(ctx);
  await pedirCodigo(ctx, email, "descargar beats", "descarga");
}

/**
 * Comprueba que el email es suyo y lo recuerda. Devuelve la clave que va en la cookie. Antes mira que el beat que quería se
 * pueda descargar: si no, el código le sigue valiendo.
 */
export async function identificar(ctx: Ctx, d: { nombre: string; instagram: string; email: string; codigo: string; beat: string }): Promise<string> {
  const a = await exigirDescargas(ctx);
  await beatDeSuCarpeta(ctx, a, d.beat);
  const codigo = await comprobarCodigo(ctx, d.email, d.codigo, "descarga");
  const clave = tokenNuevo();
  await ctx.db.transaction(async (tx) => {
    await gastarCodigo(tx, ctx, codigo);
    const cliente = await guardarCliente(tx, ctx, d);
    await tx.insert(sesionesCliente).values({
      hash: hashToken(clave),
      estudioId: ctx.estudio,
      clienteId: cliente.id,
      condiciones: condicionesDeDescarga(a),
      caducaEn: new Date(ctx.ahora.getTime() + DIAS_IDENTIFICADO * 24 * 60 * MINUTO),
    });
  });
  return clave;
}

/** Quién está descargando en este navegador, si lo ha dicho. La clave de un estudio no vale en otro. */
export async function quienDescarga(ctx: Ctx, clave: string | undefined) {
  if (!clave) return null;
  const [s] = await ctx.db
    .select({ clienteId: clientes.id, instagram: clientes.instagram, condiciones: sesionesCliente.condiciones })
    .from(sesionesCliente)
    .innerJoin(clientes, eq(clientes.id, sesionesCliente.clienteId))
    .where(and(delEstudio(ctx, sesionesCliente), eq(sesionesCliente.hash, hashToken(clave)), gt(sesionesCliente.caducaEn, ctx.ahora)));
  return s ?? null;
}

export async function olvidar(ctx: Ctx, clave: string | undefined) {
  if (clave) await ctx.db.delete(sesionesCliente).where(and(delEstudio(ctx, sesionesCliente), eq(sesionesCliente.hash, hashToken(clave))));
}

/** Apunta la descarga y, solo entonces, da la dirección de Google de la que baja el archivo. */
export async function descargar(ctx: Ctx, clave: string | undefined, id: string): Promise<string> {
  const a = await exigirDescargas(ctx);
  const quien = await quienDescarga(ctx, clave);
  if (!quien) throw new SinIdentificar("Dinos quién eres para descargarlo.");
  const beat = await beatDeSuCarpeta(ctx, a, id);
  const [reciente] = await ctx.db
    .select({ id: descargas.id })
    .from(descargas)
    .where(
      and(
        delEstudio(ctx, descargas),
        eq(descargas.clienteId, quien.clienteId),
        eq(descargas.beatId, beat.id),
        gt(descargas.en, new Date(ctx.ahora.getTime() - REPETIDA_MIN * MINUTO)),
      ),
    )
    .limit(1);
  if (!reciente)
    await ctx.db.insert(descargas).values({
      estudioId: ctx.estudio,
      clienteId: quien.clienteId,
      beatId: beat.id,
      archivo: beat.archivo,
      condiciones: quien.condiciones,
      en: ctx.ahora,
    });
  return descargaEnDrive(beat.id);
}

/** Si guarda datos de quien ha descargado, aunque ahora ya no lo permita: su página de privacidad tiene que decirlo. */
export async function guardaDescargas(ctx: Ctx): Promise<boolean> {
  const [[d], [s]] = await Promise.all([
    ctx.db.select({ id: descargas.id }).from(descargas).where(delEstudio(ctx, descargas)).limit(1),
    ctx.db.select({ id: sesionesCliente.clienteId }).from(sesionesCliente).where(delEstudio(ctx, sesionesCliente)).limit(1),
  ]);
  return Boolean(d ?? s);
}

/** Para el panel, de la más reciente a la más antigua. */
export async function leerDescargas(ctx: Ctx) {
  const filas = await ctx.db
    .select({ id: descargas.id, archivo: descargas.archivo, en: descargas.en, nombre: clientes.nombre, instagram: clientes.instagram, email: clientes.email })
    .from(descargas)
    .innerJoin(clientes, eq(clientes.id, descargas.clienteId))
    .where(delEstudio(ctx, descargas))
    .orderBy(desc(descargas.en))
    .limit(MAX_EN_PANEL);
  return filas.map(({ archivo, ...f }) => ({ ...f, titulo: leerBeat(archivo).titulo }));
}

/**
 * Un email al día con las descargas que aún no se le han contado. Cada descarga se marca al contarla, en la misma
 * transacción: se puede repetir, y si la web estaba parada a esa hora, sale cuando vuelve.
 */
export async function resumirDescargas(ctx: Ctx) {
  const a = await leerAjustes(ctx);
  const ahora = DateTime.fromJSDate(ctx.ahora, { zone: a.reglas.zona });
  const hoy = ahora.startOf("day").set({ hour: HORA_RESUMEN });
  const corte = hoy <= ahora ? hoy : hoy.minus({ days: 1 });
  await ctx.db.transaction(async (tx) => {
    const nuevas = await tx
      .update(descargas)
      .set({ avisadaEn: ctx.ahora })
      .where(and(delEstudio(ctx, descargas), isNull(descargas.avisadaEn), lte(descargas.en, corte.toJSDate())))
      .returning({ clienteId: descargas.clienteId, archivo: descargas.archivo, en: descargas.en });
    if (nuevas.length === 0) return;
    const gente = await tx
      .select({ id: clientes.id, nombre: clientes.nombre, instagram: clientes.instagram })
      .from(clientes)
      .where(and(delEstudio(ctx, clientes), inArray(clientes.id, [...new Set(nuevas.map((d) => d.clienteId))])));
    nuevas.sort((x, y) => x.en.getTime() - y.en.getTime());
    const lineas = gente.map((c) => {
      const suyos = new Set(nuevas.filter((d) => d.clienteId === c.id).map((d) => leerBeat(d.archivo).titulo));
      return `${c.nombre} (@${c.instagram}): ${[...suyos].join(", ")}`;
    });
    const sobran = lineas.length - MAX_EN_RESUMEN;
    await tx.insert(correos).values({
      estudioId: ctx.estudio,
      clave: `descargas:${ctx.estudio}:${ctx.ahora.toISOString()}`,
      para: a.emailProductor,
      asunto: nuevas.length === 1 ? "1 descarga nueva de tus beats" : `${nuevas.length} descargas nuevas de tus beats`,
      cuerpo: `Quién ha descargado beats de tu página desde el último resumen:\n\n${lineas.slice(0, MAX_EN_RESUMEN).join("\n")}${sobran > 0 ? `\nY ${sobran} más.` : ""}`,
      botones: [{ texto: "Ver las descargas", url: `${ctx.urlBase}/panel/descargas` }],
      creadoEn: ctx.ahora,
    });
  });
}
