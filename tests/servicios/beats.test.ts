import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/db";
import { enlaceDeTag, leerBeat, tagDeEnlace } from "@/dominio/beats";
import { OPCIONES, REGLAS_INICIALES } from "@/dominio/tipos";
import { beatsDeCarpeta, CarpetaNoAccesible, DriveNoDisponible, idDeCarpeta, olvidarCarpeta } from "@/integraciones/drive";
import { guardarAjustes } from "@/servicios/ajustes";
import { beatsDelEstudio, tieneBeats } from "@/servicios/beats";
import { contextoDe, leerAjustes, type Ctx } from "@/servicios/contexto";
import { CARPETA_BEATS, CLAVE_DRIVE, GoogleFalso } from "../google-falso";
import { baseNueva, PRIMERO } from "./base";

let google: GoogleFalso;
let db: Db;
let ctx: Ctx;
const ORIGEN = "http://localhost:3000";

beforeEach(async () => {
  google = new GoogleFalso();
  vi.stubEnv("GOOGLE_FALSO_URL", await google.abrir());
  vi.stubEnv("GOOGLE_API_KEY", CLAVE_DRIVE);
  vi.spyOn(console, "error").mockImplementation(() => {});
  olvidarCarpeta();
  db = await baseNueva();
  ctx = await contextoDe(db, PRIMERO);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  google.servidor.closeAllConnections();
  google.servidor.close();
});

const listados = () => google.peticiones.filter((p) => p === "GET /drive/v3/files").length;

