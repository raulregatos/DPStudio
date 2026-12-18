import { eq } from "drizzle-orm";
import { DateTime } from "luxon";
import { beforeEach, describe, expect, it } from "vitest";
import { esSolape } from "@/db";
import { baseNueva, PRIMERO } from "./base";
import { claveCaido } from "@/integraciones/calendario";
import { ajustes, calendarioSimulado, clientes, correos, entorno, historialReserva, reservas, tiposSesion } from "@/db/esquema";
import { sumarHoras } from "@/dominio/plazos";
import { REGLAS_INICIALES } from "@/dominio/tipos";
import { entrar, pedirCodigo, pedirEnlace, rutaSegura, salir, leerSesion } from "@/servicios/acceso";
import { leerTokenReserva, tokenReserva } from "@/servicios/claves";
import { contextoDe, type Ctx } from "@/servicios/contexto";
import { solicitudCompleta } from "@/servicios/formularios";
import { ejecutar, huecosLibres, leerReserva, recrear, solicitar, antecedentes, restaurarEvento } from "@/servicios/reservas";
import { ejecutarTareas } from "@/servicios/tareas";

const madrid = (iso: string) => DateTime.fromISO(iso, { zone: "Europe/Madrid" }).toJSDate();
const HOY = madrid("2027-01-11T10:00"); // lunes
const JUEVES_16 = madrid("2027-01-21T16:00");

let base: Ctx;
const en = (ahora: Date): Ctx => ({ ...base, ahora });
const tras = (h: number) => en(sumarHoras(HOY, h));

beforeEach(async () => {
  base = { ...(await contextoDe(await baseNueva(), PRIMERO)), ahora: HOY };
});

async function codigoPara(ctx: Ctx, email: string) {
  await pedirCodigo(ctx, email);
  const todos = await ctx.db.select().from(correos).where(eq(correos.para, email));
  return todos.filter((m) => m.clave.startsWith("codigo:")).at(-1)!.asunto.slice(0, 6);
}
async function pedir(ctx: Ctx, email: string, inicio = JUEVES_16, extra: { codigo?: string; minutos?: number } = {}) {
  const [tipo] = await ctx.db.select().from(tiposSesion);
  return solicitar(ctx, {
    tipoSesionId: tipo.id, inicio, minutos: 180, nombre: "Ana", instagram: "ana.canta", email,
    descripcion: "Dos temas {limite}", codigo: extra.codigo ?? (await codigoPara(ctx, email)), ...(extra.minutos && { minutos: extra.minutos }),
  });
}
const asuntos = async (para: string) =>
  (await base.db.select().from(correos).where(eq(correos.para, para))).map((m) => m.asunto);
const leer = async (id: string) => (await leerReserva(base, id))!.reserva;
const PROD = "productor@ejemplo.test";

