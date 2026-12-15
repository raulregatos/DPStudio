import { createHash } from "node:crypto";
import { and, asc, eq, notInArray } from "drizzle-orm";
import { repetido } from "@/db";
import { ajustes, codigosAcceso, portada, tiposSesion } from "@/db/esquema";
import { completarReglas, OPCIONES, problemasDeReglas, type Horario, type Regla } from "@/dominio/tipos";
import { comprobarCodigo } from "./acceso";
import { leerCarpetaDeBeats } from "./beats";
import { esUuid } from "./claves";
import { delEstudio, leerAjustes, type Ctx } from "./contexto";
import { emailValido, importe, instagramValido } from "./formularios";
import { DatosNoValidos } from "./reservas";

export const DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"] as const;
const MAX_FOTO = 900_000;

const t = (d: FormData, c: string) => String(d.get(c) ?? "").trim().replaceAll("\r\n", "\n");
const texto = (d: FormData, campo: string, etiqueta: string, max: number) => {
  const v = t(d, campo);
  if (v.length > max) throw new DatosNoValidos(`${etiqueta}: el texto es demasiado largo.`);
  return v;
};

function leerHorario(d: FormData): Horario {
  const horario = {} as Horario;
  const iguales = !d.has("distintas");
  DIAS.forEach((dia, i) => {
    const clave = String(i + 1) as keyof Horario;
    if (!d.has(`abre${clave}`)) {
      horario[clave] = null;
      return;
    }
    const [desde, hasta] = iguales ? [t(d, "desde"), t(d, "hasta")] : [t(d, `desde${clave}`), t(d, `hasta${clave}`)];
    if (!/^([01]\d|2[0-3]):[03]0$/.test(desde) || !/^(([01]\d|2[0-3]):[03]0|24:00)$/.test(hasta))
      throw new DatosNoValidos(`${iguales ? "Horario" : dia}: elige las horas de apertura y cierre.`);
    horario[clave] = { desde, hasta };
  });
  return horario;
}

function leerTiposDe(d: FormData) {
  const [ids, nombres, precios] = ["sesion_id", "sesion_nombre", "sesion_precio"].map((c) => d.getAll(c).map((v) => String(v).trim()));
  return ids.flatMap((id, i) => {
    const [nombre, precio] = [nombres[i] ?? "", precios[i] ?? ""];
    if (!nombre && !precio) return []; // Una fila que se añadió y se dejó vacía.
    if (!esUuid(id)) throw new DatosNoValidos("Recarga la página y vuelve a intentarlo.");
    if (!nombre) throw new DatosNoValidos("Sesiones: falta el nombre de una.");
    if (nombre.length > 60) throw new DatosNoValidos("Sesiones: el nombre es demasiado largo.");
    return [{ id, nombre, precioHora: precio ? importe.parse(precio) : null, activo: true, orden: i + 1 }];
  });
}

function leerEnlace(d: FormData) {
  const [enlaceTexto, url] = [texto(d, "enlace_texto", "Enlace", 40), texto(d, "enlace_url", "Enlace", 500)];
  if (!enlaceTexto && !url) return { enlaceTexto: "", enlaceUrl: "" };
  if (!enlaceTexto || !url) throw new DatosNoValidos("Enlace: escribe el texto y la dirección, o deja los dos vacíos.");
  const enlaceUrl = URL.parse(/^[a-z]+:/i.test(url) ? url : `https://${url}`);
  if (enlaceUrl?.protocol !== "https:" || !enlaceUrl.hostname.includes("."))
    throw new DatosNoValidos("Enlace: copia la dirección completa, como https://…");
  return { enlaceTexto, enlaceUrl: enlaceUrl.href };
}

/** La foto llega ya reducida por el navegador, siempre en JPEG. */
async function leerFoto(d: FormData) {
  const foto = d.get("foto");
  if (!(foto instanceof Blob) || foto.size === 0) return null;
  const datos = Buffer.from(await foto.arrayBuffer());
  const [ancho, alto] = [Number(t(d, "foto_ancho")), Number(t(d, "foto_alto"))];
  const esJpeg = datos[0] === 0xff && datos[1] === 0xd8 && datos[2] === 0xff;
  const medida = (n: number) => Number.isInteger(n) && n > 0 && n <= 4000;
  if (!esJpeg || datos.length > MAX_FOTO || !medida(ancho) || !medida(alto)) throw new DatosNoValidos("No se ha podido usar esa foto. Prueba con otra.");
  return { tipo: "image/jpeg" as const, datos, ancho, alto, version: createHash("sha256").update(datos).digest("hex").slice(0, 16) };
}

