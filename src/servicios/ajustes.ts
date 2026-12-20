import { createHash } from "node:crypto";
import { and, asc, eq, isNotNull, notInArray } from "drizzle-orm";
import { repetido } from "@/db";
import { ajustes, codigosAcceso, extras, portada, tiposSesion } from "@/db/esquema";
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

const columnas = (d: FormData, campos: string[]) => campos.map((c) => d.getAll(c).map((v) => String(v).trim()));
const MAX_EXTRAS = 10;

/**
 * Cada fila trae todos sus campos, también los de la forma de cobrar que no usa: así las listas van a la par.
 * Por bloque hacen falta las horas, su precio y el de cada hora de más.
 */
interface TipoLeido {
  id: string;
  nombre: string;
  activo: boolean;
  orden: number;
  precioHora: number | null;
  horasIncluidas: number | null;
  precioBloque: number | null;
}

function leerTiposDe(d: FormData, duracionMaxH: number): TipoLeido[] {
  const [ids, nombres, formas, precios, horas, bloques] = columnas(d, ["sesion_id", "sesion_nombre", "sesion_forma", "sesion_precio", "sesion_horas", "sesion_bloque"]);
  return ids.flatMap((id, i): TipoLeido[] => {
    const [nombre, precio] = [nombres[i] ?? "", precios[i] ?? ""];
    const porBloque = formas[i] === "bloque";
    if (!nombre && !precio && !(porBloque && bloques[i])) return []; // Una fila que se añadió y se dejó vacía.
    if (!esUuid(id)) throw new DatosNoValidos("Recarga la página y vuelve a intentarlo.");
    if (!nombre) throw new DatosNoValidos("Sesiones: falta el nombre de una.");
    if (nombre.length > 60) throw new DatosNoValidos("Sesiones: el nombre es demasiado largo.");
    const fila = { id, nombre, activo: true, orden: i + 1 };
    if (!porBloque) return [{ ...fila, precioHora: precio ? importe.parse(precio) : null, horasIncluidas: null, precioBloque: null }];
    const n = Number(horas[i]);
    if (!Number.isInteger(n) || n < 1 || !bloques[i] || !precio)
      throw new DatosNoValidos(`Sesiones: en «${nombre}», pon cuántas horas incluye, su precio y el de cada hora de más.`);
    if (n > duracionMaxH) throw new DatosNoValidos(`Sesiones: el bloque de «${nombre}» dura más que la sesión máxima.`);
    return [{ ...fila, precioHora: importe.parse(precio), horasIncluidas: n, precioBloque: importe.parse(bloques[i]) }];
  });
}

/** Lo que se puede añadir a cada sesión. Sin precio: a consultar. */
function leerExtrasDe(d: FormData, tipos: TipoLeido[]) {
  const [ids, deSesion, nombres, precios] = columnas(d, ["extra_id", "extra_sesion", "extra_nombre", "extra_precio"]);
  const filas = ids.flatMap((id, i) => {
    const [nombre, precio] = [nombres[i] ?? "", precios[i] ?? ""];
    if (!nombre && !precio) return [];
    if (!esUuid(id)) throw new DatosNoValidos("Recarga la página y vuelve a intentarlo.");
    const tipo = tipos.find((s) => s.id === deSesion[i]);
    // Su fila está, pero vacía: se le ha puesto un servicio antes que el nombre.
    if (!tipo && deSesion[i] && d.getAll("sesion_id").includes(deSesion[i])) throw new DatosNoValidos("Sesiones: falta el nombre de una.");
    if (!tipo) throw new DatosNoValidos("Recarga la página y vuelve a intentarlo.");
    if (!nombre) throw new DatosNoValidos(`Sesiones: en «${tipo.nombre}», falta el nombre de un servicio.`);
    if (nombre.length > 60) throw new DatosNoValidos(`Sesiones: en «${tipo.nombre}», el nombre de un servicio es demasiado largo.`);
    return [{ id, tipoSesionId: tipo.id, nombre, precio: precio ? importe.parse(precio) : null, activo: true, orden: i + 1 }];
  });
  for (const s of tipos)
    if (filas.filter((e) => e.tipoSesionId === s.id).length > MAX_EXTRAS) throw new DatosNoValidos(`Sesiones: en «${s.nombre}», como mucho ${MAX_EXTRAS} servicios.`);
  return filas;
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
    // Una página abierta desde antes no trae el campo, y no lo borra.
    ...(d.has("enlace_texto") && { enlaceTexto: texto(d, "enlace_texto", "Nombre de la pestaña de beats", 40).replace(/\s+/g, " ") }),
    beatsCarpeta: await leerCarpetaDeBeats(ctx, d, a.beatsCarpeta),
    // Quien no ve la casilla (la página abierta desde antes de que existiera) no las apaga.
    ...(d.has("beats_descargas_enviado") && { beatsDescargas: d.has("beats_descargas") }),
  };
  const tipos = leerTiposDe(d, reglas.duracionMaxH);
  // Una página abierta desde antes no dice de qué sesión es cada extra: mejor avisar que guardar sin ellos.
  if (d.has("extras_enviados") && !d.has("extras_por_sesion")) throw new DatosNoValidos("Esta página ha cambiado. Recárgala y vuelve a intentarlo.");
  const nuevosExtras = d.has("extras_por_sesion") ? leerExtrasDe(d, tipos) : null;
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
    if (nuevosExtras) {
      const idsExtras = nuevosExtras.map((e) => e.id);
      // Los que no tienen sesión no salen en la página, así que no los ha quitado nadie.
      await tx.delete(extras).where(and(delEstudio(ctx, extras), isNotNull(extras.tipoSesionId), idsExtras.length ? notInArray(extras.id, idsExtras) : undefined));
      for (const { id, ...e } of nuevosExtras) {
        const [guardado] = await tx
          .insert(extras)
          .values({ id, estudioId: ctx.estudio, ...e })
          .onConflictDoUpdate({ target: extras.id, set: e, setWhere: delEstudio(ctx, extras) })
          .returning({ id: extras.id });
        if (!guardado) throw new DatosNoValidos("Recarga la página y vuelve a intentarlo.");
      }
    }
    if (foto) await tx.insert(portada).values({ estudioId: ctx.estudio, ...foto }).onConflictDoUpdate({ target: portada.estudioId, set: foto });
    else if (d.has("sin_foto")) await tx.delete(portada).where(delEstudio(ctx, portada));
  });
}

export const leerTipos = (ctx: Ctx) =>
  ctx.db.select().from(tiposSesion).where(and(delEstudio(ctx, tiposSesion), eq(tiposSesion.activo, true))).orderBy(asc(tiposSesion.orden));

export const leerExtras = (ctx: Ctx) =>
  ctx.db.select().from(extras).where(and(delEstudio(ctx, extras), eq(extras.activo, true))).orderBy(asc(extras.orden));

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
