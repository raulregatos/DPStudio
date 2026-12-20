import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { readdirSync, readFileSync } from "node:fs";
import { and, eq } from "drizzle-orm";
import { DateTime } from "luxon";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ajustes, clientes, codigosAcceso, correos, descargas, reservas, sesionesCliente } from "@/db/esquema";
import { REGLAS_INICIALES } from "@/dominio/tipos";
import { olvidarCarpeta } from "@/integraciones/drive";
import { pedirCodigo } from "@/servicios/acceso";
import { TOPE_DESCARGAS } from "@/servicios/avisos";
import { cerrarEstudio, datosDelEstudio } from "@/servicios/cierre";
import { baseDe, contextoDe, type Ctx } from "@/servicios/contexto";
import { descargar, guardaDescargas, identificar, leerDescargas, olvidar, pedirCodigoDeDescarga, quienDescarga, resumirDescargas, SinIdentificar } from "@/servicios/descargas";
import { ejecutarTodas } from "@/servicios/tareas";
import { CARPETA_BEATS, CLAVE_DRIVE, GoogleFalso } from "../google-falso";
import { baseNueva, otroEstudio, PRIMERO } from "./base";

const madrid = (iso: string) => DateTime.fromISO(iso, { zone: "Europe/Madrid" }).toJSDate();
const HOY = madrid("2027-01-11T10:00");
const NOCHE = "beatNocheDePrueba1";
const TARDE = "beatTardeDePrueba1";

let google: GoogleFalso;
let uno: Ctx;
let otro: Ctx;
beforeEach(async () => {
  google = new GoogleFalso();
  vi.stubEnv("GOOGLE_FALSO_URL", await google.abrir());
  vi.stubEnv("GOOGLE_API_KEY", CLAVE_DRIVE);
  vi.spyOn(console, "error").mockImplementation(() => {});
  olvidarCarpeta();
  const db = await baseNueva();
  const id = await otroEstudio(db);
  await db.update(ajustes).set({ beatsCarpeta: CARPETA_BEATS, beatsDescargas: true });
  uno = { ...(await contextoDe(db, PRIMERO)), ahora: HOY };
  otro = { ...(await contextoDe(db, id)), ahora: HOY };
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  google.servidor.closeAllConnections();
  google.servidor.close();
});

const a = (ctx: Ctx, iso: string): Ctx => ({ ...ctx, ahora: madrid(iso) });
async function codigoPara(ctx: Ctx, email: string) {
  await pedirCodigoDeDescarga(ctx, email);
  const todos = await ctx.db.select().from(correos).where(and(eq(correos.para, email), eq(correos.estudioId, ctx.estudio)));
  return todos.filter((m) => m.clave.startsWith("codigo:")).at(-1)!.asunto.slice(0, 6);
}
const datos = (email: string, codigo: string, beat = NOCHE) => ({ nombre: "Ana", instagram: "ana", email, codigo, beat });
const entrar = async (ctx: Ctx, email = "ana@x.test") => identificar(ctx, datos(email, await codigoPara(ctx, email)));
const todas = (ctx: Ctx) => ctx.db.select().from(descargas);
const resumenes = async (ctx: Ctx) => (await ctx.db.select().from(correos)).filter((c) => c.clave.startsWith("descargas:"));

