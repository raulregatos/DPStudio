import { randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { eq, type ExtractTablesWithRelations } from "drizzle-orm";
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

/** Abre la base de datos, aplica migraciones y carga los datos de ejemplo. Sin carpeta, en memoria. */
export async function abrirDb(carpeta?: string): Promise<Db> {
  if (carpeta) mkdirSync(path.dirname(carpeta), { recursive: true });
  const db = drizzle(new PGlite(carpeta), { schema: esquema });
  await migrate(db, { migrationsFolder: migraciones() });
  await sembrar(db);
  return db;
}

/** Lo mismo, en un Postgres alojado. El email es el único dato que no puede ser de ejemplo: con él se entra al panel. */
export async function abrirPostgres(direccion: string, emailProductor?: string): Promise<Db> {
  const grupo = new Pool(opcionesPostgres(direccion));
  // Una conexión en reposo puede cortarse. Sin esto, se caería el servidor entero.
  grupo.on("error", (e) => console.error("Conexión perdida con la base de datos", e.message));
  try {
    const db = drizzlePostgres(grupo, { schema: esquema });
    await migrarPostgres(db, { migrationsFolder: migraciones() });
    await sembrar(db, emailProductor);
    if (emailProductor) await quitarEjemplos(db);
    return db;
  } catch (e) {
    await grupo.end().catch(() => {});
    throw e;
  }
}

const CERRADO: Horario = { 1: null, 2: null, 3: null, 4: null, 5: null, 6: null, 7: null };
/** Un estudio de verdad empieza en blanco: la puesta en marcha de Ajustes pide lo que falta. */
const EN_BLANCO = { estudio: "Tu estudio", productor: "", instagram: "", direccion: "", instruccionesSenal: "", usaSenal: false, reglas: { ...REGLAS_INICIALES, horario: CERRADO } };
const DIRECCION_DE_EJEMPLO = "Calle de ejemplo, 1";

/** Antes, las webs publicadas empezaban con datos inventados. El que siga ahí no puede llegar a un cliente. */
async function quitarEjemplos(db: Db) {
  const a = esquema.ajustes;
  await db.update(a).set({ direccion: "" }).where(eq(a.direccion, DIRECCION_DE_EJEMPLO));
  await db.update(a).set({ instagram: "" }).where(eq(a.instagram, "tu_estudio"));
  await db.update(a).set({ productor: "" }).where(eq(a.productor, "Álex"));
}

/** Con el email del productor, un estudio en blanco. Sin él, uno de ejemplo para este equipo. */
async function sembrar(db: Db, emailProductor?: string) {
  await db
    .insert(esquema.entorno)
    .values({ clave: "secreto", valor: randomBytes(32).toString("base64url") })
    .onConflictDoNothing();
  const nuevos = await db
    .insert(esquema.ajustes)
    .values({
      estudio: "MANTOTHEPLUGG",
      productor: "Álex",
      emailProductor: "productor@ejemplo.test",
      instagram: "tu_estudio",
      direccion: DIRECCION_DE_EJEMPLO,
      usaSenal: true,
      instruccionesSenal: "Envíala por Bizum al 600 000 000 y pon tu nombre en el concepto.",
      condiciones: "",
      reglas: REGLAS_INICIALES,
      ...(emailProductor && { ...EN_BLANCO, emailProductor }),
    })
    .onConflictDoNothing()
    .returning();
  if (nuevos.length === 0 || emailProductor) return;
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
