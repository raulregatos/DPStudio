import { eq } from "drizzle-orm";
import { DateTime } from "luxon";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/db";
import { baseNueva, PRIMERO } from "./base";
import { ajustes, calendarioSimulado, clientes, correos, entorno, reservas } from "@/db/esquema";
import { cifrar, descifrar } from "@/integraciones/google";
import { ocupados, sincronizar } from "@/servicios/agenda";
import { desconectar, empezarConexion, estadoConexion, terminarConexion } from "@/servicios/conexion";
import { completarAlta, crearTraspaso, entrarConGoogle } from "@/servicios/altas";
import { contextoDe, type Ctx } from "@/servicios/contexto";
import { ejecutar, huecosLibres, restaurarEvento } from "@/servicios/reservas";
import { claveFallosCalendario, ejecutarTareas, PASADAS_PARA_AVISAR } from "@/servicios/tareas";
import { GoogleFalso } from "../google-falso";

const madrid = (iso: string) => DateTime.fromISO(iso, { zone: "Europe/Madrid" }).toJSDate();
const HOY = madrid("2027-01-11T10:00");
const INICIO = madrid("2027-01-21T16:00");
const FIN = madrid("2027-01-21T18:00");

let google: GoogleFalso;
let db: Db;
let ctx: Ctx;
const renovar = async () => (ctx = { ...(await contextoDe(db, PRIMERO)), ahora: HOY });

beforeEach(async () => {
  google = new GoogleFalso();
  vi.stubEnv("GOOGLE_FALSO_URL", await google.abrir());
  vi.stubEnv("GOOGLE_CLIENT_ID", "cliente");
  vi.stubEnv("GOOGLE_CLIENT_SECRET", "secreto");
  vi.spyOn(console, "error").mockImplementation(() => {});
  db = await baseNueva();
  await renovar();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  google.servidor.closeAllConnections();
  google.servidor.close();
});

async function conectar() {
  // La comprobación usa el reloj real; el resto, el de las pruebas.
  await terminarConexion(ctx, "bueno");
  await renovar();
}
async function reserva(estado: "solicitada" | "confirmada" = "confirmada") {
  const [c] = await db.insert(clientes).values({ estudioId: PRIMERO, email: "a@x.test", nombre: "Ana", instagram: "ana", creadoEn: HOY }).returning();
  const [r] = await db
    .insert(reservas)
    .values({
      estudioId: PRIMERO, clienteId: c.id, tipoNombre: "Grabación", descripcion: "Voz", condicionesAceptadas: "-", cancelacionGratisH: 48,
      estado, inicio: INICIO, fin: FIN, finBloqueo: madrid("2027-01-21T18:30"), plazoDesde: HOY,
      venceEn: estado === "solicitada" ? madrid("2027-01-12T10:00") : null, confirmadaEn: estado === "confirmada" ? HOY : null, creadaEn: HOY,
    })
    .returning();
  return r;
}
const horas = async (fecha: string) =>
  (await huecosLibres(ctx, 120)).find((d) => d.fecha === fecha)!.inicios.map((i) =>
    DateTime.fromISO(i, { zone: "Europe/Madrid" }).toFormat("HH:mm"),
  );
const a_las = (d: string, h: string) => ({ dateTime: `${d}T${h}:00+01:00` });

