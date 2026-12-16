import { eq } from "drizzle-orm";
import { beforeEach, expect, it, vi } from "vitest";
import type { Db } from "@/db";
import { entorno } from "@/db/esquema";
import { enTurno } from "@/servicios/tareas";
import { baseNueva } from "./base";

let db: Db;
beforeEach(async () => {
  db = await baseNueva();
});
const turno = () => db.select().from(entorno).where(eq(entorno.clave, "turno_tarea_periodica"));
const lenta = () => new Promise<void>((ok) => setTimeout(ok, 50));

it("con dos servidores a la vez, solo uno pasa la tarea", async () => {
  let acabar!: () => void;
  const primera = enTurno({ db }, () => new Promise<void>((ok) => (acabar = ok)));
  await vi.waitFor(async () => {
    expect(await turno()).toHaveLength(1);
    expect(acabar).toBeDefined();
  });
  // La otra llega mientras la primera sigue.
  expect(await enTurno({ db }, lenta)).toBe(false);
  acabar();
  expect(await primera).toBe(true);
  // Al acabar suelta el turno, y la siguiente pasada puede empezar.
  expect(await turno()).toEqual([]);
  expect(await enTurno({ db }, lenta)).toBe(true);
});

it("si el servidor se cae a medias, el turno caduca solo", async () => {
  await db.insert(entorno).values({ clave: "turno_tarea_periodica", valor: String(Date.now() + 60_000) });
  expect(await enTurno({ db }, lenta)).toBe(false);
  await db.update(entorno).set({ valor: String(Date.now() - 1) }).where(eq(entorno.clave, "turno_tarea_periodica"));
  expect(await enTurno({ db }, lenta)).toBe(true);
});

it("si la tarea falla, suelta el turno igualmente", async () => {
  await expect(enTurno({ db }, () => Promise.reject(new Error("Google")))).rejects.toThrow("Google");
  expect(await turno()).toEqual([]);
});
