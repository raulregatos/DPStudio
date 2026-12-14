import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db";
import { correos, portada, tiposSesion } from "@/db/esquema";
import { completarReglas, OPCIONES, problemasDeReglas, REGLAS_INICIALES } from "@/dominio/tipos";
import { pedirCodigo, pedirEnlace } from "@/servicios/acceso";
import { cambiarEmail, guardarAjustes, leerPortada, leerTipos } from "@/servicios/ajustes";
import { contextoDe, leerAjustes, type Ctx } from "@/servicios/contexto";
import { faltaPorHacer } from "@/servicios/puesta";
import { condicionesVigentes, EstudioSinPreparar, huecosLibres } from "@/servicios/reservas";
import { baseNueva, PRIMERO } from "./base";

let db: Db;
let ctx: Ctx;
beforeEach(async () => {
  db = await baseNueva();
  ctx = await contextoDe(db, PRIMERO);
});

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
/** Lo que envía la página con los valores de partida, y lo que se quiera cambiar. Nulo quita el campo. */
async function formulario(cambios: Record<string, string | Blob | null> = {}) {
  const d = new FormData();
  for (const campo of Object.keys(OPCIONES)) d.set(campo, String(REGLAS_INICIALES[campo as keyof typeof OPCIONES]));
  for (let i = 1; i <= 6; i++) d.set(`abre${i}`, "on");
  const base = {
    desde: "11:00", hasta: "21:00", estudio: "Estudio", productor: "Manto", instagram: "@manto", direccion: "Calle Mayor, 3",
    usa_senal: "on", instrucciones: "Bizum al 611", nota: "", condiciones: "", enlace_texto: "", enlace_url: "",
  };
  for (const [k, v] of Object.entries({ ...base, ...cambios })) {
    if (v === null) d.delete(k);
    else d.set(k, v);
  }
  for (const s of await leerTipos(ctx)) anadir(d, s.id, s.nombre, String((s.precioHora ?? 0) / 100));
  return d;
}
function anadir(d: FormData, id: string, nombre: string, precio: string) {
  d.append("sesion_id", id);
  d.append("sesion_nombre", nombre);
  d.append("sesion_precio", precio);
}

describe("reglas", () => {
  it("con los valores de partida dan lo mismo que antes", () => {
    expect(completarReglas(REGLAS_INICIALES)).toEqual(REGLAS_INICIALES);
  });

  it("cualquier combinación que se pueda elegir encaja", () => {
    for (const [duracionMinH] of OPCIONES.duracionMinH)
      for (const [duracionMaxH] of OPCIONES.duracionMaxH)
        for (const [cancelacionGratisH] of OPCIONES.cancelacionGratisH)
          // También los valores antiguos, que no están en la lista.
          for (let antelacionMinH = 5; antelacionMinH <= 336; antelacionMinH++)
            expect(problemasDeReglas(completarReglas({ ...REGLAS_INICIALES, duracionMinH, duracionMaxH, cancelacionGratisH, antelacionMinH }))).toEqual([]);
  });
});

