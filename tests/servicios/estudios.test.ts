import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import { DateTime } from "luxon";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { esSolape } from "@/db";
import { ajustes, calendarioSimulado, clientes, correos, entorno, portada, reservas, tiposSesion } from "@/db/esquema";
import { OPCIONES, REGLAS_INICIALES } from "@/dominio/tipos";
import type { Accion } from "@/dominio/transiciones";
import { claveCaido } from "@/integraciones/calendario";
import { pedirCodigo } from "@/servicios/acceso";
import { conflictosManuales, sincronizar } from "@/servicios/agenda";
import { guardarAjustes, leerPortada, leerTipos } from "@/servicios/ajustes";
import { cerrarEstudio, datosDelEstudio } from "@/servicios/cierre";
import { baseDe, contextoDe, estudioDeReserva, leerAjustes, type Ctx } from "@/servicios/contexto";
import { antecedentes, ejecutar, huecosLibres, leerHistorial, leerPanel, leerReserva, recrear, restaurarEvento, solicitar } from "@/servicios/reservas";
import { ejecutarTodas } from "@/servicios/tareas";
import { baseNueva, otroEstudio, PRIMERO } from "./base";

const madrid = (iso: string) => DateTime.fromISO(iso, { zone: "Europe/Madrid" }).toJSDate();
const HOY = madrid("2027-01-11T10:00"); // lunes
const JUEVES_16 = madrid("2027-01-21T16:00");

/** Dos estudios en la misma web. «uno» es la víctima y «otro», quien intenta llegar a lo que no es suyo. */
let uno: Ctx;
let otro: Ctx;
beforeEach(async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const db = await baseNueva();
  const id = await otroEstudio(db);
  uno = { ...(await contextoDe(db, PRIMERO)), ahora: HOY };
  otro = { ...(await contextoDe(db, id)), ahora: HOY };
});

async function codigoPara(ctx: Ctx, email: string) {
  await pedirCodigo(ctx, email);
  const todos = await ctx.db.select().from(correos).where(and(eq(correos.para, email), eq(correos.estudioId, ctx.estudio)));
  return todos.filter((m) => m.clave.startsWith("codigo:")).at(-1)!.asunto.slice(0, 6);
}
async function pedir(ctx: Ctx, email = "ana@x.test", inicio = JUEVES_16) {
  const [tipo] = await leerTipos(ctx);
  return solicitar(ctx, {
    tipoSesionId: tipo.id, inicio, minutos: 120, nombre: "Ana", instagram: "ana", email, descripcion: "Secreto", codigo: await codigoPara(ctx, email),
  });
}

describe("cada estudio, lo suyo", () => {
  it("dos estudios pueden tener sesión a la misma hora; uno solo, no", async () => {
    const [a, b] = [await pedir(uno), await pedir(otro)];
    expect(a.inicio).toEqual(b.inicio);
    expect([a.estudioId, b.estudioId]).toEqual([uno.estudio, otro.estudio]);
    await expect(pedir(uno, "bea@x.test")).rejects.toThrow("ocuparse");
    // También si falla el código: lo impide la base de datos.
    const [c] = await uno.db.select().from(clientes).where(eq(clientes.estudioId, uno.estudio));
    const copia = { ...a, id: undefined, clienteId: c.id };
    expect(esSolape(await uno.db.insert(reservas).values(copia).catch((e) => e))).toBe(true);
  });

  it("la misma persona en dos estudios son dos clientes, cada uno con su límite", async () => {
    await pedir(uno);
    await pedir(otro); // Ya tenía una pendiente, pero en otro sitio.
    expect(await uno.db.select().from(clientes)).toHaveLength(2);
    await expect(pedir(uno, "ana@x.test", madrid("2027-01-22T16:00"))).rejects.toThrow("Ya tienes una solicitud pendiente");
  });

  it("lo ocupado en uno no quita huecos en el otro", async () => {
    await pedir(uno);
    await uno.db.insert(calendarioSimulado).values({ estudioId: uno.estudio, titulo: "Viaje", inicio: madrid("2027-01-20T00:00"), fin: madrid("2027-01-21T00:00") });
    const dia = async (ctx: Ctx, f: string) => (await huecosLibres(ctx, 120)).find((d) => d.fecha === f)!;
    expect((await dia(uno, "2027-01-20")).inicios).toEqual([]);
    expect((await dia(otro, "2027-01-20")).ocupados).toEqual([]);
    expect((await dia(otro, "2027-01-21")).ocupados).toEqual([]);
  });
});

