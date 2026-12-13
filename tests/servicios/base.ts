import { randomBytes } from "node:crypto";
import { Client } from "pg";
import { abrirDb, abrirPostgres, type Db } from "@/db";

/** Una base de datos vacía para cada prueba. Con PRUEBAS_PG, en ese Postgres en vez de en memoria. */
export async function baseNueva(): Promise<Db> {
  const servidor = process.env.PRUEBAS_PG;
  if (!servidor) return abrirDb();
  const nombre = `p_${randomBytes(8).toString("hex")}`;
  const c = new Client(servidor);
  await c.connect();
  await c.query(`create database ${nombre}`);
  await c.end();
  const url = new URL(servidor);
  url.pathname = `/${nombre}`;
  return abrirPostgres(url.toString());
}