describe("guardar los ajustes", () => {
  it("guarda todo de una vez", async () => {
    const d = await formulario({ antelacionMinH: "48", nota: "Llama al 2.º B", enlace_texto: "Beats", enlace_url: "ejemplo.com/beats", abre6: null });
    const [grabacion] = await leerTipos(ctx);
    const nueva = randomUUID();
    d.delete("sesion_id");
    d.delete("sesion_nombre");
    d.delete("sesion_precio");
    anadir(d, grabacion.id, "Voces", "40,50");
    anadir(d, nueva, "Mezcla", "");
    anadir(d, randomUUID(), "", ""); // Se añadió y se dejó vacía.
    await guardarAjustes(ctx, d);
    await guardarAjustes(ctx, d); // Guardar dos veces no duplica nada.

    const a = await leerAjustes(ctx);
    expect(a).toMatchObject({ estudio: "Estudio", instagram: "manto", notaConfirmacion: "Llama al 2.º B", enlaceUrl: "https://ejemplo.com/beats" });
    expect(a.reglas).toMatchObject({ antelacionMinH: 48, limiteRespuestaH: 12, recordatorioH: 72 });
    expect(a.reglas.horario[6]).toBeNull();
    expect(a.reglas.horario[1]).toEqual({ desde: "11:00", hasta: "21:00" });
    expect(await leerTipos(ctx)).toMatchObject([
      { id: grabacion.id, nombre: "Voces", precioHora: 4050 },
      { id: nueva, nombre: "Mezcla", precioHora: null },
    ]);
  });

  it("con un dato malo no guarda nada", async () => {
    for (const [campo, valor] of [["instagram", "no vale"], ["duracionMinH", "7"], ["enlace_url", "javascript:alert(1)"], ["enlace_url", "http://x.test"], ["hasta", "09:00"], ["estudio", ""]]) {
      const d = await formulario({ direccion: "Otra", enlace_texto: campo === "enlace_url" ? "Beats" : "", [campo]: valor });
      await expect(guardarAjustes(ctx, d), campo).rejects.toThrow();
    }
    expect((await leerAjustes(ctx)).direccion).toBe("Calle de ejemplo, 1");
  });

  it("horas distintas según el día", async () => {
    const d = await formulario({ distintas: "on" });
    for (let i = 1; i <= 6; i++) {
      d.set(`desde${i}`, i === 6 ? "16:00" : "10:00");
      d.set(`hasta${i}`, "24:00");
    }
    await guardarAjustes(ctx, d);
    const { horario } = (await leerAjustes(ctx)).reglas;
    expect([horario[5], horario[6]]).toEqual([{ desde: "10:00", hasta: "24:00" }, { desde: "16:00", hasta: "24:00" }]);
  });

  it("pone, conserva y quita la foto; lo que no es una foto, no", async () => {
    const foto = { foto: new Blob([JPEG]), foto_ancho: "1600", foto_alto: "900" };
    await guardarAjustes(ctx, await formulario(foto));
    expect(await leerPortada(ctx)).toMatchObject({ ancho: 1600, alto: 900 });
    expect(new Uint8Array((await db.select().from(portada))[0].datos)).toEqual(JPEG);
    await guardarAjustes(ctx, await formulario({ foto: new Blob([]) }));
    expect(await leerPortada(ctx)).not.toBeNull();
    await expect(guardarAjustes(ctx, await formulario({ ...foto, foto: new Blob(["<svg onload=alert(1)>"]) }))).rejects.toThrow("esa foto");
    await guardarAjustes(ctx, await formulario({ sin_foto: "1" }));
    expect(await leerPortada(ctx)).toBeNull();
  });
});

describe("puesta en marcha", () => {
  it("a medias no se puede pedir hora, y dice qué falta", async () => {
    expect(await faltaPorHacer(ctx, await leerAjustes(ctx))).toEqual([]);
    await expect(huecosLibres(ctx, 120)).resolves.not.toHaveLength(0);
    await guardarAjustes(ctx, await formulario({ direccion: "", instrucciones: "" }));
    expect((await faltaPorHacer(ctx, await leerAjustes(ctx))).map((f) => f.donde)).toEqual(["senal", "pagina"]);
    await expect(huecosLibres(ctx, 120)).rejects.toBeInstanceOf(EstudioSinPreparar);
    // Sin señales, no hace falta explicar cómo enviarlas.
    await guardarAjustes(ctx, await formulario({ usa_senal: null }));
    expect(await faltaPorHacer(ctx, await leerAjustes(ctx))).toEqual([]);
    await db.delete(tiposSesion);
    expect((await faltaPorHacer(ctx, await leerAjustes(ctx))).map((f) => f.donde)).toEqual(["sesiones"]);
  });

  it("las condiciones solo hablan de la señal a quien la usa, y las propias mandan", async () => {
    expect(condicionesVigentes(await leerAjustes(ctx))).toContain("señal");
    await guardarAjustes(ctx, await formulario({ usa_senal: null, cancelacionGratisH: "24" }));
    expect(condicionesVigentes(await leerAjustes(ctx))).toMatch(/^(?!.*señal).*24 horas antes/);
    await guardarAjustes(ctx, await formulario({ condiciones: "Avisa {horas} horas antes." }));
    expect(condicionesVigentes(await leerAjustes(ctx))).toBe("Avisa 48 horas antes.");
  });
});