describe("solicitud", () => {
  it("bloquea el hueco, lo lleva al calendario y avisa a los dos", async () => {
    const r = await pedir(base, "ana@x.test");
    const [ev] = await base.db.select().from(calendarioSimulado);
    expect(ev).toMatchObject({ reservaId: r.id, firme: false, titulo: "PENDIENTE · @ana.canta · " + r.tipoNombre });
    expect(await asuntos("ana@x.test")).toContain("Solicitud enviada, pendiente de confirmar");
    expect(await asuntos(PROD)).toEqual(["Ana pide sesión el jueves 21 de enero, 16:00-19:00"]);
    const dia = (await huecosLibres(base, 120)).find((d) => d.fecha === "2027-01-21")!;
    const h = dia.inicios.map((i) => DateTime.fromISO(i, { zone: "Europe/Madrid" }).toFormat("HH:mm"));
    expect(h.at(-1)).toBe("13:30");
    // El cliente ve que está ocupado, pero no con qué ni con quién.
    expect(dia.ocupados).toEqual([[r.inicio.toISOString(), r.fin.toISOString()]]);
    expect(Object.keys(dia).sort()).toEqual(["desde", "fecha", "inicios", "ocupados"]);
  });

  it("no interpreta lo que el cliente escribe entre llaves", async () => {
    await pedir(base, "ana@x.test");
    const [m] = await base.db.select().from(correos).where(eq(correos.para, PROD));
    expect(m.cuerpo).toContain("«Dos temas {limite}»");
  });

  it("dos clientes a la vez: solo entra uno y el otro conserva su código", async () => {
    const [a, b] = [await codigoPara(base, "a@x.test"), await codigoPara(base, "b@x.test")];
    const res = await Promise.allSettled([
      pedir(base, "a@x.test", JUEVES_16, { codigo: a }),
      pedir(base, "b@x.test", JUEVES_16, { codigo: b }),
    ]);
    expect(res.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(await base.db.select().from(reservas)).toHaveLength(1);
    const perdedor = res[0].status === "rejected" ? "a@x.test" : "b@x.test";
    await expect(pedir(base, perdedor, madrid("2027-01-22T16:00"))).resolves.toBeTruthy();
  });

  it("la base de datos impide el solape y el margen aunque falle el código", async () => {
    const r = await pedir(base, "a@x.test");
    const { id, ...copia } = r;
    void id;
    const poner = (h: number) =>
      base.db.insert(reservas).values({
        ...copia, inicio: sumarHoras(r.inicio, h), fin: sumarHoras(r.fin, h), finBloqueo: sumarHoras(r.finBloqueo, h),
      });
    const error = await poner(3).then(() => null, (e) => e);
    expect(esSolape(error)).toBe(true);
    await expect(poner(3.5)).resolves.toBeTruthy();
  });

  it("solo admite una solicitud pendiente por cliente", async () => {
    await pedir(base, "a@x.test");
    await expect(pedir(base, "a@x.test", madrid("2027-01-22T16:00"))).rejects.toThrow("Ya tienes una solicitud");
  });

  it("rechaza horas que no se ofrecen y eventos apuntados a mano", async () => {
    await expect(pedir(base, "a@x.test", madrid("2027-01-21T23:00"))).rejects.toThrow("acaba de ocuparse");
    await base.db.insert(calendarioSimulado).values({ estudioId: PRIMERO, titulo: "Dentista", inicio: JUEVES_16, fin: sumarHoras(JUEVES_16, 1) });
    await expect(pedir(base, "a@x.test")).rejects.toThrow("acaba de ocuparse");
  });

  it("el código caduca, se agota a los cinco intentos y no sirve dos veces", async () => {
    const codigo = await codigoPara(base, "a@x.test");
    const malo = codigo === "000000" ? "111111" : "000000";
    const intento = (c: string, ctx = base) => solicitarCon(ctx, "a@x.test", c);
    await expect(intento(codigo, tras(0.3))).rejects.toThrow("caducado");
    for (let i = 0; i < 5; i++) await expect(intento(malo)).rejects.toThrow("no es correcto");
    await expect(intento(codigo)).rejects.toThrow("Demasiados intentos");
    const otro = await codigoPara(base, "b@x.test");
    await solicitarCon(base, "b@x.test", otro);
    await expect(solicitarCon(base, "b@x.test", otro)).rejects.toThrow("caducado");
  });

  it("limita los códigos por email", async () => {
    for (let i = 0; i < 5; i++) await pedirCodigo(base, "a@x.test");
    await expect(pedirCodigo(base, "a@x.test")).rejects.toThrow("demasiados códigos");
    await expect(pedirCodigo(tras(1.1), "a@x.test")).resolves.toBeUndefined();
  });

  it("sin calendario no se aceptan solicitudes, y se avisa una vez al día", async () => {
    await base.db.insert(entorno).values({ clave: claveCaido(PRIMERO), valor: "1" });
    await expect(huecosLibres(base, 120)).rejects.toThrow("calendario");
    await expect(pedir(base, "a@x.test")).rejects.toThrow("calendario");
    await ejecutarTareas(base);
    await ejecutarTareas(base);
    expect(await asuntos(PROD)).toEqual(["Tu calendario no está conectado"]);
  });
});

async function solicitarCon(ctx: Ctx, email: string, codigo: string) {
  const [tipo] = await ctx.db.select().from(tiposSesion);
  return solicitar(ctx, {
    tipoSesionId: tipo.id, inicio: JUEVES_16, minutos: 180, nombre: "Ana", instagram: "ana", email,
    descripcion: "Voz", codigo,
  });
}

it("sin mensaje del cliente, el aviso no deja unas comillas vacías", async () => {
  const email = "sin@x.test";
  const [tipo] = await base.db.select().from(tiposSesion);
  const datos = solicitudCompleta.parse({
    nombre: "Ana", instagram: "@ana", email, descripcion: "  ", tipoSesionId: tipo.id,
    inicio: JUEVES_16.toISOString(), minutos: 180, codigo: await codigoPara(base, email),
  });
  await solicitar(base, datos);
  const [aviso] = (await base.db.select().from(correos).where(eq(correos.para, PROD))).filter((m) => m.asunto.startsWith("Ana pide"));
  expect(aviso.cuerpo).toMatch(/^Grabación, @ana\n\nResponde antes/);
});

describe("respuesta del productor", () => {
  it("confirmar deja el evento firme", async () => {
    const r = await pedir(base, "a@x.test");
    await ejecutar(tras(1), r.id, { tipo: "confirmar" });
    expect((await base.db.select().from(calendarioSimulado))[0]).toMatchObject({ firme: true });
    expect(await asuntos("a@x.test")).toContain("Sesión confirmada el jueves 21 de enero");
  });

  it("una acción fuera de plazo se rechaza y libera el hueco aunque la tarea no haya pasado", async () => {
    const r = await pedir(base, "a@x.test");
    await expect(ejecutar(tras(25), r.id, { tipo: "confirmar" })).rejects.toThrow("plazo ha vencido");
    expect(await leer(r.id)).toMatchObject({ estado: "caducada", calendarioPendiente: false });
    expect(await base.db.select().from(calendarioSimulado)).toHaveLength(0);
  });

  it("confirmar dos veces a la vez solo avisa una", async () => {
    const r = await pedir(base, "a@x.test");
    const res = await Promise.allSettled([1, 2].map(() => ejecutar(tras(1), r.id, { tipo: "confirmar" })));
    expect(res.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect((await asuntos("a@x.test")).filter((a) => a.startsWith("Sesión confirmada"))).toHaveLength(1);
  });

  it("avisa si hay otro evento a esa hora antes de confirmar", async () => {
    const r = await pedir(base, "a@x.test");
    await base.db.insert(calendarioSimulado).values({ estudioId: PRIMERO, titulo: "Dentista", inicio: JUEVES_16, fin: sumarHoras(JUEVES_16, 1) });
    await expect(ejecutar(tras(1), r.id, { tipo: "confirmar" })).rejects.toThrow("Ya tienes algo en tu calendario");
    await expect(ejecutar(tras(1), r.id, { tipo: "confirmar" }, { conflictoVisto: true })).resolves.toBeTruthy();
  });

  it("proponer otra hora libera la anterior y respeta lo ocupado", async () => {
    const a = await pedir(base, "a@x.test");
    const b = await pedir(base, "b@x.test", madrid("2027-01-22T16:00"));
    const a_las = (inicio: Date) => ({ tipo: "proponer" as const, inicio, fin: sumarHoras(inicio, 3), senal: null });
    await expect(ejecutar(tras(1), a.id, a_las(b.inicio))).rejects.toThrow("Ya tienes algo");
    await ejecutar(tras(1), a.id, a_las(madrid("2027-01-23T16:00")));
    await expect(pedir(tras(1), "c@x.test")).resolves.toBeTruthy();
    await ejecutar(tras(2), a.id, { tipo: "aceptar_propuesta" });
    expect((await leer(a.id)).estado).toBe("confirmada");
  });

  it("al aceptar otra hora se vuelve a mirar el calendario: si el productor ya tiene algo, no se confirma", async () => {
    const r = await pedir(base, "a@x.test");
    const otra = madrid("2027-01-22T16:00");
    await ejecutar(tras(1), r.id, { tipo: "proponer", inicio: otra, fin: sumarHoras(otra, 3), senal: null });
    const [dentista] = await base.db
      .insert(calendarioSimulado)
      .values({ estudioId: PRIMERO, titulo: "Dentista", inicio: sumarHoras(otra, 1), fin: sumarHoras(otra, 2) })
      .returning();
    await expect(ejecutar(tras(2), r.id, { tipo: "aceptar_propuesta" })).rejects.toThrow("Esa hora ya no está libre");
    expect(await leer(r.id)).toMatchObject({ estado: "solicitada", propuestaPendiente: true });
    await base.db.delete(calendarioSimulado).where(eq(calendarioSimulado.id, dentista.id));
    await ejecutar(tras(2), r.id, { tipo: "aceptar_propuesta" });
    expect((await leer(r.id)).estado).toBe("confirmada");
  });

  it("confirmar y cancelar a la vez: acaba cancelada, con cada paso en su historia", async () => {
    const r = await pedir(base, "a@x.test");
    const res = await Promise.allSettled([
      ejecutar(tras(1), r.id, { tipo: "confirmar" }),
      ejecutar(tras(1), r.id, { tipo: "cancelar", por: "cliente", motivo: null }),
    ]);
    expect(await leer(r.id)).toMatchObject({ estado: "cancelada", canceladaPor: "cliente" });
    const pasos = await base.db.select().from(historialReserva).where(eq(historialReserva.reservaId, r.id));
    // La solicitud y cada acción que salió bien. Si se canceló primero, confirmar falla.
    expect(pasos).toHaveLength(1 + res.filter((x) => x.status === "fulfilled").length);
    expect(await base.db.select().from(calendarioSimulado)).toHaveLength(0);
  });

  it("el calendario y los emails van después de responder, y lo necesario ya está guardado", async () => {
    const pendientes: (() => Promise<void>)[] = [];
    const ctx: Ctx = { ...base, segundoPlano: async (tarea) => void pendientes.push(tarea) };
    const r = await pedir(ctx, "a@x.test");
    expect(pendientes).toHaveLength(1);
    expect(await base.db.select().from(calendarioSimulado)).toHaveLength(0);
    const sinSalir = async () =>
      (await base.db.select().from(correos).where(eq(correos.reservaId, r.id))).filter((m) => m.enviadoEn === null).length;
    expect(await sinSalir()).toBe(2);
    await pendientes[0]();
    expect(await base.db.select().from(calendarioSimulado)).toHaveLength(1);
    expect(await sinSalir()).toBe(0);
  });
});

describe("tarea periódica", () => {
  it("se puede repetir sin duplicar avisos", async () => {
    const r = await pedir(base, "a@x.test");
    for (const h of [12, 12, 13]) await ejecutarTareas(tras(h));
    await Promise.all([ejecutarTareas(tras(24)), ejecutarTareas(tras(24))]);
    await ejecutarTareas(tras(25));
    expect((await leer(r.id)).estado).toBe("caducada");
    expect((await asuntos("a@x.test")).filter((a) => a.includes("ha caducado"))).toHaveLength(1);
    expect(await asuntos(PROD)).toHaveLength(1); // Solo la solicitud.
  });

  it("al productor solo le escriben la solicitud y la cancelación del cliente", async () => {
    const r = await pedir(base, "a@x.test");
    await ejecutar(tras(1), r.id, { tipo: "confirmar" });
    expect(await asuntos(PROD)).toHaveLength(1);
    const antes = await asuntos("a@x.test");
    await ejecutar(tras(2), r.id, { tipo: "cancelar", por: "cliente", motivo: null });
    expect(await asuntos("a@x.test")).toEqual(antes);
    expect((await asuntos(PROD)).at(-1)).toMatch(/^Cancelada la sesión de Ana/);

    const otra = await pedir(tras(3), "b@x.test");
    const suyos = (await asuntos(PROD)).length;
    await ejecutar(tras(4), otra.id, { tipo: "cancelar", por: "productor", motivo: null });
    expect(await asuntos(PROD)).toHaveLength(suyos);
    expect((await asuntos("b@x.test")).at(-1)).toMatch(/^Cancelada la sesión/);
  });

  it("recuerda y cierra la sesión", async () => {
    const r = await pedir(base, "a@x.test");
    await ejecutar(tras(1), r.id, { tipo: "confirmar" });
    await ejecutarTareas(en(sumarHoras(r.inicio, -72)));
    expect(await asuntos("a@x.test")).toContain("¿Sigue en pie la sesión del jueves?");
    await ejecutarTareas(en(r.fin));
    await ejecutar(en(r.fin), r.id, { tipo: "no_presentado" });
    expect((await antecedentes(en(r.fin), [r.clienteId], 12))(r.clienteId)).toEqual({ realizadas: 0, ausencias: 1, tardias: 0 });
  });

  it("detecta que el productor ha movido o borrado el evento, sin cancelar nada", async () => {
    const r = await pedir(base, "a@x.test");
    await ejecutarTareas(tras(1));
    expect((await leer(r.id)).desajuste).toBeNull();
    await base.db.delete(calendarioSimulado);
    await ejecutarTareas(tras(1));
    await ejecutarTareas(tras(2));
    expect(await leer(r.id)).toMatchObject({ desajuste: "borrado", estado: "solicitada" });
    expect(await asuntos(PROD)).toHaveLength(1); // Solo la solicitud: lo ha cambiado él.
    await restaurarEvento(tras(2), r.id);
    await ejecutarTareas(tras(2));
    expect((await leer(r.id)).desajuste).toBeNull();
    expect(await base.db.select().from(calendarioSimulado)).toHaveLength(1);
  });

  it("recupera el calendario cuando vuelve la conexión", async () => {
    const r = await pedir(base, "a@x.test");
    await base.db.insert(entorno).values({ clave: claveCaido(PRIMERO), valor: "1" });
    await ejecutar(tras(1), r.id, { tipo: "rechazar", motivo: null });
    expect((await leer(r.id)).calendarioPendiente).toBe(true);
    await base.db.delete(entorno).where(eq(entorno.clave, claveCaido(PRIMERO)));
    await ejecutarTareas(tras(1));
    expect(await base.db.select().from(calendarioSimulado)).toHaveLength(0);
  });

  it("borra a los clientes pasado el periodo de conservación", async () => {
    await pedir(base, "a@x.test");
    await ejecutarTareas(tras(24 * 300));
    expect(await base.db.select().from(clientes)).toHaveLength(1);
    await ejecutarTareas(tras(24 * 400));
    expect(await base.db.select().from(clientes)).toHaveLength(0);
  });
});

describe("con poca antelación", () => {
  it.each([1, 2, 3, 6])("se puede pedir para dentro de %s h, y una vez confirmada el cliente ya no cancela", async (h) => {
    const reglas = { ...REGLAS_INICIALES, antelacionMinH: h };
    const ahora = madrid("2027-01-21T11:00");
    const ctx = en(ahora);
    await expect(pedir(ctx, "antes@x.test", sumarHoras(ahora, h), { minutos: 120 })).rejects.toThrow("ocuparse");
    await base.db.update(ajustes).set({ reglas });
    const r = await pedir(ctx, "a@x.test", sumarHoras(ahora, h), { minutos: 120 });
    expect(r.venceEn).toEqual(sumarHoras(ahora, h / 2));
    await ejecutarTareas(en(sumarHoras(ahora, h / 4)));
    expect((await leer(r.id)).estado).toBe("solicitada");
    const luego = en(sumarHoras(ahora, h / 3));
    await ejecutar(luego, r.id, { tipo: "confirmar" });
    const [m] = (await base.db.select().from(correos).where(eq(correos.para, "a@x.test"))).filter((x) => x.asunto.startsWith("Sesión confirmada"));
    expect(m.cuerpo).toContain("ya no se puede cancelar desde la web. Si te surge algo, escribe a Álex por Instagram.");
    await expect(ejecutar(luego, r.id, { tipo: "cancelar", por: "cliente", motivo: null })).rejects.toThrow("Ya no se puede cancelar");
    await ejecutar(luego, r.id, { tipo: "cancelar", por: "productor", motivo: null, aPeticion: true });
    expect(await leer(r.id)).toMatchObject({ estado: "cancelada", canceladaPor: "cliente", tardia: true });
  });

  it("la señal también cabe", async () => {
    const ahora = madrid("2027-01-21T11:00");
    await base.db.update(ajustes).set({ reglas: { ...REGLAS_INICIALES, antelacionMinH: 2 } });
    const r = await pedir(en(ahora), "a@x.test", sumarHoras(ahora, 2), { minutos: 120 });
    await ejecutar(en(ahora), r.id, { tipo: "pedir_senal", importe: 2000 });
    expect((await leer(r.id)).venceEn).toEqual(sumarHoras(ahora, 1));
    await ejecutar(en(sumarHoras(ahora, 0.5)), r.id, { tipo: "he_pagado" });
    expect((await leer(r.id)).venceEn).toEqual(sumarHoras(ahora, 1.25));
    await ejecutar(en(sumarHoras(ahora, 1)), r.id, { tipo: "senal_recibida" });
    expect((await leer(r.id)).estado).toBe("confirmada");
  });
});

describe("señal", () => {
  it("pago tardío: se recupera la reserva si el hueco sigue libre", async () => {
    const r = await pedir(base, "a@x.test");
    await ejecutar(tras(1), r.id, { tipo: "pedir_senal", importe: 3000 });
    await ejecutarTareas(tras(26));
    expect(await leer(r.id)).toMatchObject({ estado: "caducada", causa: "senal_vencida" });
    const nueva = await recrear(tras(27), r.id);
    expect(nueva).toMatchObject({ estado: "confirmada", senalImporte: 3000 });
    await expect(recrear(tras(27), r.id)).rejects.toThrow("ya está ocupado");
  });
});

describe("acceso", () => {
  const enlace = async (email = PROD, siguiente = "/panel") => {
    await pedirEnlace(base, email, siguiente);
    const ms = await base.db.select().from(correos).where(eq(correos.asunto, "Tu enlace para entrar"));
    return ms.at(-1) ? new URL(ms.at(-1)!.botones[0].url) : null;
  };
  it("el enlace sirve una vez y solo para el productor", async () => {
    expect(await enlace("intruso@x.test")).toBeNull();
    const token = (await enlace())!.searchParams.get("token")!;
    const sesion = await entrar(base, token);
    expect(await leerSesion(base, sesion)).toEqual({ estudio: PRIMERO, admin: false });
    expect(await leerSesion(base, "otra")).toBeNull();
    expect(await leerSesion(tras(24 * 91), sesion)).toBeNull();
    await expect(entrar(base, token)).rejects.toThrow("ya se ha usado");
    await salir(base, sesion);
    expect(await leerSesion(base, sesion)).toBeNull();
  });
  it("el enlace caduca", async () => {
    const token = (await enlace())!.searchParams.get("token")!;
    await expect(entrar(tras(1), token)).rejects.toThrow("caducado");
  });
  it("no redirige fuera del panel", () => {
    expect(rutaSegura("/panel/reservas/abc-1")).toBe("/panel/reservas/abc-1");
    for (const r of ["//mal.test", "/panel//mal.test", "https://mal.test", "/panelx", "/panel/../dev", null])
      expect(rutaSegura(r)).toBe("/panel");
  });
  it("un enlace de cliente manipulado no abre nada", async () => {
    const r = await pedir(base, "a@x.test");
    const t = tokenReserva(base.secreto, r.id, "reserva");
    expect(leerTokenReserva(base.secreto, t, "reserva")).toBe(r.id);
    const otro = "00000000-0000-4000-8000-000000000000";
    for (const malo of [r.id, `${r.id}.`, `${otro}.${t.split(".")[1]}`, `${t}x`, `${t}.a`, ""])
      expect(leerTokenReserva(base.secreto, malo, "reserva")).toBeNull();
  });
});

it("la nota del productor va en el email de confirmación, y sin nota no queda un hueco", async () => {
  const confirmacion = async (email: string) => {
    const r = await pedir(base, email);
    await ejecutar(base, r.id, { tipo: "confirmar" });
    const enviados = await base.db.select().from(correos).where(eq(correos.para, email));
    await ejecutar(base, r.id, { tipo: "cancelar", por: "productor", motivo: null });
    return enviados.find((c) => c.asunto.startsWith("Sesión confirmada"))!.cuerpo;
  };
  expect(await confirmacion("a@x.test")).not.toContain("\n\n\n");
  await base.db.update(ajustes).set({ notaConfirmacion: "Trae auriculares." });
  expect(await confirmacion("b@x.test")).toContain("\n\nTrae auriculares.\n\nSi no puedes venir");
});