describe("desde un estudio no se llega a otro", () => {
  it("una reserva ajena no existe: ni se lee, ni se cambia, ni se recupera", async () => {
    const r = await pedir(uno);
    expect(await leerReserva(otro, r.id)).toBeNull();
    expect(await leerHistorial(otro, r.id)).toEqual([]);
    expect(await leerHistorial(uno, r.id)).toHaveLength(1);
    const acciones: Accion[] = [
      { tipo: "confirmar" }, { tipo: "pedir_senal", importe: 1000 }, { tipo: "rechazar", motivo: null }, { tipo: "cancelar", por: "cliente", motivo: null },
      { tipo: "cancelar", por: "productor", motivo: null }, { tipo: "proponer", inicio: madrid("2027-01-25T12:00"), fin: madrid("2027-01-25T14:00"), senal: null },
      { tipo: "aceptar_propuesta" }, { tipo: "senal_recibida" }, { tipo: "caducar" },
    ];
    for (const accion of acciones) await expect(ejecutar(otro, r.id, accion, { conflictoVisto: true }), accion.tipo).rejects.toThrow("no existe");
    await expect(recrear(otro, r.id)).rejects.toThrow();
    await restaurarEvento(otro, r.id);
    await sincronizar(otro, r.id);
    expect((await leerReserva(uno, r.id))!.reserva).toMatchObject({ estado: "solicitada", version: 1, calendarioPendiente: false });
    expect(await uno.db.select().from(calendarioSimulado).where(eq(calendarioSimulado.estudioId, otro.estudio))).toEqual([]);
  });

  it("el panel, el historial de un cliente y la descarga solo enseñan lo propio", async () => {
    const r = await pedir(uno);
    const panel = await leerPanel(otro);
    expect([panel.activas, panel.cerradas, panel.agenda.colocadas]).toEqual([[], [], []]);
    expect((await antecedentes({ ...otro, ahora: madrid("2027-03-01T10:00") }, [r.clienteId], 12))(r.clienteId)).toEqual({ realizadas: 0, ausencias: 0, tardias: 0 });
    expect(await conflictosManuales(otro, r)).toEqual([]);
    const ajena = JSON.stringify(await datosDelEstudio(otro));
    for (const dato of ["Secreto", "ana@x.test", r.id, "MANTOTHEPLUGG"]) expect(ajena).not.toContain(dato);
    const propia = JSON.stringify(await datosDelEstudio(uno));
    expect(propia).toContain("Secreto");
    expect(propia).not.toContain(otro.secreto);
  });

  it("con un tipo de sesión o un código de otro estudio no se puede pedir", async () => {
    const [ajeno] = await leerTipos(otro);
    const datos = { inicio: JUEVES_16, minutos: 120, nombre: "Ana", instagram: "ana", email: "ana@x.test", descripcion: "" };
    await expect(solicitar(uno, { ...datos, tipoSesionId: ajeno.id, codigo: await codigoPara(uno, "ana@x.test") })).rejects.toThrow("tipo de sesión");
    const [suyo] = await leerTipos(uno);
    await uno.db.delete(correos);
    await expect(solicitar(uno, { ...datos, email: "bea@x.test", tipoSesionId: suyo.id, codigo: await codigoPara(otro, "bea@x.test") })).rejects.toThrow("código");
  });

  it("guardar los ajustes de uno no cambia nada del otro, ni con sus identificadores", async () => {
    const [ajena] = await leerTipos(uno);
    await uno.db.insert(portada).values({ estudioId: uno.estudio, tipo: "image/jpeg", datos: Buffer.from([1]), ancho: 1, alto: 1, version: "v" });
    const formulario = (id: string) => {
      const d = new FormData();
      for (const campo of Object.keys(OPCIONES)) d.set(campo, String(REGLAS_INICIALES[campo as keyof typeof OPCIONES]));
      for (const [k, v] of Object.entries({ estudio: "Colado", desde: "11:00", hasta: "21:00", sin_foto: "1", sesion_id: id, sesion_nombre: "Robada", sesion_precio: "1" })) d.set(k, v);
      return d;
    };
    const antes = [await leerAjustes(uno), await leerTipos(uno)];
    await expect(guardarAjustes(otro, formulario(ajena.id))).rejects.toThrow("Recarga la página");
    await guardarAjustes(otro, formulario(crypto.randomUUID()));
    expect([await leerAjustes(uno), await leerTipos(uno)]).toEqual(antes);
    expect(await leerPortada(uno)).not.toBeNull();
    expect((await leerTipos(otro)).map((t) => t.nombre)).toEqual(["Robada"]);
  });

  it("la base de datos no admite una reserva con el cliente de otro", async () => {
    const r = await pedir(uno);
    const intento = uno.db.insert(reservas).values({ ...r, id: undefined, estudioId: otro.estudio });
    await expect(intento).rejects.toThrow();
  });

  it("un enlace firmado abre su estudio y ningún otro", async () => {
    const [a, b] = [await pedir(uno), await pedir(otro)];
    const base = await baseDe(uno.db);
    expect((await estudioDeReserva(base, a.id))!.estudio).toBe(uno.estudio);
    expect((await estudioDeReserva(base, b.id))!.estudio).toBe(otro.estudio);
    expect(await estudioDeReserva(base, crypto.randomUUID())).toBeNull();
  });
});

