import { randomBytes } from "node:crypto";
import { Client } from "pg";
import { expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { abrirPostgres, LIMITE_CONSULTA_MS, LIMITE_TRANSACCION_MS } from "@/db";
import { baseNueva } from "./base";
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

it.runIf(servidor)("ninguna consulta ni transacción a medias se queda colgada", async () => {
  const db = await baseNueva();
  const ajuste = async (nombre: string) =>
    ((await db.execute(sql.raw(`select current_setting('${nombre}') as v`))) as unknown as { rows: { v: string }[] }).rows[0].v;
  expect(await ajuste("statement_timeout")).toBe(`${LIMITE_CONSULTA_MS / 1000}s`);
  expect(await ajuste("idle_in_transaction_session_timeout")).toBe(`${LIMITE_TRANSACCION_MS / 1000}s`);
});