/** Guarda la página de Ajustes de una vez: o todo o nada. Puede quedar a medias, y entonces «faltaPorHacer» dice qué falta. */
export async function guardarAjustes(ctx: Ctx, d: FormData) {
  const a = await leerAjustes(ctx);
  const elegidas = Object.fromEntries(
    (Object.keys(OPCIONES) as Regla[]).map((campo) => {
      const n = Number(t(d, campo));
      // El valor que ya tenía vale aunque no esté en la lista.
      if (!OPCIONES[campo].some(([v]) => v === n) && n !== a.reglas[campo]) throw new DatosNoValidos("Elige una opción de cada lista.");
      return [campo, n];
    }),
  ) as Record<Regla, number>;
  const reglas = completarReglas({ ...elegidas, zona: a.reglas.zona, horario: leerHorario(d) });
  const [problema] = problemasDeReglas(reglas);
  if (problema) throw new DatosNoValidos(problema);

  const estudio = texto(d, "estudio", "Nombre del estudio", 80);
  if (!estudio) throw new DatosNoValidos("Falta el nombre del estudio.");
  const usaSenal = d.has("usa_senal");
  const valores = {
    reglas,
    estudio,
    usaSenal,
    // Al decir que no, se guarda lo que hubiera por si vuelve a pedirla.
    ...(usaSenal && { instruccionesSenal: texto(d, "instrucciones", "Cómo enviarte la señal", 1000) }),
    productor: texto(d, "productor", "Tu nombre", 80),
    instagram: t(d, "instagram") ? instagramValido.parse(t(d, "instagram")) : "",
    direccion: texto(d, "direccion", "Dirección", 200),
    notaConfirmacion: texto(d, "nota", "Email de confirmación", 1000),
    condiciones: texto(d, "condiciones", "Condiciones", 2000),
    ...leerEnlace(d),
    beatsCarpeta: await leerCarpetaDeBeats(ctx, d, a.beatsCarpeta),
  };
  const tipos = leerTiposDe(d);
  const foto = await leerFoto(d);

  await ctx.db.transaction(async (tx) => {
    await tx.update(ajustes).set(valores).where(eq(ajustes.id, ctx.estudio));
    const ids = tipos.map((s) => s.id);
    await tx.delete(tiposSesion).where(and(delEstudio(ctx, tiposSesion), eq(tiposSesion.activo, true), ids.length ? notInArray(tiposSesion.id, ids) : undefined));
    for (const { id, ...s } of tipos) {
      const [guardado] = await tx
        .insert(tiposSesion)
        .values({ id, estudioId: ctx.estudio, ...s })
        // El id viene del navegador: si es de otro estudio, no se toca.
        .onConflictDoUpdate({ target: tiposSesion.id, set: s, setWhere: delEstudio(ctx, tiposSesion) })
        .returning({ id: tiposSesion.id });
      if (!guardado) throw new DatosNoValidos("Recarga la página y vuelve a intentarlo.");
    }
    if (foto) await tx.insert(portada).values({ estudioId: ctx.estudio, ...foto }).onConflictDoUpdate({ target: portada.estudioId, set: foto });
    else if (d.has("sin_foto")) await tx.delete(portada).where(delEstudio(ctx, portada));
  });
}

export const leerTipos = (ctx: Ctx) =>
  ctx.db.select().from(tiposSesion).where(and(delEstudio(ctx, tiposSesion), eq(tiposSesion.activo, true))).orderBy(asc(tiposSesion.orden));

/** Lo necesario para enseñarla, sin los datos. */
export async function leerPortada(ctx: Ctx) {
  const [p] = await ctx.db.select({ ancho: portada.ancho, alto: portada.alto, version: portada.version }).from(portada).where(delEstudio(ctx, portada));
  return p ?? null;
}

/** La foto entera, para la imagen que sale al compartir su enlace. El generador de esa imagen no lee WebP. */
export async function fotoParaCompartir(ctx: Ctx) {
  const [p] = await ctx.db.select({ tipo: portada.tipo, datos: portada.datos }).from(portada).where(delEstudio(ctx, portada));
  return p && p.tipo === "image/jpeg" ? `data:image/jpeg;base64,${Buffer.from(p.datos).toString("base64")}` : null;
}

/** Cambia el email con el que entra. Solo con el código que ha llegado al nuevo: uno mal escrito le dejaría fuera. */
export async function cambiarEmail(ctx: Ctx, d: FormData) {
  const email = emailValido.parse(t(d, "email"));
  const codigo = await comprobarCodigo(ctx, email, t(d, "codigo"));
  try {
    await ctx.db.transaction(async (tx) => {
      await tx.update(codigosAcceso).set({ usadoEn: ctx.ahora }).where(eq(codigosAcceso.id, codigo));
      await tx.update(ajustes).set({ emailProductor: email }).where(eq(ajustes.id, ctx.estudio));
    });
  } catch (e) {
    if (repetido(e) === "ajustes_email") throw new DatosNoValidos("Ese email ya es el de otro estudio. Usa uno distinto.");
    throw e;
  }
}

export const emailNuevo = (d: FormData) => emailValido.parse(t(d, "email"));
