import { and, eq } from "drizzle-orm";
import { DateTime } from "luxon";
import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db";
import { correos, extras, tiposSesion } from "@/db/esquema";
import { OPCIONES, REGLAS_INICIALES } from "@/dominio/tipos";
import { precioReserva } from "@/dominio/precios";
import { pedirCodigo } from "@/servicios/acceso";
import { guardarAjustes, leerExtras, leerTipos } from "@/servicios/ajustes";
import { contextoDe, type Ctx } from "@/servicios/contexto";
import { datosDelEstudio } from "@/servicios/cierre";
import { solicitar } from "@/servicios/reservas";
import { baseNueva, otroEstudio, PRIMERO } from "./base";

const madrid = (iso: string) => DateTime.fromISO(iso, { zone: "Europe/Madrid" }).toJSDate();
const HOY = madrid("2027-01-11T10:00");
const JUEVES_16 = madrid("2027-01-21T16:00");
const SESION = "11111111-1111-4111-8111-111111111111";
const MEZCLA = "22222222-2222-4222-8222-222222222222";
const VIDEO = "33333333-3333-4333-8333-333333333333";
const MEZCLAR = "77777777-7777-4777-8777-777777777777";

let db: Db;
let ctx: Ctx;
beforeEach(async () => {
  db = await baseNueva();
  ctx = { ...(await contextoDe(db, PRIMERO)), ahora: HOY };
});

/** La página de Ajustes con una sesión y unos extras, que son de ella si no dicen otra. */
function formulario(sesion: Record<string, string>, extrasFilas: [id: string, nombre: string, precio: string, sesion?: string][] | null = []) {
  const d = new FormData();
  for (const campo of Object.keys(OPCIONES)) d.set(campo, String(REGLAS_INICIALES[campo as keyof typeof OPCIONES]));
  for (let i = 1; i <= 6; i++) d.set(`abre${i}`, "on");
  const campos = {
    desde: "11:00", hasta: "21:00", estudio: "Estudio", productor: "Manto", instagram: "@manto", direccion: "Calle Mayor, 3",
    usa_senal: "on", instrucciones: "Bizum al 611", nota: "", condiciones: "",
  };
  for (const [k, v] of Object.entries(campos)) d.set(k, v);
  const s = { sesion_id: SESION, sesion_nombre: "Grabación", sesion_forma: "bloque", sesion_precio: "15", sesion_horas: "2", sesion_bloque: "50", ...sesion };
  for (const [k, v] of Object.entries(s)) d.append(k, v);
  if (extrasFilas) {
    d.set("extras_por_sesion", "1");
    for (const [id, nombre, precio, deSesion = s.sesion_id] of extrasFilas) {
      d.append("extra_id", id);
      d.append("extra_sesion", deSesion);
      d.append("extra_nombre", nombre);
      d.append("extra_precio", precio);
    }
  }
  return d;
}
/** Añade a la página otra sesión, por hora. */
function conMezclar(d: FormData) {
  for (const [k, v] of Object.entries({ sesion_id: MEZCLAR, sesion_nombre: "Mezclar", sesion_forma: "hora", sesion_precio: "20", sesion_horas: "2", sesion_bloque: "" })) d.append(k, v);
  return d;
}
const COMO_MANTO = formulario({}, [[MEZCLA, "Mezcla y máster", "50"], [VIDEO, "Vídeo", ""]]);

async function codigoPara(c: Ctx, email: string) {
  await pedirCodigo(c, email);
  const todos = await c.db.select().from(correos).where(and(eq(correos.para, email), eq(correos.estudioId, c.estudio)));
  return todos.filter((m) => m.clave.startsWith("codigo:")).at(-1)!.asunto.slice(0, 6);
}
async function pedir(c: Ctx, opciones: { minutos?: number; extras?: string[] } = {}) {
  const [tipo] = await leerTipos(c);
  return solicitar(c, {
    tipoSesionId: tipo.id, inicio: JUEVES_16, minutos: opciones.minutos ?? 180, nombre: "Ana", instagram: "ana", email: "ana@x.test",
    descripcion: "", codigo: await codigoPara(c, "ana@x.test"), extras: opciones.extras ?? [],
  });
}