describe("descargar un beat", () => {
  it("deja dicho quién, qué, cuándo y qué aceptó, y solo entonces da el enlace de Google", async () => {
    const clave = await entrar(uno);
    expect(await quienDescarga(uno, clave)).toMatchObject({ instagram: "ana" });
    expect(await todas(uno)).toEqual([]); // Identificarse no es descargar.

    const url = new URL(await descargar(uno, clave, NOCHE));
    expect([url.pathname, url.searchParams.get("export"), url.searchParams.get("id")]).toEqual(["/uc", "download", NOCHE]);
    const [cliente] = await uno.db.select().from(clientes);
    expect(cliente).toMatchObject({ estudioId: uno.estudio, email: "ana@x.test", nombre: "Ana", instagram: "ana" });
    expect(await todas(uno)).toMatchObject([
      { estudioId: uno.estudio, clienteId: cliente.id, beatId: NOCHE, archivo: "Noche Trap - 140 BPM - Am.mp3", en: HOY, condiciones: expect.stringContaining("Para publicarlo, háblalo antes con") },
    ]);
    // La clave del navegador no se guarda tal cual.
    expect(JSON.stringify(await uno.db.select().from(sesionesCliente))).not.toContain(clave);
  });

  it("el enlace baja el archivo, en vez de abrirlo", async () => {
    const r = await fetch(await descargar(uno, await entrar(uno), NOCHE));
    expect(r.status).toBe(200);
    expect(r.headers.get("content-disposition")).toMatch(/^attachment/);
  });

  it("dos toques seguidos al mismo beat cuentan como uno; más tarde, u otro beat, no", async () => {
    const clave = await entrar(uno);
    await descargar(uno, clave, NOCHE);
    await descargar(uno, clave, NOCHE);
    await descargar(uno, clave, TARDE);
    await descargar(a(uno, "2027-01-11T11:00"), clave, NOCHE);
    expect((await todas(uno)).map((d) => d.beatId).sort()).toEqual([NOCHE, NOCHE, TARDE]);
  });

  it("sin identificarse no hay enlace ni rastro", async () => {
    for (const clave of [undefined, "", "inventada"]) await expect(descargar(uno, clave, NOCHE)).rejects.toThrow(SinIdentificar);
    expect(await todas(uno)).toEqual([]);
  });

  it("se recuerda 30 días, o hasta que dice que no es", async () => {
    const clave = await entrar(uno);
    expect(await quienDescarga(a(uno, "2027-02-10T09:00"), clave)).not.toBeNull();
    expect(await quienDescarga(a(uno, "2027-02-10T11:00"), clave)).toBeNull();
    await expect(descargar(a(uno, "2027-02-10T11:00"), clave, NOCHE)).rejects.toThrow(SinIdentificar);
    await olvidar(uno, clave);
    expect(await quienDescarga(uno, clave)).toBeNull();
  });

  it("solo los beats de su carpeta", async () => {
    const clave = await entrar(uno);
    for (const id of ["notasDeLaCarpeta01", "otroArchivoCualquiera1", ""]) await expect(descargar(uno, clave, id), id).rejects.toThrow("ya no está");
    expect(await todas(uno)).toEqual([]);
  });

  it("apagadas, suspendido o sin carpeta no se descarga, ni se gastan emails en códigos", async () => {
    const clave = await entrar(uno);
    await uno.db.delete(correos);
    for (const cambio of [{ beatsDescargas: false }, { suspendidoEn: HOY }, { beatsCarpeta: "" }]) {
      await uno.db.update(ajustes).set({ beatsDescargas: true, suspendidoEn: null, beatsCarpeta: CARPETA_BEATS, ...cambio }).where(eq(ajustes.id, uno.estudio));
      await expect(descargar(uno, clave, NOCHE)).rejects.toThrow("no se pueden descargar");
      await expect(pedirCodigoDeDescarga(uno, "bea@x.test")).rejects.toThrow("no se pueden descargar");
    }
    expect(await uno.db.select().from(correos)).toEqual([]);
    expect(await todas(uno)).toEqual([]);
  });

  it("si Google no responde lo dice, y no apunta nada ni gasta el código", async () => {
    const codigo = await codigoPara(uno, "ana@x.test");
    vi.stubEnv("GOOGLE_API_KEY", "clave-equivocada");
    await expect(identificar(uno, datos("ana@x.test", codigo))).rejects.toThrow("en un rato");
    vi.stubEnv("GOOGLE_API_KEY", CLAVE_DRIVE);
    const clave = await identificar(uno, datos("ana@x.test", codigo));
    expect(await todas(uno)).toEqual([]);
    await expect(descargar(uno, clave, NOCHE)).resolves.toContain(NOCHE);
  });
});

