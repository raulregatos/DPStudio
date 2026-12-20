import { z } from "zod";
import { anotarFallo } from "./fallos";
import { esErrorPrevisto } from "./reservas";

const linea = (max: number, vacio: string) =>
  z.string().transform((s) => s.replace(/\s+/g, " ").trim()).pipe(z.string().min(1, vacio).max(max, "El texto es demasiado largo."));

export const emailValido = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("Escribe un email válido, como nombre@correo.com.").max(200, "El email es demasiado largo."));

/** Admite «@usuario» y la dirección del perfil. */
export const instagramValido = z
  .string()
  .transform((s) =>
    s.trim().toLowerCase().replace(/^(https?:\/\/)?(www\.)?instagram\.com\//, "").replace(/^@/, "").replace(/[/?].*$/, ""),
  )
  .pipe(z.string().regex(/^[a-z0-9._]{1,30}$/, "Escribe tu usuario de Instagram, como @tunombre."));

export const datosPersonales = z.object({
  nombre: linea(80, "Escribe tu nombre."),
  instagram: instagramValido,
  email: emailValido,
  descripcion: z.string().trim().max(1000, "Resúmelo en 1.000 caracteres."),
});

export const solicitudCompleta = datosPersonales.extend({
  tipoSesionId: z.uuid("Elige un tipo de sesión."),
  inicio: z.iso.datetime("Elige una hora.").transform((s) => new Date(s)),
  minutos: z.number().int(),
  codigo: z.string().trim().regex(/^\d{6}$/, "El código tiene 6 cifras."),
  extras: z.array(z.uuid("Recarga la página y vuelve a intentarlo.")).max(10).default([]),
});

const codigoDeEmail = z.string().trim().regex(/^\d{6}$/, "El código tiene 6 cifras.");

/** Quién descarga un beat. Sin aceptar las condiciones no se le manda el código. */
export const quienPideBeat = datosPersonales.omit({ descripcion: true }).extend({ acepta: z.literal(true, "Para descargar hay que aceptar las condiciones.") });
export const beatConCodigo = quienPideBeat.extend({ codigo: codigoDeEmail, beat: z.string().max(100) });

/** «12,50» a céntimos. */
export const importe = z
  .string()
  .trim()
  .regex(/^\d{1,5}([.,]\d{1,2})?$/, "Escribe un importe, como 30 o 30,50.")
  .transform((s) => Math.round(Number(s.replace(",", ".")) * 100));

export const primerError = (e: z.ZodError) => e.issues[0]?.message ?? "Revisa los datos.";

/** Mensaje para la persona. Los fallos inesperados se registran y no se enseñan. */
export function mensajeDeError(e: unknown): string {
  if (e instanceof z.ZodError) return primerError(e);
  if (esErrorPrevisto(e)) return e.message;
  console.error(e);
  anotarFallo(e);
  return "Algo ha fallado y no se ha guardado nada. Vuelve a intentarlo.";
}