describe("conexión", () => {
  it("pide un permiso duradero, y solo saber cuándo está ocupado y un calendario propio", async () => {
    const { url, estado } = await empezarConexion(ctx);
    const q = new URL(url).searchParams;
    expect(Object.fromEntries(q)).toMatchObject({
      access_type: "offline", prompt: "consent", state: estado, response_type: "code",
      scope: "openid email https://www.googleapis.com/auth/calendar.freebusy https://www.googleapis.com/auth/calendar.app.created",
      login_hint: "productor@ejemplo.test",
      redirect_uri: "http://localhost:3000/panel/calendario/vuelta",
    });
  });

  it("guarda el permiso cifrado y lleva a Google las reservas activas", async () => {
    const r = await reserva();
    await conectar();
    expect(await estadoConexion(ctx)).toEqual({ tipo: "conectado", cuenta: "alex@gmail.test", calendario: "Sesiones · MANTOTHEPLUGG" });
    expect((await db.select().from(ajustes))[0].googlePermiso).not.toContain("permiso");
    expect(google.enPrincipal()).toEqual([]);
    // Las tareas de conexión usan el reloj real, anterior a la sesión.
    expect(google.vivos()).toMatchObject([
      { id: r.id.replaceAll("-", ""), summary: "@ana · Grabación", description: expect.stringContaining(`/panel/reservas/${r.id}`) },
    ]);
  });

  it("no conecta si falta el permiso o el código no vale", async () => {
    await expect(terminarConexion(ctx, "parcial")).rejects.toThrow("Faltan permisos");
    await expect(terminarConexion(ctx, "malo")).rejects.toThrow("invalid_grant");
    expect((await estadoConexion(ctx)).tipo).toBe("prueba");
  });

  it("si cambian las credenciales, falla sin volver al calendario de prueba", async () => {
    await conectar();
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "otro");
    await renovar();
    expect((await estadoConexion(ctx)).tipo).toBe("fallo");
    await expect(huecosLibres(ctx, 120)).rejects.toThrow("Vuelve a conectar");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "");
    await renovar();
    expect(ctx.google).toBe(true);
    await expect(huecosLibres(ctx, 120)).rejects.toThrow("Vuelve a conectar");
  });

  it("al desconectar retira el permiso y vuelve al calendario de prueba", async () => {
    await reserva();
    await conectar();
    await desconectar(ctx);
    await renovar();
    expect(google.permisos.size).toBe(0);
    expect(ctx.google).toBe(false);
    expect(await db.select().from(calendarioSimulado)).toHaveLength(1);
  });

  it("el cifrado detecta cambios", () => {
    const c = { id: "a", secreto: "b" };
    expect(descifrar(c, cifrar(c, "hola"))).toBe("hola");
    expect(descifrar({ ...c, secreto: "x" }, cifrar(c, "hola"))).toBeNull();
    expect(descifrar(c, "basura")).toBeNull();
  });
});

describe("disponibilidad con Google", () => {
  beforeEach(conectar);

  it("los eventos ocupados quitan huecos, con su margen", async () => {
    google.anotar({ summary: "Dentista", start: a_las("2027-01-21", "15:00"), end: a_las("2027-01-21", "17:00") });
    const h = await horas("2027-01-21");
    expect(h).toContain("12:30");
    expect(h).not.toContain("13:00");
    expect(h).toContain("17:30");
  });

  it("no cuentan los disponibles, los cumpleaños ni las invitaciones rechazadas", async () => {
    const tramo = { start: a_las("2027-01-21", "11:00"), end: a_las("2027-01-21", "21:00") };
    const antes = await horas("2027-01-21");
    google.anotar({ ...tramo, transparency: "transparent" });
    google.anotar({ ...tramo, eventType: "birthday" });
    google.anotar({ ...tramo, attendees: [{ self: true, responseStatus: "declined" }] });
    expect(await horas("2027-01-21")).toEqual(antes);
    google.anotar({ ...tramo, attendees: [{ self: true, responseStatus: "tentative" }] });
    expect(await horas("2027-01-21")).toEqual([]);
  });

  it("un evento de todo el día ocupa el día entero en la zona del calendario, y no el siguiente", async () => {
    google.anotar({ summary: "Viaje", start: { date: "2027-01-21" }, end: { date: "2027-01-22" } });
    expect(await horas("2027-01-21")).toEqual([]);
    expect((await horas("2027-01-22"))[0]).toBe("11:00");
  });

  it("lee todas las páginas de su calendario de sesiones, y lo que apunte ahí a mano también quita huecos", async () => {
    google.porPagina = 2;
    const [calendario] = google.calendarios;
    for (let d = 18; d <= 22; d++) google.anotar({ calendario, start: a_las(`2027-01-${d}`, "11:00"), end: a_las(`2027-01-${d}`, "21:00") });
    for (let d = 18; d <= 22; d++) expect(await horas(`2027-01-${d}`)).toEqual([]);
  });

  it("el evento de una reserva que ya no existe cuenta como apuntado a mano", async () => {
    const r = await reserva();
    await sincronizar(ctx, r.id);
    await db.delete(clientes);
    expect(await ocupados(ctx, INICIO, FIN)).toHaveLength(1);
  });
});