describe("decir quién es", () => {
  it("con el código que llega a su email, y cada código una vez", async () => {
    const codigo = await codigoPara(uno, "ana@x.test");
    const malo = codigo === "000000" ? "000001" : "000000";
    await expect(identificar(uno, datos("ana@x.test", malo))).rejects.toThrow("no es correcto");
    await expect(identificar(uno, datos("bea@x.test", codigo))).rejects.toThrow("código");
    await identificar(uno, datos("ana@x.test", codigo));
    await expect(identificar(uno, datos("ana@x.test", codigo))).rejects.toThrow("código");
    expect(await uno.db.select().from(clientes)).toHaveLength(1);
    expect((await uno.db.select().from(correos)).find((c) => c.para === "ana@x.test")!.cuerpo).toContain("para descargar beats");
  });

  it("una avalancha de descargas no deja sin código a quien quiere reservar, ni un código vale para lo otro", async () => {
    for (let i = 0; i < 30; i++) await pedirCodigoDeDescarga(uno, `a${i}@x.test`);
    await expect(pedirCodigoDeDescarga(uno, "ana@x.test")).rejects.toThrow("demasiados códigos");
    await pedirCodigo(uno, "ana@x.test");
    const deReserva = (await uno.db.select().from(correos)).find((c) => c.para === "ana@x.test")!.asunto.slice(0, 6);
    await expect(identificar(uno, datos("ana@x.test", deReserva))).rejects.toThrow("código");
  });

  it("cerca del tope de emails del día, las descargas paran antes que las reservas", async () => {
    await uno.db.insert(correos).values(
      Array.from({ length: TOPE_DESCARGAS }, (_, i) => ({ clave: `x${i}`, para: "x@x.test", asunto: "", cuerpo: "", creadoEn: HOY, enviadoEn: HOY })),
    );
    await expect(pedirCodigoDeDescarga(uno, "ana@x.test")).rejects.toThrow("en unas horas");
    await expect(pedirCodigo(uno, "ana@x.test")).resolves.toBeUndefined();
  });

  it("quien ya era cliente sigue siendo el mismo", async () => {
    const [antes] = await uno.db.insert(clientes).values({ estudioId: uno.estudio, email: "ana@x.test", nombre: "Ana P.", instagram: "anap", creadoEn: madrid("2026-12-01T10:00") }).returning();
    await entrar(uno);
    expect(await uno.db.select().from(clientes)).toMatchObject([{ id: antes.id, nombre: "Ana", instagram: "ana", creadoEn: antes.creadoEn }]);
  });
});