describe("el enlace de la carpeta", () => {
  it("vale como lo copia Drive, en cualquiera de sus formas", () => {
    const id = "1AbCdEfGhIjKlMnOpQrStUvWxYz0123";
    for (const enlace of [
      `https://drive.google.com/drive/folders/${id}?usp=sharing`,
      `https://drive.google.com/drive/u/1/folders/${id}`,
      `drive.google.com/drive/folders/${id}`,
      `https://drive.google.com/open?id=${id}`,
      `  ${id}  `,
    ])
      expect(idDeCarpeta(enlace), enlace).toBe(id);
  });

  it("no vale si no es una carpeta de Drive", () => {
    for (const enlace of [
      "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz0123/view",
      "http://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz0123",
      "https://drive.google.com.ejemplo.test/drive/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz0123",
      "https://docs.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz0123",
      "https://drive.google.com/drive/folders/corto",
      "https://drive.google.com/drive/folders/con'comillas1234",
      "javascript:alert(1)",
      "beats de manto",
    ])
      expect(idDeCarpeta(enlace), enlace).toBeNull();
  });

  it("del nombre del archivo salen el tempo, el tono, el tag y un título limpio", () => {
    expect(leerBeat("Dancehall_107 Fm_Demo @mantotheplug.mp3")).toEqual({ titulo: "Dancehall", bpm: 107, tono: "Fm", tag: "Dancehall" });
    expect(leerBeat("Experimental Afro @d.sixteennn @mantotheplug 105 F#m.mp3")).toEqual({
      titulo: "Experimental Afro",
      bpm: 105,
      tono: "F#m",
      tag: "Afro",
    });
    expect(leerBeat("Trap Melodic 140 C#major_Demo @mantotheplug.mp3")).toMatchObject({ titulo: "Trap Melodic", bpm: 140, tono: "C#", tag: "Trap" });
    expect(leerBeat("una extraña sensación Dm/Am 95_Demo @mantotheplug.mp3")).toMatchObject({ titulo: "una extraña sensación", bpm: 95, tono: "Dm/Am" });
    expect(leerBeat("rioleyva 133 G#m 432Hz_Demo @mantotheplug.mp3")).toMatchObject({ titulo: "rioleyva", bpm: 133, tono: "G#m" });
    // «Demo» no es emo, «Trap» no es rap, y una nota suelta en el título no es el tono.
    expect(leerBeat("USTRAP 128 Am_Demo @mantotheplug.mp3").tag).toBe("Trap");
    expect(leerBeat("emo2000s 98 Gmaj @mantotheplug.mp3")).toMatchObject({ bpm: 98, tono: "G", tag: "Emo" });
    expect(leerBeat("A day in B 140.mp3")).toMatchObject({ titulo: "A day in B", bpm: 140, tono: null });
    expect(leerBeat("Noche - 140bpm - Am.mp3")).toMatchObject({ titulo: "Noche", bpm: 140, tono: "Am" });
    // Sin tempo ni tono, el nombre tal cual.
    expect(leerBeat("Noche oscura.wav")).toEqual({ titulo: "Noche oscura", bpm: null, tono: null, tag: null });
    expect(leerBeat("@mantotheplug.mp3").titulo).toBe("@mantotheplug");
  });

  it("cada beat tiene un solo tag: el más concreto de los que nombra, o ninguno", () => {
    const tag = (n: string) => leerBeat(n).tag;
    // Experimental es un adjetivo: gana el género que lo acompaña.
    expect(tag("Experimental Dancehall 115 Am_Demo @mantotheplug.mp3")).toBe("Dancehall");
    expect(tag("DANCEHALL_EXPERIMENTAL_94_A_Demo @mantotheplug.mp3")).toBe("Dancehall");
    expect(tag("Ambient experimental Trap 150 C#m_Demo @mantotheplug.mp3")).toBe("Trap");
    expect(tag("synthwave trap type shit 150 Cm @1mantooo.mp3")).toBe("Trap");
    expect(tag("Trapshi xan 147 A# @1mantooo.mp3")).toBe("Trap");
    expect(tag("Alternative Rap Hitm3uP 85 F#m_Demo @mantotheplug.mp3")).toBe("Rap");
    expect(tag("SadEmoJerk shippin en tus lagrimas 124 Bm @1mantooo.mp3")).toBe("Emo");
    expect(tag("fakemink jerk 100 Bb_Demo @mantotheplug.mp3")).toBe("Jerk");
    expect(tag("GOTTI Sample 165 Gm @mantotheplug.mp3")).toBe("Sample");
    expect(tag("Experimental trAUma 148 Dbmaj @mantotheplug.mp3")).toBe("Experimental");
    // Sin ninguna palabra de la lista, sin tag; y «Demo» no es emo.
    expect(tag("Retroseina 110 F#m_Demo @mantotheplug.mp3")).toBeNull();
    expect(tag("Instagram 118 B_Demo @mantotheplug.mp3")).toBeNull();
    expect(tag("RockIN_96 G#m @mantotheplug.mp3")).toBe("Rock");
    // Los de otros productores.
    expect(tag("Reggaeton Sad 95 Dm.mp3")).toBe("Reggaeton");
    expect(tag("perreo_sucio_100.wav")).toBe("Reggaeton");
    expect(tag("UK Drill 140 Gm - prod by X.mp3")).toBe("Drill");
    expect(tag("Boom Bap 90bpm Cm.mp3")).toBe("Boom bap");
    expect(tag("RnB Late Night 72 Ebm.mp3")).toBe("R&B");
    expect(tag("Lofi study 80.mp3")).toBe("Lo-fi");
  });

  it("lee también los nombres con los datos entre paréntesis, como los de otros productores", () => {
    expect(leerBeat("YORUSONN (148 Fm 445Hz) @lamusicademayo.mp3")).toEqual({ titulo: "YORUSONN", bpm: 148, tono: "Fm", tag: null });
    expect(leerBeat("WAOW (123BPM Ebm) @lamusicademayo.mp3")).toMatchObject({ titulo: "WAOW", bpm: 123, tono: "Ebm" });
    expect(leerBeat("TELL ME (Fm 137BPM) @lamusicademayo.mp3")).toMatchObject({ titulo: "TELL ME", bpm: 137, tono: "Fm" });
    expect(leerBeat("SUMMER IN MOTION (97 BPM, Em) @lamusicademayo.mp3")).toMatchObject({ titulo: "SUMMER IN MOTION", bpm: 97, tono: "Em" });
    expect(leerBeat("inthemooding (Bbm 94 BPM) @lamusicademayo.mp3")).toMatchObject({ titulo: "inthemooding", bpm: 94, tono: "Bbm" });
    expect(leerBeat("THISISYOU (127 G#m, R&B) @lamusicademayo.mp3")).toEqual({ titulo: "THISISYOU", bpm: 127, tono: "G#m", tag: "R&B" });
    expect(leerBeat("IGOTIT! (Ebm 132, Jerk) @lamusicademayo.mp3")).toMatchObject({ titulo: "IGOTIT!", bpm: 132, tono: "Ebm", tag: "Jerk" });
    expect(leerBeat("DOCTORMAKING (141,5BPM Fm) @lamusicademayo.mp3")).toMatchObject({ titulo: "DOCTORMAKING", bpm: 142, tono: "Fm" });
    expect(leerBeat("SILLYSHII DEMO LOOP(80BPM Ebm) @lamusicademayo.mp3")).toMatchObject({ titulo: "SILLYSHII LOOP", bpm: 80, tono: "Ebm" });
    expect(leerBeat("KMRG DANCEHALL (97 Am) @lamusicademayo @mantotheplug.mp3")).toEqual({ titulo: "KMRG DANCEHALL", bpm: 97, tono: "Am", tag: "Dancehall" });
    expect(leerBeat("BANDYBRANDY LOOP BEAT(114 Fm).wav")).toMatchObject({ titulo: "BANDYBRANDY LOOP BEAT", bpm: 114, tono: "Fm" });
    // Un paréntesis sin tempo es parte del título.
    expect(leerBeat("Noche (remix) 140 Am.mp3")).toMatchObject({ titulo: "Noche remix", bpm: 140, tono: "Am" });
  });

  it("el tag de la dirección es uno de la lista, sin mirar mayúsculas", () => {
    expect(tagDeEnlace("trap")).toBe("Trap");
    expect(tagDeEnlace(" Dancehall ")).toBe("Dancehall");
    expect(tagDeEnlace("otros")).toBeNull();
    expect(tagDeEnlace("bachata")).toBeNull();
    expect(tagDeEnlace(undefined)).toBeNull();
    expect(enlaceDeTag("Dancehall")).toBe("dancehall");
  });
});

