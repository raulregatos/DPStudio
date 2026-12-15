import { audioEnDrive, beatsDeCarpeta, CarpetaNoAccesible, claveDrive, idDeCarpeta, olvidarCarpeta, type Beat } from "@/integraciones/drive";
import type { Ajustes, Ctx } from "./contexto";
import { DatosNoValidos } from "./reservas";

/** Tiene pestaña de beats: ha puesto su carpeta y la web tiene con qué leerla. */
export const tieneBeats = (a: Pick<Ajustes, "beatsCarpeta">) => Boolean(a.beatsCarpeta && claveDrive());

/** Sus beats, o nulo si ahora no se pueden leer. Nunca rompe la página. */
export async function beatsDelEstudio(ctx: Pick<Ctx, "urlBase">, a: Pick<Ajustes, "beatsCarpeta">): Promise<Beat[] | null> {
  if (!tieneBeats(a)) return [];
  try {
    return await beatsDeCarpeta(a.beatsCarpeta, ctx.urlBase);
  } catch (e) {
    console.error("No se han podido leer los beats", e instanceof Error ? e.name : e);
    return null;
  }
}

/** Dónde escucha el navegador: directo de Google, con «{id}» en lugar del beat. */
export const plantillaDirecta = () => audioEnDrive("{id}", claveDrive() ?? "");

/** El enlace de la carpeta, como se ve en Ajustes. */
export const enlaceDeCarpeta = (carpeta: string) => (carpeta ? `https://drive.google.com/drive/folders/${carpeta}` : "");

/** De Ajustes. Solo se comprueba con Google si ha cambiado; si Google no responde, se guarda igual. */
export async function leerCarpetaDeBeats(ctx: Pick<Ctx, "urlBase">, d: FormData, antes: string): Promise<string> {
  if (!d.has("beats_carpeta")) return antes;
  const enlace = String(d.get("beats_carpeta") ?? "").trim();
  if (!enlace) return "";
  const carpeta = idDeCarpeta(enlace);
  if (!carpeta) throw new DatosNoValidos("Carpeta de beats: en Drive, pulsa Compartir > Copiar enlace en la carpeta, y pégalo aquí.");
  if (carpeta === antes) return carpeta;
  olvidarCarpeta(carpeta);
  try {
    await beatsDeCarpeta(carpeta, ctx.urlBase);
  } catch (e) {
    if (e instanceof CarpetaNoAccesible)
      throw new DatosNoValidos("Carpeta de beats: Google no deja verla. En Drive, compártela con «Cualquier persona con el enlace».");
  }
  return carpeta;
}