describe("cada estudio, lo suyo", () => {
  it("aunque compartan carpeta, lo de uno no sirve ni se ve en el otro", async () => {
    const clave = await entrar(uno);
    await descargar(uno, clave, NOCHE);
    expect(await quienDescarga(otro, clave)).toBeNull();
    await expect(descargar(otro, clave, NOCHE)).rejects.toThrow(SinIdentificar);
    await olvidar(otro, clave);
    expect(await quienDescarga(uno, clave)).not.toBeNull();
    await expect(identificar(otro, datos("bea@x.test", await codigoPara(uno, "bea@x.test")))).rejects.toThrow("código");

    expect(await leerDescargas(otro)).toEqual([]);
    expect(await leerDescargas(uno)).toMatchObject([{ titulo: "Noche Trap", nombre: "Ana", instagram: "ana", email: "ana@x.test", en: HOY }]);
    expect(JSON.stringify(await datosDelEstudio(otro))).not.toContain("ana@x.test");
    const propios = await datosDelEstudio(uno);
    expect(propios.descargas).toMatchObject([{ beatId: NOCHE, archivo: "Noche Trap - 140 BPM - Am.mp3" }]);
    expect(JSON.stringify(propios)).not.toContain((await uno.db.select().from(sesionesCliente))[0].hash);
  });

  it("mientras guarde algo de quien descargó, lo dice, aunque ya no las permita", async () => {
    expect(await guardaDescargas(uno)).toBe(false);
    await entrar(uno);
    expect([await guardaDescargas(uno), await guardaDescargas(otro)]).toEqual([true, false]);
  });

  it("la base de datos no admite una descarga con el cliente de otro", async () => {
    await descargar(uno, await entrar(uno), NOCHE);
    const [d] = await todas(uno);
    await expect(uno.db.insert(descargas).values({ ...d, id: undefined, estudioId: otro.estudio })).rejects.toThrow();
  });

  it("al cerrar el estudio se borra lo suyo, y solo lo suyo", async () => {
    await descargar(uno, await entrar(uno), NOCHE);
    await descargar(otro, await entrar(otro), NOCHE);
    await cerrarEstudio(uno, "mantotheplugg");
    for (const tabla of [descargas, sesionesCliente]) expect((await otro.db.select().from(tabla)).map((d) => d.estudioId)).toEqual([otro.estudio]);
  });
});

describe("el resumen diario", () => {
  it("a las 20:00, uno solo con lo nuevo, y ninguno si no hay", async () => {
    const [ana, bea] = [await entrar(uno), await entrar(uno, "bea@x.test")];
    await descargar(uno, ana, NOCHE);
    await descargar(uno, ana, TARDE);
    await descargar(uno, bea, NOCHE);
    await resumirDescargas(a(uno, "2027-01-11T19:59"));
    expect(await resumenes(uno)).toEqual([]);

    await descargar(a(uno, "2027-01-11T20:01"), bea, TARDE); // Ya es del de mañana.
    for (const hora of ["20:02", "20:07", "23:00"]) await resumirDescargas(a(uno, `2027-01-11T${hora}`));
    const [resumen, ...mas] = await resumenes(uno);
    expect(mas).toEqual([]);
    expect(resumen).toMatchObject({ para: "productor@ejemplo.test", estudioId: uno.estudio, asunto: "3 descargas nuevas de tus beats" });
    expect(resumen.cuerpo).toContain("Ana (@ana): Noche Trap, Tarde");
    expect(resumen.botones).toEqual([{ texto: "Ver las descargas", url: `${uno.urlBase}/panel/descargas` }]);

    await resumirDescargas(a(uno, "2027-01-12T20:05"));
    await resumirDescargas(a(uno, "2027-01-13T20:05"));
    expect((await resumenes(uno)).map((c) => c.asunto).sort()).toEqual(["1 descarga nueva de tus beats", "3 descargas nuevas de tus beats"]);
    expect(await resumenes(otro)).toHaveLength(2); // Todos son del primero: la lista es de toda la web.
  });

  it("si la web estaba parada a las 20:00, sale en cuanto vuelve", async () => {
    await descargar(uno, await entrar(uno), NOCHE);
    await resumirDescargas(a(uno, "2027-01-14T09:00"));
    expect(await resumenes(uno)).toHaveLength(1);
  });

  it("lo manda la tarea periódica", async () => {
    await descargar(uno, await entrar(uno), NOCHE);
    await ejecutarTodas({ ...(await baseDe(uno.db)), ahora: madrid("2027-01-11T20:03") });
    expect(await resumenes(uno)).toMatchObject([{ enviadoEn: madrid("2027-01-11T20:03") }]);
  });
});