describe("leer la carpeta", () => {
  it("solo los audios, en el orden de Drive, y no vuelve a preguntar en 10 minutos", async () => {
    const beats = await beatsDeCarpeta(CARPETA_BEATS, ORIGEN, 0);
    expect(beats).toEqual([
      { id: "beatNocheDePrueba1", archivo: "Noche Trap - 140 BPM - Am.mp3", subido: "2026-12-10T18:00:00.000Z" },
      { id: "beatMananaDePrueba", archivo: "Mañana Dancehall 90 BPM.wav", subido: "2026-06-02T10:00:00.000Z" },
      { id: "beatTardeDePrueba1", archivo: "Tarde.mp3", subido: "" },
    ]);
    await beatsDeCarpeta(CARPETA_BEATS, ORIGEN, 9 * 60_000);
    expect(listados()).toBe(1);
    await beatsDeCarpeta(CARPETA_BEATS, ORIGEN, 11 * 60_000);
    expect(listados()).toBe(2);
  });

  it("si Google falla, sigue enseñando lo último que leyó", async () => {
    await beatsDeCarpeta(CARPETA_BEATS, ORIGEN, 0);
    vi.stubEnv("GOOGLE_API_KEY", "clave-equivocada");
    expect(await beatsDeCarpeta(CARPETA_BEATS, ORIGEN, 11 * 60_000)).toHaveLength(3);
    olvidarCarpeta();
    await expect(beatsDeCarpeta(CARPETA_BEATS, ORIGEN)).rejects.toThrow(DriveNoDisponible);
  });

  it("una carpeta privada o que no existe se dice, y no se guarda", async () => {
    await expect(beatsDeCarpeta("carpetaPrivadaDePrueba", ORIGEN)).rejects.toThrow(CarpetaNoAccesible);
    await expect(beatsDeCarpeta("carpetaPrivadaDePrueba", ORIGEN)).rejects.toThrow(CarpetaNoAccesible);
    expect(listados()).toBe(2);
  });

  it("cada beat sale con sus datos, y es nuevo durante tres semanas", async () => {
    const beats = await beatsDelEstudio({ urlBase: ORIGEN, ahora: new Date("2026-12-20T12:00:00Z") }, { beatsCarpeta: CARPETA_BEATS });
    expect(beats).toEqual([
      { id: "beatNocheDePrueba1", archivo: "Noche Trap - 140 BPM - Am.mp3", titulo: "Noche Trap", bpm: 140, tono: "Am", tag: "Trap", nuevo: true, subido: "dic 2026", orden: 3 },
      { id: "beatMananaDePrueba", archivo: "Mañana Dancehall 90 BPM.wav", titulo: "Mañana Dancehall", bpm: 90, tono: null, tag: "Dancehall", nuevo: false, subido: "jun 2026", orden: 2 },
      { id: "beatTardeDePrueba1", archivo: "Tarde.mp3", titulo: "Tarde", bpm: null, tono: null, tag: null, nuevo: false, subido: "", orden: 1 },
    ]);
  });

  it("sin clave no hay pestaña, y la página nunca se rompe", async () => {
    expect(tieneBeats({ beatsCarpeta: CARPETA_BEATS })).toBe(true);
    expect(tieneBeats({ beatsCarpeta: "" })).toBe(false);
    expect(await beatsDelEstudio({ urlBase: ORIGEN, ahora: new Date() }, { beatsCarpeta: "carpetaPrivadaDePrueba" })).toBeNull();
    vi.stubEnv("GOOGLE_API_KEY", "");
    expect(tieneBeats({ beatsCarpeta: CARPETA_BEATS })).toBe(false);
  });
});

