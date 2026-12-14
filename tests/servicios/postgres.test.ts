import { randomBytes } from "node:crypto";
import { Client } from "pg";
import { expect, it } from "vitest";
import { abrirPostgres } from "@/db";
import { ajustes } from "@/db/esquema";
import { baseDe, estudioPorSlug } from "@/servicios/contexto";
import { ejecutarTodas } from "@/servicios/tareas";

const servidor = process.env.PRUEBAS_PG;

it.runIf(servidor)("publicada, empieza sin ningún estudio y funciona", async () => {
  const c = new Client(servidor);
  await c.connect();
  const nombre = `p_${randomBytes(8).toString("hex")}`;
  await c.query(`create database ${nombre}`);
  await c.end();
  const url = new URL(servidor!);
  url.pathname = `/${nombre}`;

  const db = await abrirPostgres(url.toString());
  expect(await db.select().from(ajustes)).toEqual([]);
  const base = await baseDe(db);
  expect(await estudioPorSlug(base, "mantotheplugg")).toBeNull();
  await ejecutarTodas(base);
  // Al volver a arrancar, la clave de los enlaces es la misma.
  expect((await baseDe(await abrirPostgres(url.toString()))).secreto).toBe(base.secreto);
});
