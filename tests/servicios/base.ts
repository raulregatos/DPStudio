import { randomBytes } from "node:crypto";
import { Client, type Pool } from "pg";
import { afterEach } from "vitest";
import { abrirDb, abrirPostgres, ESTUDIO_EN_BLANCO, type Db } from "@/db";
import { ajustes, tiposSesion } from "@/db/esquema";
import { REGLAS_INICIALES } from "@/dominio/tipos";

/** Sin cerrarlas, entre todas las pruebas agotan las conexiones del servidor. */
const abiertas: Pool[] = [];
afterEach(async () => {
  await Promise.all(abiertas.splice(0).map((p) => p.end()));
});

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
  const db = await abrirPostgres(url.toString(), true);
  abiertas.push((db as unknown as { $client: Pool }).$client);
  return db;
}

/** El estudio de ejemplo, que es el primero. */
export const PRIMERO = 1;

/** Otro estudio, listo para recibir solicitudes. */
export async function otroEstudio(db: Db, slug = "otro"): Promise<number> {
  const [{ id }] = await db
    .insert(ajustes)
    .values({
      ...ESTUDIO_EN_BLANCO, slug, estudio: `Estudio ${slug}`, productor: "Nadia", instagram: slug, direccion: "Calle Mayor, 3",
      emailProductor: `${slug}@estudio.test`, reglas: REGLAS_INICIALES,
    })
    .returning();
  await db.insert(tiposSesion).values({ estudioId: id, nombre: "Voces", precioHora: 5000, orden: 1 });
  return id;
}
