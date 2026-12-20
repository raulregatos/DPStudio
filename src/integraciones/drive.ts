import { direccion } from "./google";

/**
 * Los beats de cada estudio: una carpeta de Google Drive compartida con «cualquiera con el enlace». Se lee con una clave
 * de API, sin pedir permisos a nadie. La clave va restringida en Google a la API de Drive y a las direcciones de esta web,
 * porque también la usa el navegador para escuchar.
 */

/** Un audio de la carpeta, tal cual lo da Drive. */
export interface Beat {
  id: string;
  archivo: string;
  /** Cuándo se subió o cambió por última vez. */
  subido: string;
}

/** La carpeta no existe o no es pública. */
export class CarpetaNoAccesible extends Error {}
/** Google no responde o no acepta la clave. */
export class DriveNoDisponible extends Error {}

const ID = /^[A-Za-z0-9_-]{10,100}$/;
const MINUTOS_GUARDADA = 10;

export const claveDrive = () => process.env.GOOGLE_API_KEY?.trim() || null;

const ARCHIVOS = () => direccion("https://www.googleapis.com/drive/v3/files");

/** El id de la carpeta, del enlace que se copia en Drive. Nulo si no es una carpeta de Drive. */
export function idDeCarpeta(enlace: string): string | null {
  const limpio = enlace.trim();
  if (ID.test(limpio)) return limpio;
  const url = URL.parse(/^[a-z]+:/i.test(limpio) ? limpio : `https://${limpio}`);
  if (!url || url.protocol !== "https:" || url.hostname !== "drive.google.com") return null;
  const id = url.pathname.match(/\/folders\/([^/]+)/)?.[1] ?? (url.pathname === "/open" ? url.searchParams.get("id") : null);
  return id && ID.test(id) ? id : null;
}

/** Dónde escucha el navegador cada beat, directamente en Google. */
export const audioEnDrive = (id: string, clave: string) => `${ARCHIVOS()}/${id}?alt=media&key=${encodeURIComponent(clave)}`;

/**
 * De dónde baja el archivo quien lo descarga: Google lo manda como adjunto, con su nombre, y no gasta el tráfico de la web.
 * Comprobado con beats de verdad el 20 de diciembre de 2026.
 */
export const descargaEnDrive = (id: string) => `${direccion("https://drive.google.com/uc")}?export=download&id=${encodeURIComponent(id)}`;

/**
 * Pide a Google. Va con la dirección de la web como origen: es lo que la restricción de la clave comprueba, y desde el
 * servidor no se pone sola.
 */
export function pedirADrive(url: string, origen: string, cabeceras: Record<string, string> = {}) {
  return fetch(url, { headers: { Referer: `${origen}/`, ...cabeceras }, signal: AbortSignal.timeout(15_000), cache: "no-store" });
}

async function leerCarpeta(carpeta: string, clave: string, origen: string): Promise<Beat[]> {
  const beats: { id: string; name: string; mimeType: string; modifiedTime?: string }[] = [];
  let pagina: string | undefined;
  do {
    const url = new URL(ARCHIVOS());
    url.search = new URLSearchParams({
      q: `'${carpeta}' in parents and trashed = false`,
      fields: "nextPageToken, files(id, name, mimeType, modifiedTime)",
      orderBy: "modifiedTime desc",
      pageSize: "1000",
      key: clave,
      ...(pagina && { pageToken: pagina }),
    }).toString();
    const r = await pedirADrive(url.toString(), origen).catch(() => null);
    if (!r) throw new DriveNoDisponible();
    // Una carpeta privada o inexistente da 404. Si no es pública, la lista sale vacía.
    if (r.status === 404) throw new CarpetaNoAccesible();
    if (!r.ok) throw new DriveNoDisponible();
    const d = (await r.json()) as { files?: typeof beats; nextPageToken?: string };
    beats.push(...(d.files ?? []));
    pagina = d.nextPageToken;
  } while (pagina && beats.length < 5000);
  return beats.filter((b) => b.mimeType.startsWith("audio/") && ID.test(b.id)).map((b) => ({ id: b.id, archivo: b.name, subido: b.modifiedTime ?? "" }));
}

/** Lo leído de cada carpeta, en memoria. Si Google falla, se sigue enseñando lo último que se leyó. */
const guardadas = new Map<string, { beats: Beat[]; hasta: number }>();

export async function beatsDeCarpeta(carpeta: string, origen: string, ahora = Date.now()): Promise<Beat[]> {
  const clave = claveDrive();
  if (!clave) throw new DriveNoDisponible();
  const guardada = guardadas.get(carpeta);
  if (guardada && guardada.hasta > ahora) return guardada.beats;
  try {
    const beats = await leerCarpeta(carpeta, clave, origen);
    guardadas.set(carpeta, { beats, hasta: ahora + MINUTOS_GUARDADA * 60_000 });
    if (guardadas.size > 500) guardadas.delete(guardadas.keys().next().value!);
    return beats;
  } catch (e) {
    if (guardada && e instanceof DriveNoDisponible) return guardada.beats;
    guardadas.delete(carpeta);
    throw e;
  }
}

/** Para las pruebas, y al cambiar la carpeta en Ajustes: que se lea de nuevo. */
export const olvidarCarpeta = (carpeta?: string) => (carpeta ? guardadas.delete(carpeta) : guardadas.clear());