describe("en Ajustes", () => {
  it("una sesión por bloque y sus extras se guardan, y se pueden volver a quitar", async () => {
    await guardarAjustes(ctx, COMO_MANTO);
    expect(await leerTipos(ctx)).toMatchObject([{ id: SESION, nombre: "Grabación", horasIncluidas: 2, precioBloque: 5000, precioHora: 1500 }]);
    expect(await leerExtras(ctx)).toMatchObject([
      { id: MEZCLA, tipoSesionId: SESION, nombre: "Mezcla y máster", precio: 5000 },
      { id: VIDEO, nombre: "Vídeo", precio: null },
    ]);
    // Por hora vuelve a ser como antes, aunque la fila mande los campos del bloque.
    await guardarAjustes(ctx, formulario({ sesion_forma: "hora", sesion_precio: "20" }, [[MEZCLA, "Mezcla y máster", "50"]]));
    expect(await leerTipos(ctx)).toMatchObject([{ horasIncluidas: null, precioBloque: null, precioHora: 2000 }]);
    expect((await leerExtras(ctx)).map((e) => e.id)).toEqual([MEZCLA]);
    // Una página abierta desde antes no dice de qué sesión es cada uno: no guarda nada y lo avisa.
    const antigua = formulario({ sesion_forma: "hora", sesion_precio: "99" }, null);
    antigua.set("extras_enviados", "1");
    await expect(guardarAjustes(ctx, antigua)).rejects.toThrow("Recárgala");
    expect(await leerTipos(ctx)).toMatchObject([{ precioHora: 2000 }]);
    expect(await leerExtras(ctx)).toMatchObject([{ id: MEZCLA, tipoSesionId: SESION }]);
  });

  it("guardar no borra los que se quedaron sin sesión, que no se ven en la página", async () => {
    await db.insert(extras).values({ id: VIDEO, estudioId: PRIMERO, nombre: "Suelto", precio: 100 });
    await guardarAjustes(ctx, formulario({}, [[MEZCLA, "Mezcla y máster", "50"]]));
    expect((await leerExtras(ctx)).map((e) => e.id).sort()).toEqual([MEZCLA, VIDEO]);
  });

  it("cada sesión tiene los suyos, y al quitarla se van con ella", async () => {
    await guardarAjustes(ctx, conMezclar(formulario({}, [[MEZCLA, "Mezcla y máster", "50"], [VIDEO, "Vídeo", "", MEZCLAR]])));
    expect((await leerExtras(ctx)).map((e) => [e.nombre, e.tipoSesionId])).toEqual([["Mezcla y máster", SESION], ["Vídeo", MEZCLAR]]);
    await guardarAjustes(ctx, formulario({}, null));
    expect((await leerExtras(ctx)).map((e) => e.id)).toEqual([MEZCLA]);
  });

  it("al bloque no le puede faltar nada, ni durar más que la sesión máxima", async () => {
    await expect(guardarAjustes(ctx, formulario({ sesion_bloque: "" }))).rejects.toThrow("en «Grabación», pon cuántas horas incluye");
    await expect(guardarAjustes(ctx, formulario({ sesion_precio: "" }))).rejects.toThrow("pon cuántas horas incluye");
    await expect(guardarAjustes(ctx, formulario({ sesion_horas: "0" }))).rejects.toThrow("pon cuántas horas incluye");
    await expect(guardarAjustes(ctx, formulario({ sesion_horas: "20" }))).rejects.toThrow("dura más que la sesión máxima");
    await expect(guardarAjustes(ctx, formulario({}, [[MEZCLA, "", "50"]]))).rejects.toThrow("en «Grabación», falta el nombre de un servicio");
    const once = Array.from({ length: 11 }, (_, i): [string, string, string] => [crypto.randomUUID(), `Servicio ${i}`, ""]);
    await expect(guardarAjustes(ctx, formulario({}, once))).rejects.toThrow("en «Grabación», como mucho 10 servicios");
    // Con un servicio pero sin nombre, la sesión no se da por vacía.
    const sinNombre = { sesion_nombre: "", sesion_precio: "", sesion_bloque: "" };
    await expect(guardarAjustes(ctx, formulario(sinNombre, [[MEZCLA, "Mezcla", "50"]]))).rejects.toThrow("Sesiones: falta el nombre de una");
    await expect(guardarAjustes(ctx, formulario({}, [[MEZCLA, "Mezcla", "50", MEZCLAR]]))).rejects.toThrow("Recarga la página");
    await expect(guardarAjustes(ctx, formulario({}, [["no-es-un-id", "Mezcla", "50"]]))).rejects.toThrow("Recarga la página");
  });

  it("un estudio no puede tocar los extras de otro", async () => {
    const otro = await contextoDe(db, await otroEstudio(db));
    await guardarAjustes(ctx, COMO_MANTO);
    await expect(guardarAjustes(otro, formulario({ sesion_id: "44444444-4444-4444-8444-444444444444" }, [[MEZCLA, "Robado", "1"]]))).rejects.toThrow(
      "Recarga la página",
    );
    expect(await leerExtras(ctx)).toMatchObject([{ nombre: "Mezcla y máster" }, { nombre: "Vídeo" }]);
    expect(await leerExtras(otro)).toEqual([]);
    // Ni con su sesión: la propia base de datos no deja que un extra cuelgue de la de otro.
    await expect(db.insert(extras).values({ estudioId: otro.estudio, tipoSesionId: SESION, nombre: "Colado" })).rejects.toThrow();
  });
});

