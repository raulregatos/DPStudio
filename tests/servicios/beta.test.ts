import { eq } from "drizzle-orm";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Db } from "@/db";
import { ajustes, correos, entorno } from "@/db/esquema";
import { CalendarioNoDisponible } from "@/integraciones/calendario";
import { CorreoGmailApi } from "@/integraciones/correo";
import { cifrar } from "@/integraciones/google";
import { desconectar, estadoConexion } from "@/servicios/conexion";
import { contextoDe, crearBase, esPrototipo } from "@/servicios/contexto";
import { huecosLibres } from "@/servicios/reservas";
import { ejecutarTareas } from "@/servicios/tareas";
import { baseNueva, PRIMERO } from "./base";

const COMPLETO = {
  NODE_ENV: "production", BETA: "1", DATABASE_URL: "postgres://localhost/x", EMAIL_ADMIN: "admin@x.test",
  GOOGLE_CLIENT_ID: "i", GOOGLE_CLIENT_SECRET: "s", GMAIL_USUARIO: "estudio@gmail.test", GMAIL_PERMISO: "p",
};
let db: Db;

beforeEach(async () => {
  db = await baseNueva();
  for (const [clave, valor] of Object.entries(COMPLETO)) vi.stubEnv(clave, valor);
});
afterEach(() => vi.unstubAllEnvs());

it("los avisos de versión de prueba solo salen al enseñarla desde este equipo", () => {
  expect(esPrototipo()).toBe(false); // Los clientes de la web publicada no los ven.
  vi.stubEnv("BETA", "");
  vi.stubEnv("PROTOTIPO", "1");
  expect(esPrototipo()).toBe(true);
});

it("sin calendario conectado no ofrece huecos ni manda avisos, y el panel invita a conectarlo", async () => {
  const ctx = await contextoDe(db, PRIMERO);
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
  const conectar = () => db.update(ajustes).set({ googlePermiso: cifrar({ id: "i", secreto: "s" }, "permiso") });
  await conectar();
  await desconectar(await contextoDe(db, PRIMERO));
  expect((await db.select().from(ajustes))[0].googlePermiso).toBeNull();
  expect(llamadas.filter((u) => u.includes("revoke"))).toHaveLength(0);
  // Con los emails en otro proyecto de Google, sí se puede retirar.
  vi.stubEnv("GMAIL_CLIENT_ID", "i2");
  vi.stubEnv("GMAIL_CLIENT_SECRET", "s2");
  await conectar();
  await desconectar(await contextoDe(db, PRIMERO));
  expect(llamadas.filter((u) => u.includes("revoke"))).toHaveLength(1);
  vi.unstubAllGlobals();
});

it("no hace caso del reloj de pruebas", async () => {
  await db.insert(entorno).values({ clave: "reloj_desfase_ms", valor: "999999999" });
  expect(Math.abs((await contextoDe(db, PRIMERO)).ahora.getTime() - Date.now())).toBeLessThan(5000);
  await db.delete(entorno).where(eq(entorno.clave, "reloj_desfase_ms"));
});

it("si falta una variable, no abre y dice cuál", async () => {
  vi.stubEnv("GMAIL_PERMISO", " ");
  await expect(crearBase()).rejects.toThrow("Faltan variables en el servidor: GMAIL_PERMISO.");
});

it("publicada sin BETA no abre los datos de nadie", async () => {
  vi.stubEnv("BETA", "");
  await expect(crearBase()).rejects.toThrow("BETA=1");
});
