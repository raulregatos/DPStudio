import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { ajustes, tiposSesion } from "@/db/esquema";
import { problemasDeReglas, REGLAS_INICIALES, type Horario, type Reglas } from "@/dominio/tipos";
import type { Ctx } from "./contexto";
import { emailValido, importe, instagramValido } from "./formularios";
import { camposDesconocidos, PLANTILLAS, type Plantilla } from "./plantillas";
import { DatosNoValidos } from "./reservas";

export const DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"] as const;

/** Reglas numéricas que se editan, con sus límites y cómo se explican. */
export const NUMEROS = [
  { campo: "duracionMinH", etiqueta: "Duración mínima", unidad: "horas", min: 1, max: 12 },
  { campo: "duracionMaxH", etiqueta: "Duración máxima", unidad: "horas", min: 1, max: 24 },
  { campo: "margenMin", etiqueta: "Margen entre sesiones", unidad: "minutos", min: 0, max: 240 },
  { campo: "antelacionMinH", etiqueta: "Antelación mínima para pedir", unidad: "horas", min: 1, max: 336 },
  { campo: "antelacionMaxDias", etiqueta: "Antelación máxima para pedir", unidad: "días", min: 1, max: 180 },
  { campo: "plazoRespuestaH", etiqueta: "Plazo para responder a una solicitud", unidad: "horas", min: 1, max: 168 },
  { campo: "limiteRespuestaH", etiqueta: "Responder como tarde, antes de la sesión", unidad: "horas", min: 1, max: 168 },
  { campo: "plazoSenalH", etiqueta: "Plazo para pagar la señal", unidad: "horas", min: 1, max: 168 },
  { campo: "limiteSenalH", etiqueta: "Pagar como tarde, antes de la sesión", unidad: "horas", min: 1, max: 168 },
  { campo: "porcentajeSenal", etiqueta: "Señal sugerida", unidad: "% del precio", min: 1, max: 100 },
  { campo: "cancelacionGratisH", etiqueta: "Cancelar con devolución, hasta", unidad: "horas antes", min: 1, max: 336 },
  { campo: "recordatorioH", etiqueta: "Enviar el recordatorio", unidad: "horas antes", min: 2, max: 360 },
  { campo: "maxPendientes", etiqueta: "Solicitudes pendientes por cliente", unidad: "", min: 1, max: 10 },
  { campo: "conservacionMeses", etiqueta: "Conservar los datos de clientes", unidad: "meses", min: 1, max: 36 },
] as const satisfies readonly { campo: keyof Reglas; etiqueta: string; unidad: string; min: number; max: number }[];

const t = (d: FormData, c: string) => String(d.get(c) ?? "").trim();
const obligatorio = (etiqueta: string, max: number) =>
  z.string().min(1, `Falta rellenar: ${etiqueta}.`).max(max, `${etiqueta}: el texto es demasiado largo.`);

export async function guardarEstudio(ctx: Ctx, d: FormData) {
  await ctx.db.update(ajustes).set({
    estudio: obligatorio("nombre del estudio", 80).parse(t(d, "estudio")),
    productor: obligatorio("tu nombre", 80).parse(t(d, "productor")),
    emailProductor: emailValido.parse(t(d, "email")),
    instagram: instagramValido.parse(t(d, "instagram")),
    direccion: obligatorio("dirección", 200).parse(t(d, "direccion")),
    instruccionesSenal: obligatorio("cómo enviar la señal", 1000).parse(t(d, "instrucciones")),
    condiciones: obligatorio("condiciones", 2000).parse(t(d, "condiciones")),
  });
}

export async function guardarReglas(ctx: Ctx, d: FormData) {
  const reglas: Reglas = { ...REGLAS_INICIALES };
  for (const { campo, etiqueta, min, max } of NUMEROS) {
    const n = Number(t(d, campo));
    if (!Number.isInteger(n) || n < min || n > max || t(d, campo) === "")
      throw new DatosNoValidos(`${etiqueta}: escribe un número entero entre ${min} y ${max}.`);
    reglas[campo] = n;
  }
  const horario = {} as Horario;
  DIAS.forEach((dia, i) => {
    const clave = String(i + 1) as keyof Horario;
    if (!d.has(`abre${clave}`)) {
      horario[clave] = null;
      return;
    }
    const [desde, hasta] = [t(d, `desde${clave}`), t(d, `hasta${clave}`)];
    if (!/^([01]\d|2[0-3]):[03]0$/.test(desde) || !/^(([01]\d|2[0-3]):[03]0|24:00)$/.test(hasta))
      throw new DatosNoValidos(`${dia}: elige las horas de apertura y cierre.`);
    horario[clave] = { desde, hasta };
  });
  reglas.horario = horario;
  const [problema] = problemasDeReglas(reglas);
  if (problema) throw new DatosNoValidos(problema);
  await ctx.db.update(ajustes).set({ reglas });
}

export const leerTipos = (ctx: Ctx) => ctx.db.select().from(tiposSesion).orderBy(asc(tiposSesion.orden));

export async function guardarTipo(ctx: Ctx, id: string | null, d: FormData) {
  const precio = t(d, "precio");
  const valores = {
    nombre: obligatorio("nombre de la sesión", 60).parse(t(d, "nombre")),
    precioHora: precio ? importe.parse(precio) : null,
    activo: d.has("activo"),
  };
  if (id) await ctx.db.update(tiposSesion).set(valores).where(eq(tiposSesion.id, id));
  else await ctx.db.insert(tiposSesion).values({ ...valores, activo: true, orden: (await leerTipos(ctx)).length + 1 });
}

export async function guardarTexto(ctx: Ctx, plantilla: string, d: FormData) {
  if (!Object.hasOwn(PLANTILLAS, plantilla)) throw new DatosNoValidos("Ese mensaje no existe.");
  const original = PLANTILLAS[plantilla as Plantilla];
  const [a] = await ctx.db.select({ textos: ajustes.textos }).from(ajustes);
  const textos = { ...a.textos };
  // Los formularios envían los saltos de línea como \r\n.
  const cuerpo = t(d, "cuerpo").replaceAll("\r\n", "\n");
  const asunto = t(d, "asunto");
  if (d.has("original") || (asunto === original.asunto && cuerpo === original.cuerpo)) {
    delete textos[plantilla];
  } else {
    obligatorio("asunto", 200).parse(asunto);
    obligatorio("mensaje", 3000).parse(cuerpo);
    const malos = camposDesconocidos(asunto + cuerpo);
    if (malos.length) throw new DatosNoValidos(`No existe el campo {${malos[0]}}. Usa solo los del mensaje original.`);
    textos[plantilla] = { asunto, cuerpo };
  }
  await ctx.db.update(ajustes).set({ textos });
}