describe("en Ajustes", () => {
  async function formulario(carpeta: string | null) {
    const d = new FormData();
    for (const campo of Object.keys(OPCIONES)) d.set(campo, String(REGLAS_INICIALES[campo as keyof typeof OPCIONES]));
    for (let i = 1; i <= 6; i++) d.set(`abre${i}`, "on");
    const campos = { desde: "11:00", hasta: "21:00", estudio: "Estudio", productor: "Manto", instagram: "", direccion: "Calle Mayor, 3", instrucciones: "", nota: "", condiciones: "" };
    for (const [k, v] of Object.entries(campos)) d.set(k, v);
    if (carpeta !== null) {
      d.set("beats_carpeta", carpeta);
      d.set("beats_descargas_enviado", "1");
    }
    return d;
  }
  const carpeta = async () => (await leerAjustes(ctx)).beatsCarpeta;

  it("guarda la carpeta pública, y quitarla deja de enseñarla", async () => {
    await guardarAjustes(ctx, await formulario(`https://drive.google.com/drive/folders/${CARPETA_BEATS}?usp=sharing`));
    expect(await carpeta()).toBe(CARPETA_BEATS);
    // Sin el campo, porque la web no tiene clave, se conserva.
    await guardarAjustes(ctx, await formulario(null));
    expect(await carpeta()).toBe(CARPETA_BEATS);
    await guardarAjustes(ctx, await formulario(""));
    expect(await carpeta()).toBe("");
  });

  it("las descargas se encienden y se apagan con su casilla, y una página abierta desde antes no las toca", async () => {
    const descargas = async () => (await leerAjustes(ctx)).beatsDescargas;
    expect(await descargas()).toBe(false);
    const d = await formulario(CARPETA_BEATS);
    d.set("beats_descargas", "on");
    await guardarAjustes(ctx, d);
    expect(await descargas()).toBe(true);
    // Se abrió antes de que existieran, cuando aún no tenía carpeta: ni las apaga ni se la quita.
    const vieja = await formulario("");
    vieja.delete("beats_descargas_enviado");
    await guardarAjustes(ctx, vieja);
    expect([await descargas(), await carpeta()]).toEqual([true, CARPETA_BEATS]);
    await guardarAjustes(ctx, await formulario(CARPETA_BEATS));
    expect(await descargas()).toBe(false);
  });

  it("el nombre de la pestaña se cambia, se vacía, y una página sin el campo lo conserva", async () => {
    const nombre = async () => (await leerAjustes(ctx)).enlaceTexto;
    const con = async (texto: string | null) => {
      const d = await formulario(CARPETA_BEATS);
      if (texto !== null) d.set("enlace_texto", texto);
      await guardarAjustes(ctx, d);
    };
    await con("  Beats   Manto ");
    expect(await nombre()).toBe("Beats Manto");
    await con(null);
    expect(await nombre()).toBe("Beats Manto");
    await expect(con("x".repeat(41))).rejects.toThrow("demasiado largo");
    await con("");
    expect(await nombre()).toBe("");
  });

  it("explica qué pasa si el enlace no es de una carpeta o no es pública", async () => {
    await expect(guardarAjustes(ctx, await formulario("https://www.beatstars.com/manto"))).rejects.toThrow("Compartir > Copiar enlace");
    await expect(guardarAjustes(ctx, await formulario("https://drive.google.com/drive/folders/carpetaPrivadaDePrueba"))).rejects.toThrow(
      "Cualquier persona con el enlace",
    );
    expect(await carpeta()).toBe("");
  });

  it("si Google no responde, la guarda igual: no bloquea el resto de ajustes", async () => {
    vi.stubEnv("GOOGLE_API_KEY", "clave-equivocada");
    await guardarAjustes(ctx, await formulario(CARPETA_BEATS));
    expect(await carpeta()).toBe(CARPETA_BEATS);
  });
});