describe("tareas de toda la web", () => {
  it("si falla el calendario de uno, los demás siguen y solo se avisa al suyo", async () => {
    const [a, b] = [await pedir(uno), await pedir(otro)];
    await uno.db.insert(entorno).values({ clave: claveCaido(uno.estudio), valor: "1" });
    await uno.db.delete(correos);
    await ejecutarTodas({ ...(await baseDe(uno.db)), ahora: madrid("2027-01-12T11:00") });
    // Los plazos de los dos han vencido, también el del que no tiene calendario.
    expect([(await leerReserva(uno, a.id))!.reserva.estado, (await leerReserva(otro, b.id))!.reserva.estado]).toEqual(["caducada", "caducada"]);
    const avisos = (await uno.db.select().from(correos)).filter((c) => c.asunto.includes("calendario"));
    expect(avisos.map((c) => [c.estudioId, c.para])).toEqual([[uno.estudio, "productor@ejemplo.test"]]);
  });

  it("un estudio que revienta no para a los demás", async () => {
    const b = await pedir(otro);
    await uno.db.update(ajustes).set({ reglas: {} as never }).where(eq(ajustes.id, uno.estudio));
    await pedir(otro, "bea@x.test", madrid("2027-01-22T16:00"));
    await ejecutarTodas({ ...(await baseDe(uno.db)), ahora: madrid("2027-01-12T11:00") });
    expect((await leerReserva(otro, b.id))!.reserva.estado).toBe("caducada");
  });

  it("cada email sale con el nombre y la respuesta de su estudio", async () => {
    const enviados: [string, string, string][] = [];
    const correo = { enviar: async (m: { para: string }, de: { nombre: string; responderA: string }) => void enviados.push([m.para, de.nombre, de.responderA]) };
    await pedirCodigo({ ...uno, correo }, "ana@x.test");
    await pedirCodigo({ ...otro, correo }, "ana@x.test");
    expect(enviados).toEqual([
      ["ana@x.test", "MANTOTHEPLUGG", "productor@ejemplo.test"],
      ["ana@x.test", "Estudio otro", "otro@estudio.test"],
    ]);
  });
});

it("nadie puede llenarle el buzón a otro desde varios estudios", async () => {
  for (let i = 0; i < 5; i++) {
    await pedirCodigo(uno, "ana@x.test");
    await pedirCodigo(otro, "ana@x.test");
  }
  const tercero = { ...(await contextoDe(uno.db, await otroEstudio(uno.db, "tercero"))), ahora: HOY };
  await expect(pedirCodigo(tercero, "ana@x.test")).rejects.toThrow("demasiados códigos");
  await pedirCodigo(tercero, "bea@x.test");
});

