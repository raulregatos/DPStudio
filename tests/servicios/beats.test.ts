import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/db";
import { OPCIONES, REGLAS_INICIALES } from "@/dominio/tipos";
import { beatsDeCarpeta, CarpetaNoAccesible, DriveNoDisponible, idDeCarpeta, nombreDeBeat, olvidarCarpeta } from "@/integraciones/drive";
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

  it("el nombre del beat es el del archivo, sin la extensión", () => {
    expect(nombreDeBeat("Noche - 140 BPM - Am.mp3")).toBe("Noche - 140 BPM - Am");
    expect(nombreDeBeat("Dancehall_107 Fm_Demo @mantotheplug.wav")).toBe("Dancehall 107 Fm Demo @mantotheplug");
    expect(nombreDeBeat("Sin extensión")).toBe("Sin extensión");
  });
});

describe("leer la carpeta", () => {
  it("solo los audios, en el orden de Drive, y no vuelve a preguntar en 10 minutos", async () => {
    const beats = await beatsDeCarpeta(CARPETA_BEATS, ORIGEN, 0);
    expect(beats).toEqual([
      { id: "beatNocheDePrueba1", nombre: "Noche - 140 BPM - Am" },
      { id: "beatMananaDePrueba", nombre: "Mañana 90 BPM" },
      { id: "beatTardeDePrueba1", nombre: "Tarde" },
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

  it("sin clave no hay pestaña, y la página nunca se rompe", async () => {
    expect(tieneBeats({ beatsCarpeta: CARPETA_BEATS })).toBe(true);
    expect(tieneBeats({ beatsCarpeta: "" })).toBe(false);
    expect(await beatsDelEstudio({ urlBase: ORIGEN }, { beatsCarpeta: "carpetaPrivadaDePrueba" })).toBeNull();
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
    if (carpeta !== null) d.set("beats_carpeta", carpeta);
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
