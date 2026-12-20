import { leerBeat, type DatosDeBeat } from "@/dominio/beats";
import { audioEnDrive, beatsDeCarpeta, CarpetaNoAccesible, claveDrive, idDeCarpeta, olvidarCarpeta } from "@/integraciones/drive";
import type { Ajustes, Ctx } from "./contexto";
import { DatosNoValidos } from "./reservas";

/** Tiene pestaña de beats: ha puesto su carpeta y la web tiene con qué leerla. */
export const tieneBeats = (a: Pick<Ajustes, "beatsCarpeta">) => Boolean(a.beatsCarpeta && claveDrive());

export interface BeatVisible extends DatosDeBeat {
  id: string;
  /** El nombre del archivo en Drive, para que el productor vea de dónde sale lo leído. */
  archivo: string;
  /** Subido o cambiado en las últimas tres semanas. */
  nuevo: boolean;
  /** Cuándo, como «may 2026». Vacío si Drive no lo dice. */
  subido: string;
  /** Para ordenar: el más reciente, el más alto. */
  orden: number;
}

const DIAS_NUEVO = 21;
const mesYAno = new Intl.DateTimeFormat("es-ES", { month: "short", year: "numeric", timeZone: "Europe/Madrid" });

/** Sus beats, listos para enseñar, o nulo si ahora no se pueden leer. Nunca rompe la página. */
export async function beatsDelEstudio(ctx: Pick<Ctx, "urlBase" | "ahora">, a: Pick<Ajustes, "beatsCarpeta">): Promise<BeatVisible[] | null> {
  if (!tieneBeats(a)) return [];
  try {
    const beats = await beatsDeCarpeta(a.beatsCarpeta, ctx.urlBase);
    return beats.map((b, i) => {
      const cuando = Date.parse(b.subido);
      return {
        id: b.id,
        archivo: b.archivo,
        ...leerBeat(b.archivo),
        nuevo: ctx.ahora.getTime() - cuando <= DIAS_NUEVO * 86_400_000,
        subido: Number.isFinite(cuando) ? mesYAno.format(cuando).replace(".", "") : "",
        orden: beats.length - i,
      };
    });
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
  // Una página de Ajustes abierta desde antes de las descargas pudo cargarse sin carpeta, y la migración la puso después.
  if (!enlace) return d.has("beats_descargas_enviado") ? "" : antes;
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