describe("cambiar el email del panel", () => {
  const datos = (email: string, codigo: string) => {
    const d = new FormData();
    d.set("email", email);
    d.set("codigo", codigo);
    return d;
  };
  it("solo vale con el código que llega al nuevo", async () => {
    await pedirCodigo(ctx, "nuevo@x.test", "entrar en tu panel");
    const [correo] = await db.select().from(correos).where(eq(correos.para, "nuevo@x.test"));
    const codigo = correo.asunto.slice(0, 6);
    const otro = codigo === "000000" ? "000001" : "000000";
    await expect(cambiarEmail(ctx, datos("nuevo@x.test", otro))).rejects.toThrow("no es correcto");
    await expect(cambiarEmail(ctx, datos("otro@x.test", codigo))).rejects.toThrow();
    expect((await leerAjustes(ctx)).emailProductor).toBe("productor@ejemplo.test");

    await cambiarEmail(ctx, datos("nuevo@x.test", codigo));
    expect((await leerAjustes(ctx)).emailProductor).toBe("nuevo@x.test");
    await expect(cambiarEmail(ctx, datos("nuevo@x.test", codigo))).rejects.toThrow(); // Cada código, una vez.
    await pedirEnlace(ctx, "nuevo@x.test", "/panel");
    expect((await db.select().from(correos).where(eq(correos.para, "nuevo@x.test"))).map((c) => c.asunto)).toContain("Tu enlace para entrar");
  });
});

describe("paso de la versión anterior", () => {
  const migracion = (n: string) => readFileSync(`src/db/migraciones/${n}.sql`, "utf8").replaceAll("--> statement-breakpoint", "");
  async function antes(instrucciones: string) {
    const pg = new PGlite();
    await pg.exec(migracion("0000_inicial"));
    await pg.exec(migracion("0001_sin_solapes"));
    await pg.query(
      `insert into ajustes (estudio, productor, email_productor, instagram, direccion, instrucciones_senal, condiciones, reglas)
       values ('E', 'Manto', 'm@x.test', 'manto', 'Calle Mayor, 3', $1, 'Mis condiciones', $2)`,
      [instrucciones, JSON.stringify({ ...REGLAS_INICIALES, margenMin: 45 })],
    );
    await pg.exec(migracion("0002_ajustes_sencillos"));
    return pg;
  }

  it("conserva los ajustes, y la foto y el enlace que estaban en el código", async () => {
    const pg = await antes("Bizum al 611");
    const { rows } = await pg.query<Record<string, unknown>>("select * from ajustes");
    expect(rows).toMatchObject([{ direccion: "Calle Mayor, 3", condiciones: "Mis condiciones", usa_senal: true, enlace_texto: "Catálogo de beats", reglas: { margenMin: 45 } }]);
    const { rows: fotos } = await pg.query<{ datos: Uint8Array; tipo: string }>("select * from portada");
    expect(fotos).toMatchObject([{ tipo: "image/webp", ancho: 693, alto: 424 }]);
    expect(Buffer.from(fotos[0].datos).subarray(8, 12).toString()).toBe("WEBP");
    expect(fotos[0].datos).toHaveLength(99_470);
  });

  it("si la señal no estaba explicada de verdad, queda desactivada", async () => {
    const pg = await antes("Durante las pruebas no se piden señales. No envíes dinero.");
    expect((await pg.query("select usa_senal from ajustes")).rows).toEqual([{ usa_senal: false }]);
  });

  it("un estudio nuevo no hereda nada de otro", async () => {

    expect(await db.select().from(portada)).toEqual([]);
    expect((await leerAjustes(ctx)).enlaceUrl).toBe("");
  });
});
