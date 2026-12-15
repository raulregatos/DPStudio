/**
 * Lo que dice el nombre de un beat. Los productores los nombran como «Dancehall_107 Fm_Demo @mantotheplug.mp3»: de ahí
 * salen el tempo, la tonalidad, los estilos y un título limpio, sin pedirles que cambien nada.
 */

export interface DatosDeBeat {
  titulo: string;
  bpm: number | null;
  tono: string | null;
  estilos: string[];
}

const ESTILOS: [nombre: string, patron: RegExp][] = [
  ["Dancehall", /dancehall/i],
  ["Trap", /trap/i],
  ["Experimental", /experimental/i],
  ["Afro", /afro/i],
  // «Trap» no es rap, ni «Demo» es emo.
  ["Rap", /(?<!t)rap/i],
  ["Emo", /(?<![a-z])emo|sademo/i],
  ["Ambient", /ambient/i],
  ["Jerk", /jerk/i],
  ["Drill", /drill/i],
  ["Reggaeton", /regg?aet[oó]n/i],
  ["R&B", /r&b|rnb/i],
  ["Synthwave", /synthwave/i],
  ["Rock", /rock/i],
  ["Sample", /sample/i],
];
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
    estilos: ESTILOS.filter(([, patron]) => patron.test(sinExtension)).map(([nombre]) => nombre),
  };
}
