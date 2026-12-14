import { randomBytes } from "node:crypto";
import { Client } from "pg";
import { abrirDb, abrirPostgres, ESTUDIO_EN_BLANCO, type Db } from "@/db";
import { ajustes, tiposSesion } from "@/db/esquema";
import { REGLAS_INICIALES } from "@/dominio/tipos";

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
  return abrirPostgres(url.toString(), true);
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