describe("cuánto se guarda", () => {
  const pasada = async (iso: string) => ejecutarTodas({ ...(await baseDe(uno.db)), ahora: madrid(iso) });
  it("12 meses desde la última descarga, y después se borra con su cliente", async () => {
    const clave = await entrar(uno);
    await descargar(uno, clave, NOCHE);
    await uno.db.update(sesionesCliente).set({ caducaEn: madrid("2028-01-01T00:00") });
    await descargar(a(uno, "2027-06-01T10:00"), clave, TARDE);
    await pasada("2028-02-01T10:00");
    // La primera ya ha pasado el plazo; la segunda cuenta como actividad, y conserva al cliente.
    expect((await todas(uno)).map((d) => d.beatId)).toEqual([TARDE]);
    expect(await uno.db.select().from(clientes)).toHaveLength(1);
    expect(await uno.db.select().from(sesionesCliente)).toEqual([]); // Caducada.
    await pasada("2028-06-02T10:00");
    expect(await todas(uno)).toEqual([]);
    expect(await uno.db.select().from(clientes)).toEqual([]);
    expect(await uno.db.select().from(reservas)).toEqual([]);
  });
});

describe("al publicarlo", () => {
  const CARPETA = "1CarpetaInventadaParaLaPrueba00";
  it("quien enlazaba a su carpeta tiene la pestaña sin tocar nada, y las descargas solo quien las pidió", async () => {
    const pg = new PGlite({ extensions: { btree_gist } });
    const MIGRACIONES = "src/db/migraciones";
    const lista = readdirSync(MIGRACIONES).filter((f) => f.endsWith(".sql")).sort();
    const pasar = (f: string) => pg.exec(readFileSync(`${MIGRACIONES}/${f}`, "utf8").replaceAll("--> statement-breakpoint", ""));
    for (const f of lista.filter((x) => x < "0006")) await pasar(f);
    const drive = `https://drive.google.com/drive/folders/${CARPETA}`;
    const antes: [slug: string, enlace: string, carpeta: string][] = [
      ["mantotheplug", drive, ""],
      ["quehacesguille", `${drive}?usp=sharing`, ""],
      ["desdeelmovil", `https://drive.google.com/drive/mobile/folders/${CARPETA}`, ""],
      ["lamusicademayo", "", "carpetaDeMayo1"],
      ["pruebas", "", "carpetaDePruebas1"],
      ["conlasdos", drive, "laQueYaTenia1"],
      ["otraweb", "https://www.beatstars.com/x", ""],
      ["enganosa", `https://drive.google.com.ejemplo.test/drive/folders/${CARPETA}`, ""],
      ["sinnada", "", ""],
    ];
    for (const [slug, enlace, carpeta] of antes)
      await pg.query(
        `insert into ajustes (slug, estudio, productor, email_productor, instagram, direccion, instrucciones_senal, condiciones, reglas, enlace_url, beats_carpeta)
         values ($1, $1, '', $1 || '@x.test', '', '', '', '', $2, $3, $4)`,
        [slug, JSON.stringify(REGLAS_INICIALES), enlace, carpeta],
      );
    await pasar(lista.find((x) => x.startsWith("0006"))!);
    const { rows } = await pg.query<{ slug: string; c: string; d: boolean }>("select slug, beats_carpeta as c, beats_descargas as d from ajustes order by id");
    expect(rows.map((r) => [r.slug, r.c, r.d])).toEqual([
      ["mantotheplug", CARPETA, true],
      ["quehacesguille", CARPETA, true],
      ["desdeelmovil", CARPETA, false],
      ["lamusicademayo", "carpetaDeMayo1", true],
      ["pruebas", "carpetaDePruebas1", false],
      ["conlasdos", "laQueYaTenia1", false],
      ["otraweb", "", false],
      ["enganosa", "", false],
      ["sinnada", "", false],
    ]);
    const { rows: abiertas } = await pg.query("select tablename from pg_tables where schemaname = 'public' and not rowsecurity");
    expect(abiertas).toEqual([]);
  });
});

it("los códigos gastados no dejan nada a medias", async () => {
  await entrar(uno);
  expect((await uno.db.select().from(codigosAcceso)).every((c) => c.usadoEn !== null)).toBe(true);
});