describe("cerrar un estudio", () => {
  it("no deja a nadie plantado, y solo borra lo suyo", async () => {
    const r = await pedir(uno);
    await pedir(otro);
    await expect(cerrarEstudio(uno, "otro")).rejects.toThrow("escribe «mantotheplugg»");
    await expect(cerrarEstudio(uno, "mantotheplugg")).rejects.toThrow("queda 1 sesión");
    await ejecutar(uno, r.id, { tipo: "rechazar", motivo: null });
    await cerrarEstudio(uno, " MantoThePlugg ");
    for (const tabla of [clientes, reservas, tiposSesion, calendarioSimulado] as const)
      expect((await uno.db.select().from(tabla)).map((f) => f.estudioId)).toEqual([otro.estudio]);
    expect((await uno.db.select().from(ajustes)).map((a) => a.id)).toEqual([otro.estudio]);
    expect((await uno.db.select().from(correos)).every((c) => c.estudioId === otro.estudio)).toBe(true);
  });
});

/**
 * Cada consulta a una tabla con estudio tiene que decir de cuál. Si esta prueba falla, falta `delEstudio` en una consulta
 * nueva, o hay que explicar aquí por qué no lo necesita.
 */
it("ninguna consulta se salta el estudio", () => {
  const PERMITIDAS: [archivo: string, trozo: string, motivo: string][] = [
    ["acceso.ts", "// A propósito, de todos los estudios", "cuántos códigos ha recibido una persona en total"],
    ["acceso.ts", "eq(codigosAcceso.hash, hashToken(token))", "el enlace de entrada: su huella es única y dice de quién es"],
    ["acceso.ts", "eq(codigosAcceso.id, ultimo.id)", "el código que se acaba de leer del estudio"],
    ["acceso.ts", "deQuien(estudio)", "filtra por estudio, o por ninguno para quien administra"],
    ["ajustes.ts", "eq(codigosAcceso.id, codigo)", "el código que se acaba de comprobar en el estudio"],
    ["contexto.ts", "select({ estudio: reservas.estudioId })", "de un enlace firmado, para saber de qué estudio es"],
    ["reservas.ts", "eq(clientes.id, r.clienteId)", "el cliente de una reserva ya comprobada: la base de datos obliga a que sea del mismo"],
    ["tareas.ts", "lt(codigosAcceso.creadoEn, hace(1))", "limpieza de toda la web"],
    ["tareas.ts", "lt(sesionesCliente.caducaEn, base.ahora)", "limpieza de toda la web"],
    ["altas.ts", "count(reservas.id)", "solo cuenta cuántas hay, para quien administra"],
    ["route.ts", "eq(portada.version", "la foto es pública y su nombre sale de su contenido"],
  ];
  const TABLAS = "reservas|clientes|tiposSesion|extras|portada|calendarioSimulado|codigosAcceso|historialReserva|descargas|sesionesCliente";
  const archivos = (carpeta: string): string[] =>
    readdirSync(carpeta, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? (f.name === "dev" ? [] : archivos(path.join(carpeta, f.name))) : [path.join(carpeta, f.name)]));
  const sueltas = archivos("src")
    .filter((f) => /\.tsx?$/.test(f) && !f.includes("esquema"))
    .flatMap((f) =>
      readFileSync(f, "utf8")
        .split(/;\r?\n/)
        .filter((s) => new RegExp(`\\.(from|update|delete|leftJoin)\\((${TABLAS})\\)`).test(s))
        .filter((s) => !/delEstudio\(|esta\(ctx, id\)|where\(suya\)|activas\(ctx\)|this\.estudio/.test(s))
        .filter((s) => !PERMITIDAS.some(([archivo, trozo]) => f.endsWith(archivo) && s.includes(trozo)))
        .map((s) => `${f}: ${s.trim().slice(0, 160)}`),
    );
  expect(sueltas).toEqual([]);
});
