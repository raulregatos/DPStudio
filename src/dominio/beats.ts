/**
 * Lo que dice el nombre de un beat. Los productores los nombran como «Dancehall_107 Fm_Demo @mantotheplug.mp3»: de ahí
 * salen el tempo, la tonalidad, el tag y un título limpio, sin pedirles que cambien nada.
 */

/**
 * Los tags de los beats, de una lista cerrada. Cada beat tiene uno solo: el primero de esta lista cuyo patrón aparece en
 * el nombre (por eso «Experimental Afro» es Afro y «Ambient experimental Trap» es Trap: Experimental va el último). Si el
 * nombre no dice ninguno, el beat no lleva tag. Es también el orden de «Por tag». La lista sirve a cualquier productor: en
 * la web solo salen los tags que tienen beats. Para añadir uno, una línea aquí.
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
export const ORDEN_DE_TAGS: string[] = TAGS.map(([nombre]) => nombre);

export interface DatosDeBeat {
  titulo: string;
  bpm: number | null;
  tono: string | null;
  /** Uno de la lista, o nulo si el nombre no dice ninguno. */
  tag: string | null;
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

/** Las palabras del nombre, sin lo que solo ensucia: guiones bajos, @usuarios, «BPM», «Demo», los Hz y los paréntesis. */
function palabrasDe(texto: string) {
  return (
    texto
      .replaceAll("_", " ")
      .replace(/@\S+/g, " ")
      // «141,5BPM» es 142; «123BPM» y «123 BPM» son 123.
      .replace(/\b(\d{2,3})[.,](\d)\s*bpm\b/gi, (_, a, b) => String(Math.round(Number(`${a}.${b}`))))
      .replace(/\b(\d{2,3})\s*bpm\b/gi, "$1")
      .replace(/\b\d{3}\s*hz\b/gi, " ")
      .replace(/\b(demo|bpm)\b/gi, " ")
      .replace(/[()[\],]/g, " ")
      .split(/\s+/)
      // Los guiones y barras sueltos solo separaban.
      .filter((p) => p && !/^[-–—|·.:;]+$/.test(p))
  );
}
const esTempo = (p: string) => /^\d{2,3}$/.test(p) && Number(p) >= 60 && Number(p) <= 200;

/** Dónde están el tempo y la tonalidad entre las palabras: el tempo es el último número entre 60 y 200. */
function buscarTempoYTono(palabras: string[]) {
  let bpm = -1;
  palabras.forEach((p, i) => {
    if (esTempo(p)) bpm = i;
  });
  const esTono = (i: number) => i >= 0 && i < palabras.length && (TONO.test(palabras[i]) || DOS_TONOS.test(palabras[i]));
  // La tonalidad va justo detrás; delante solo si no es una letra suelta, que puede ser parte del título.
  const tono = bpm < 0 ? -1 : [bpm + 1, bpm + 2, bpm - 1].find((i) => esTono(i) && (i > bpm || palabras[i].length > 1)) ?? -1;
  return { bpm, tono };
}

/**
 * Dos maneras de nombrar: «Trap 140 Am @usuario», con todo suelto, y «TÍTULO (140 Am, Trap) @usuario», con los datos entre
 * paréntesis. En la segunda, el título es lo de fuera y el tempo y la tonalidad se buscan solo dentro.
 */
export function leerBeat(archivo: string): DatosDeBeat {
  const sinExtension = archivo.replace(/\.[a-z0-9]{2,4}$/i, "");
  const grupo = sinExtension.match(/[(\[]([^)\]]*)[)\]]/);
  const dentro = grupo ? palabrasDe(grupo[1]) : [];
  const conDatos = dentro.some(esTempo);
  const fuera = palabrasDe(conDatos ? sinExtension.replace(grupo![0], " ") : sinExtension);
  const palabras = conDatos ? dentro : fuera;
  const { bpm, tono } = buscarTempoYTono(palabras);
  const titulo = (conDatos ? fuera : fuera.filter((_, i) => i !== bpm && i !== tono)).join(" ");
  return {
    titulo: titulo || sinExtension.trim() || archivo,
    bpm: bpm >= 0 ? Number(palabras[bpm]) : null,
    tono: tono >= 0 ? tonoLimpio(palabras[tono]) : null,
    tag: TAGS.find(([, patron]) => patron.test(sinExtension))?.[0] ?? null,
  };
}
