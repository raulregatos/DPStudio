import { eq } from "drizzle-orm";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Db } from "@/db";
import { correos, entorno } from "@/db/esquema";
import { CalendarioNoDisponible } from "@/integraciones/calendario";
import { CorreoGmailApi } from "@/integraciones/correo";
import { cifrar } from "@/integraciones/google";
import { desconectar, estadoConexion } from "@/servicios/conexion";
import { contextoDe, crearContexto } from "@/servicios/contexto";
import { huecosLibres } from "@/servicios/reservas";
import { ejecutarTareas } from "@/servicios/tareas";
import { baseNueva } from "./base";

const COMPLETO = {
  NODE_ENV: "production", BETA: "1", DATABASE_URL: "postgres://localhost/x", EMAIL_PRODUCTOR: "manto@x.test",
  GOOGLE_CLIENT_ID: "i", GOOGLE_CLIENT_SECRET: "s", GMAIL_USUARIO: "estudio@gmail.test", GMAIL_PERMISO: "p",
};
let db: Db;

beforeEach(async () => {
  db = await baseNueva();
  for (const [clave, valor] of Object.entries(COMPLETO)) vi.stubEnv(clave, valor);
});
afterEach(() => vi.unstubAllEnvs());

it("sin calendario conectado no ofrece huecos ni manda avisos, y el panel invita a conectarlo", async () => {
  const ctx = await contextoDe(db);
  expect(ctx.correo).toBeInstanceOf(CorreoGmailApi);
  await expect(huecosLibres(ctx, 120)).rejects.toBeInstanceOf(CalendarioNoDisponible);
  await ejecutarTareas(ctx);
  expect(await db.select().from(correos)).toHaveLength(0);
  expect((await estadoConexion(ctx)).tipo).toBe("prueba");
});

it("desconectar el calendario no anula el permiso de los emails, que puede ser de la misma cuenta", async () => {
  const llamadas: string[] = [];
  vi.stubGlobal("fetch", async (url: string) => {
    llamadas.push(String(url));
    return Response.json({});
  });
  await db.insert(entorno).values({ clave: "google_permiso", valor: cifrar({ id: "i", secreto: "s" }, "permiso") });
  await desconectar(await contextoDe(db));
  vi.unstubAllGlobals();
  expect(await db.select().from(entorno).where(eq(entorno.clave, "google_permiso"))).toHaveLength(0);
  expect(llamadas.filter((u) => u.includes("revoke"))).toHaveLength(0);
});

it("no hace caso del reloj de pruebas", async () => {
  await db.insert(entorno).values({ clave: "reloj_desfase_ms", valor: "999999999" });
  expect(Math.abs((await contextoDe(db)).ahora.getTime() - Date.now())).toBeLessThan(5000);
  await db.delete(entorno).where(eq(entorno.clave, "reloj_desfase_ms"));
});

it("si falta una variable, no abre y dice cuál", async () => {
  vi.stubEnv("GMAIL_PERMISO", " ");
  await expect(crearContexto()).rejects.toThrow("Faltan variables en el servidor: GMAIL_PERMISO.");
});

it("publicada sin BETA no abre los datos de nadie", async () => {
  vi.stubEnv("BETA", "");
  await expect(crearContexto()).rejects.toThrow("BETA=1");
});
