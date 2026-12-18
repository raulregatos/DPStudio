/**
 * Lo que dice el nombre de un beat. Los productores los nombran como «Dancehall_107 Fm_Demo @mantotheplug.mp3»: de ahí
 * salen el tempo, la tonalidad, el tag y un título limpio, sin pedirles que cambien nada.
 */

/** Lo que no encaja en ningún tag. */
export const OTROS = "Otros";

/**
 * Los tags de los beats, de una lista cerrada. Cada beat tiene uno solo: el primero de esta lista cuyo patrón aparece en
 * el nombre (por eso «Experimental Afro» es Afro y «Ambient experimental Trap» es Trap: Experimental va el último).
 * Es también el orden de «Por tag». La lista es de cualquier productor: en la web solo salen los tags que tienen beats. Para añadir uno, una línea aquí.
 */
const TAGS: [nombre: string, patron: RegExp][] = [
  ["Trap", /trap/i],
  ["Drill", /drill/i],
  ["Dancehall", /dancehall/i],
  ["Reggaeton", /(?<![a-z])(regg?aet[oó]n|perreo|dembow)/i],
  ["Afro", /afro/i],
  ["R&B", /r&b|(?<![a-z])rnb/i],
  ["Boom bap", /boom[\s_-]?bap/i],
  // «Trap» no es rap, ni «Demo» es emo.
  ["Rap", /(?<!t)rap/i],
  ["Emo", /(?<![a-z])emo|sademo/i],
  ["Jerk", /jerk/i],
  ["Lo-fi", /lo[\s_-]?fi/i],
  ["Ambient", /ambient/i],
  ["Synthwave", /synthwave/i],
  ["Rock", /rock/i],
  ["Sample", /sample/i],
  ["Experimental", /experimental/i],
];
export const ORDEN_DE_TAGS: string[] = [...TAGS.map(([nombre]) => nombre), OTROS];

export interface DatosDeBeat {
  titulo: string;
  bpm: number | null;
  tono: string | null;
  /** Uno de la lista, o «Otros». */
  tag: string;
}

/** El tag que nombra la dirección («trap», «otros»), o nulo si no es ninguno. */
export const tagDeEnlace = (texto: string | undefined) => ORDEN_DE_TAGS.find((t) => t.toLowerCase() === texto?.trim().toLowerCase()) ?? null;
export const enlaceDeTag = (tag: string) => tag.toLowerCase();
const TONO = /^([A-Ga-g])(#|b)?(m|min|maj|major|mayor|menor)?$/;
const DOS_TONOS = /^[A-G][#b]?m?\/[A-G][#b]?m?$/;

/** «C#major» se escribe «C#», y «Amin», «Am». */
function tonoLimpio(t: string) {
  if (DOS_TONOS.test(t)) return t;
  const [, letra, alteracion = "", modo = ""] = t.match(TONO)!;
  return letra.toUpperCase() + alteracion + (/^(m|min|menor)$/i.test(modo) ? "m" : "");
}

export function leerBeat(archivo: string): DatosDeBeat {
  const sinExtension = archivo.replace(/\.[a-z0-9]{2,4}$/i, "");
  const palabras = sinExtension
    .replaceAll("_", " ")
    .replace(/@\S+/g, " ")
    .replace(/\b(\d{2,3})\s*bpm\b/gi, "$1")
    .replace(/\b(demo|432hz|bpm)\b/gi, " ")
    .split(/\s+/)
    // Los guiones y barras sueltos solo separaban.
    .filter((p) => p && !/^[-–—|·.,:;]+$/.test(p));
  // El tempo es el último número entre 60 y 200. La tonalidad va justo detrás; delante solo si no es una letra suelta,
  // que puede ser parte del título.
  let bpm = -1;
  palabras.forEach((p, i) => {
    if (/^\d{2,3}$/.test(p) && Number(p) >= 60 && Number(p) <= 200) bpm = i;
  });
  const esTono = (i: number) => i >= 0 && i < palabras.length && (TONO.test(palabras[i]) || DOS_TONOS.test(palabras[i]));
  const tono = bpm < 0 ? -1 : [bpm + 1, bpm + 2, bpm - 1].find((i) => esTono(i) && (i > bpm || palabras[i].length > 1)) ?? -1;
  const titulo = palabras.filter((_, i) => i !== bpm && i !== tono).join(" ");
  return {
    titulo: titulo || sinExtension.trim() || archivo,
    bpm: bpm >= 0 ? Number(palabras[bpm]) : null,
    tono: tono >= 0 ? tonoLimpio(palabras[tono]) : null,
    tag: TAGS.find(([, patron]) => patron.test(sinExtension))?.[0] ?? OTROS,
  };
}