describe("reservas en Google", () => {
  beforeEach(conectar);

  it("no duplica el evento y lo actualiza al confirmar", async () => {
    const r = await reserva("solicitada");
    await Promise.all([sincronizar(ctx, r.id), sincronizar(ctx, r.id)]);
    expect(google.vivos()).toMatchObject([{ summary: "PENDIENTE · @ana · Grabación" }]);
    await ejecutar(ctx, r.id, { tipo: "confirmar" });
    expect(google.vivos()).toMatchObject([{ summary: "@ana · Grabación" }]);
  });

  it("borra el evento al rechazar, también si ya no estaba", async () => {
    const r = await reserva("solicitada");
    await sincronizar(ctx, r.id);
    google.eventos.get(r.id.replaceAll("-", ""))!.status = "cancelled";
    await ejecutar(ctx, r.id, { tipo: "rechazar", motivo: null });
    const [f] = await db.select().from(reservas);
    expect(f.calendarioPendiente).toBe(false);
    expect(google.vivos()).toHaveLength(0);
  });

  it.each([true, false])("detecta un evento borrado y lo devuelve a su sitio (Google lo recupera: %s)", async (recupera) => {
    google.recupera = recupera;
    const r = await reserva();
    await sincronizar(ctx, r.id);
    google.eventos.get(r.id.replaceAll("-", ""))!.status = "cancelled";
    await ejecutarTareas(ctx);
    expect((await db.select().from(reservas))[0].desajuste).toBe("borrado");
    await restaurarEvento(ctx, r.id);
    await ejecutarTareas(ctx);
    expect((await db.select().from(reservas))[0].desajuste).toBeNull();
    expect(google.vivos()).toHaveLength(1);
  });

  it("un evento movido se detecta y ocupa también su sitio nuevo", async () => {
    const r = await reserva();
    await sincronizar(ctx, r.id);
    Object.assign(google.eventos.get(r.id.replaceAll("-", ""))!, { start: a_las("2027-01-22", "11:00"), end: a_las("2027-01-22", "21:00") });
    await ejecutarTareas(ctx);
    expect((await db.select().from(reservas))[0].desajuste).toBe("movido");
    expect(await horas("2027-01-22")).toEqual([]);
    expect(await horas("2027-01-21")).not.toContain("16:00");
  });
});

describe("el calendario de sesiones", () => {
  it("si lo borra, se hace otro y vuelven las reservas", async () => {
    await conectar();
    const r = await reserva();
    await sincronizar(ctx, r.id);
    google.calendarios.clear();
    await expect(huecosLibres(ctx, 120)).rejects.toThrow("Falta el calendario");
    await renovar();
    await ejecutarTareas(ctx);
    await renovar();
    expect(google.calendarios.size).toBe(1);
    expect(google.vivos()).toMatchObject([{ summary: "@ana · Grabación" }]);
    expect((await huecosLibres(ctx, 120)).length).toBeGreaterThan(0);
    expect(await db.select().from(correos)).toEqual([]);
  });

  it("al volver a conectar la misma cuenta, sigue con el mismo", async () => {
    await conectar();
    await conectar();
    expect(google.calendarios.size).toBe(1);
  });

  it("quien conectó con los permisos de antes tiene que volver a conectar, y sus sesiones cambian de sitio", async () => {
    const r = await reserva();
    google.permisos.add("permiso-antiguo");
    await db.update(ajustes).set({ googlePermiso: cifrar({ id: "cliente", secreto: "secreto" }, "permiso-antiguo") });
    google.anotar({
      id: r.id.replaceAll("-", ""), summary: "Ana · Grabación", start: { dateTime: INICIO.toISOString() }, end: { dateTime: FIN.toISOString() },
      extendedProperties: { private: { reservaId: r.id } },
    });
    google.anotar({ summary: "Dentista", start: a_las("2027-01-22", "12:00"), end: a_las("2027-01-22", "13:00") });
    await renovar();
    expect((await estadoConexion(ctx)).tipo).toBe("renovar");
    await expect(huecosLibres(ctx, 120)).rejects.toThrow("Vuelve a conectar");
    await conectar();
    expect(google.enPrincipal()).toMatchObject([{ summary: "Dentista" }]);
    expect(google.vivos()).toMatchObject([{ summary: "@ana · Grabación" }]);
  });

  it("al traspasar el estudio, las sesiones salen del calendario de quien lo tenía", async () => {
    await conectar();
    const r = await reserva();
    await sincronizar(ctx, r.id);
    expect(google.vivos()).toHaveLength(1);
    const token = (await crearTraspaso(ctx, PRIMERO)).split("/alta/")[1];
    const alta = await entrarConGoogle(ctx, { id: "g-2", email: "dos@gmail.test" }, token);
    const d = new FormData();
    d.set("acepto", "on");
    await completarAlta(ctx, "alta" in alta ? alta.alta : "", d);
    expect(google.vivos()).toEqual([]);
    expect(google.permisos.size).toBe(0);
    // Y al conectar el suyo, vuelven.
    await renovar();
    await conectar();
    expect(google.calendarios.size).toBe(2);
    expect(google.vivos()).toMatchObject([{ summary: "@ana · Grabación" }]);
  });

  it("si Google no dice cuándo está ocupado, no se ofrece nada", async () => {
    await conectar();
    const real = globalThis.fetch;
    vi.stubGlobal("fetch", async (u: string, o: RequestInit) =>
      u.endsWith("/freeBusy") ? Response.json({ calendars: { primary: { errors: [{ reason: "notFound" }], busy: [] } } }) : real(u, o),
    );
    await expect(huecosLibres(ctx, 120)).rejects.toThrow("No hay conexión");
    vi.unstubAllGlobals();
  });
});

