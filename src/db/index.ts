import { randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import type { ExtractTablesWithRelations } from "drizzle-orm";
import { drizzle as drizzlePostgres } from "drizzle-orm/node-postgres";
import { migrate as migrarPostgres } from "drizzle-orm/node-postgres/migrator";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { Pool } from "pg";
import * as esquema from "./esquema";
import { opcionesPostgres } from "./postgres";
import { REGLAS_INICIALES } from "@/dominio/iniciales";
import type { Horario } from "@/dominio/tipos";

/** PGlite en este equipo o un Postgres alojado: el resto del código no los distingue. */
export type Db = PgDatabase<PgQueryResultHKT, typeof esquema, ExtractTablesWithRelations<typeof esquema>>;
/** Sirve igual dentro y fuera de una transacción. */
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0] | Db;

const migraciones = () => path.join(/* turbopackIgnore: true */ process.cwd(), "src/db/migraciones");

/** Lo más que puede tardar una consulta en Postgres, y una transacción abierta sin hacer nada. */
export const LIMITE_CONSULTA_MS = 15_000;
export const LIMITE_TRANSACCION_MS = 30_000;

/** Abre la base de datos, aplica migraciones y carga los datos de ejemplo. Sin carpeta, en memoria. */
export async function abrirDb(carpeta?: string): Promise<Db> {
  if (carpeta) mkdirSync(path.dirname(carpeta), { recursive: true });
  const db = drizzle(new PGlite({ dataDir: carpeta, extensions: { btree_gist } }), { schema: esquema });
  await migrate(db, { migrationsFolder: migraciones() });
  await sembrar(db, true);
  return db;
}

/** Lo mismo, en un Postgres alojado. Empieza sin ningún estudio: se abren con una invitación. */
export async function abrirPostgres(direccion: string, ejemplo = false): Promise<Db> {
  // Ninguna consulta puede quedarse colgada: pararía la tarea periódica, que no empieza otra pasada hasta acabar la anterior.
  const grupo = new Pool({ ...opcionesPostgres(direccion), query_timeout: LIMITE_CONSULTA_MS + 5_000 });
  // Una conexión en reposo puede cortarse. Sin esto, se caería el servidor entero.
  grupo.on("error", (e) => console.error("Conexión perdida con la base de datos", e.message));
  // Con SET y no al conectar: el pooler de Supabase puede rechazar estos parámetros en el arranque de la conexión.
  grupo.on("connect", (conexion) => {
    conexion
      .query(`set statement_timeout = ${LIMITE_CONSULTA_MS}; set idle_in_transaction_session_timeout = ${LIMITE_TRANSACCION_MS}`)
      .catch((e) => console.error("No se han podido poner los tiempos límite", e.message));
  });
  try {
    const db = drizzlePostgres(grupo, { schema: esquema });
    await migrarPostgres(db, { migrationsFolder: migraciones() });
    await sembrar(db, ejemplo);
    return db;
  } catch (e) {
    await grupo.end().catch(() => {});
    throw e;
  }
}

const CERRADO: Horario = { 1: null, 2: null, 3: null, 4: null, 5: null, 6: null, 7: null };
/** Un estudio nuevo empieza en blanco: la puesta en marcha de Ajustes pide lo que falta. */
export const ESTUDIO_EN_BLANCO = {
  productor: "", instagram: "", direccion: "", instruccionesSenal: "", usaSenal: false, condiciones: "",
  reglas: { ...REGLAS_INICIALES, horario: CERRADO },
};

/** La clave de los enlaces y, si se pide, un estudio de ejemplo para este equipo. */
async function sembrar(db: Db, ejemplo: boolean) {
  await db
    .insert(esquema.entorno)
    .values({ clave: "secreto", valor: randomBytes(32).toString("base64url") })
    .onConflictDoNothing();
  if (!ejemplo || (await db.select({ id: esquema.ajustes.id }).from(esquema.ajustes).limit(1)).length > 0) return;
  const [{ id }] = await db
    .insert(esquema.ajustes)
    .values({
      slug: "mantotheplugg",
      estudio: "MANTOTHEPLUGG",
      productor: "Álex",
      emailProductor: "productor@ejemplo.test",
      instagram: "tu_estudio",
      direccion: "Calle de ejemplo, 1",
      usaSenal: true,
      instruccionesSenal: "Envíala por Bizum al 600 000 000 y pon tu nombre en el concepto.",
      condiciones: "",
      reglas: REGLAS_INICIALES,
    })
    .returning();
  await db.insert(esquema.tiposSesion).values([
    { estudioId: id, nombre: "Grabación", precioHora: 3500, orden: 1 },
    { estudioId: id, nombre: "Producción", precioHora: 4000, orden: 2 },
  ]);
}

/** Error de la restricción que impide dos reservas solapadas. */
export function esSolape(e: unknown): boolean {
  for (let x = e as { code?: string; cause?: unknown } | undefined; x; x = x.cause as typeof x)
    if (x.code === "23P01") return true;
  return false;
}

/** Qué regla de «no repetido» ha fallado, si ha sido eso. */
export function repetido(e: unknown): string | null {
  for (let x = e as { code?: string; constraint?: string; cause?: unknown } | undefined; x; x = x.cause as typeof x)
    if (x.code === "23505") return x.constraint ?? "";
  return null;
}