describe("al pedir sesión", () => {
  beforeEach(async () => {
    await db.delete(tiposSesion).where(eq(tiposSesion.estudioId, PRIMERO));
    await guardarAjustes(ctx, COMO_MANTO);
  });

  it("guarda la sesión con sus extras y los precios del momento", async () => {
    const r = await pedir(ctx, { minutos: 180, extras: [MEZCLA] });
    expect(r).toMatchObject({ horasIncluidas: 2, precioBloque: 5000, precioHora: 1500, extras: [{ nombre: "Mezcla y máster", precio: 5000 }] });
    expect(precioReserva(r)).toBe(11500);
    // El productor sabe en el email qué se ha añadido.
    const [aviso] = await db.select().from(correos).where(eq(correos.para, "productor@ejemplo.test"));
    expect(aviso.cuerpo).toContain("Grabación + Mezcla y máster, @ana");
    // Si después cambia sus precios, esta reserva no cambia.
    await guardarAjustes(ctx, formulario({ sesion_bloque: "80" }, [[MEZCLA, "Mezcla y máster", "90"]]));
    expect(precioReserva(r)).toBe(11500);
    expect((await datosDelEstudio(ctx)).extras).toMatchObject([{ nombre: "Mezcla y máster", precio: 9000 }]);
  });

  it("no deja pedir menos que el bloque", async () => {
    await expect(pedir(ctx, { minutos: 60 })).rejects.toThrow("«Grabación» dura al menos 2 horas");
  });

  it("no valen los de otra sesión del mismo estudio", async () => {
    await guardarAjustes(ctx, conMezclar(formulario({}, [[MEZCLA, "Mezcla y máster", "50"], [VIDEO, "Vídeo", "", MEZCLAR]])));
    await expect(pedir(ctx, { extras: [VIDEO] })).rejects.toThrow("ya no está disponible en esa sesión");
    expect((await pedir(ctx, { extras: [MEZCLA] })).extras).toHaveLength(1);
  });

  it("solo valen los extras de este estudio que siguen activos", async () => {
    const otro = await contextoDe(db, await otroEstudio(db));
    const OTRO = "55555555-5555-4555-8555-555555555555";
    const [suya] = await leerTipos(otro);
    await otro.db.insert(extras).values({ id: OTRO, estudioId: otro.estudio, tipoSesionId: suya.id, nombre: "Del otro", precio: 100 });
    await expect(pedir(ctx, { extras: [OTRO] })).rejects.toThrow("ya no está disponible");
    await expect(pedir(ctx, { extras: ["66666666-6666-4666-8666-666666666666"] })).rejects.toThrow("ya no está disponible");
    // El mismo dos veces cuenta una.
    const r = await pedir(ctx, { extras: [MEZCLA, MEZCLA] });
    expect(r.extras).toHaveLength(1);
  });
});