describe("fallos de Google", () => {
  beforeEach(conectar);

  it("si se cae, no se ofrecen huecos, se guarda lo pendiente y se recupera solo", async () => {
    const r = await reserva("solicitada");
    google.caido = true;
    await expect(huecosLibres(ctx, 120)).rejects.toThrow("No hay conexión");
    await ejecutar(ctx, r.id, { tipo: "rechazar", motivo: null });
    expect((await db.select().from(reservas))[0].calendarioPendiente).toBe(true);
    google.caido = false;
    await ejecutarTareas(ctx);
    expect((await db.select().from(reservas))[0].calendarioPendiente).toBe(false);
  });

  it("un tropiezo suelto se reintenta y no se nota", async () => {
    for (const codigo of [500, 503, 429]) {
      google.fallos = [codigo];
      expect((await horas("2027-01-21")).length, String(codigo)).toBeGreaterThan(0);
    }
  });

  it("si Google falla un rato, avisa al productor a la tercera pasada seguida, no a la primera", async () => {
    const avisos = async () => (await db.select().from(correos)).filter((m) => m.asunto === "Tu calendario no está conectado");
    const cuenta = async () => (await db.select().from(entorno).where(eq(entorno.clave, claveFallosCalendario(PRIMERO))))[0]?.valor;
    google.caido = true;
    for (let i = 1; i < PASADAS_PARA_AVISAR; i++) await ejecutarTareas(ctx);
    expect(await avisos()).toHaveLength(0);
    // Vuelve antes de la tercera: se olvida la cuenta.
    google.caido = false;
    await ejecutarTareas(ctx);
    expect(await cuenta()).toBeUndefined();
    google.caido = true;
    for (let i = 1; i < PASADAS_PARA_AVISAR; i++) await ejecutarTareas(ctx);
    expect(await avisos()).toHaveLength(0);
    await ejecutarTareas(ctx);
    expect(await avisos()).toHaveLength(1);
  });

  it("renueva la clave si Google la anula antes de tiempo", async () => {
    google.claves.clear();
    expect((await horas("2027-01-21")).length).toBeGreaterThan(0);
  });

  it("si se retira el permiso, pide volver a conectar y avisa al productor una vez", async () => {
    google.permisos.clear();
    google.claves.clear();
    await expect(huecosLibres(ctx, 120)).rejects.toThrow("Vuelve a conectar");
    await ejecutarTareas(ctx);
    await ejecutarTareas(ctx);
    expect((await db.select().from(correos)).map((m) => m.asunto)).toEqual(["Tu calendario no está conectado"]);
    await conectar();
    expect((await estadoConexion(ctx)).tipo).toBe("conectado");
  });
});
