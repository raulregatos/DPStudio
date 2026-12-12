import { randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle, type PgliteDatabase } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as esquema from "./esquema";
import { CONDICIONES_INICIALES, REGLAS_INICIALES } from "@/dominio/iniciales";

export type Db = PgliteDatabase<typeof esquema>;
/** Sirve igual dentro y fuera de una transacción. */
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0] | Db;

/** Abre la base de datos, aplica migraciones y carga los datos de ejemplo. Sin carpeta, en memoria. */
export async function abrirDb(carpeta?: string): Promise<Db> {
  if (carpeta) mkdirSync(path.dirname(carpeta), { recursive: true });
  const db = drizzle(new PGlite(carpeta), { schema: esquema });
  await migrate(db, { migrationsFolder: path.join(process.cwd(), "src/db/migraciones") });
  await sembrar(db);
  return db;
}

async function sembrar(db: Db) {
  await db
    .insert(esquema.entorno)
    .values({ clave: "secreto", valor: randomBytes(32).toString("base64url") })
    .onConflictDoNothing();
  const nuevos = await db
    .insert(esquema.ajustes)
    .values({
      estudio: "Tu estudio",
      productor: "El productor",
      emailProductor: "productor@ejemplo.test",
      instagram: "tu_estudio",
      direccion: "Calle de ejemplo, 1",
      instruccionesSenal: "Envíala por Bizum al 600 000 000 y pon tu nombre en el concepto.",
      condiciones: CONDICIONES_INICIALES,
      reglas: REGLAS_INICIALES,
    })
    .onConflictDoNothing()
    .returning();
  if (nuevos.length === 0) return;
  await db.insert(esquema.tiposSesion).values([
    { nombre: "Grabación", precioHora: 3500, orden: 1 },
    { nombre: "Producción", precioHora: 4000, orden: 2 },
  ]);
}

/** Error de la restricción que impide dos reservas solapadas. */
export function esSolape(e: unknown): boolean {
  for (let x = e as { code?: string; cause?: unknown } | undefined; x; x = x.cause as typeof x)
    if (x.code === "23P01") return true;
  return false;
}
