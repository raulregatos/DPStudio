// Descarga a este equipo una copia de los datos de la web publicada: «pnpm copia».
// Necesita DATABASE_URL en .env.local. Solo lee: no cambia nada en la web.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import pg from "pg";
import { opcionesPostgres } from "../src/db/postgres.ts";

const CARPETA = ".datos/copias";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const url = process.env.DATABASE_URL?.trim();
if (!url) {
  console.error("\nFalta DATABASE_URL en .env.local. Pasos en docs/beta.md.\n");
  process.exit(1);
}

const db = new pg.Client(opcionesPostgres(url));
try {
  await db.connect();
  // Todo del mismo momento, aunque entre una reserva mientras tanto.
  await db.query("begin transaction isolation level repeatable read read only");
  const { rows: tablas } = await db.query(
    "select tablename from pg_tables where schemaname = 'public' order by tablename",
  );
  const datos = {};
  for (const { tablename } of tablas) datos[tablename] = (await db.query(`select * from ${db.escapeIdentifier(tablename)}`)).rows;
  await db.query("commit");
  mkdirSync(CARPETA, { recursive: true });
  const archivo = path.join(CARPETA, `${new Date().toISOString().slice(0, 19).replaceAll(":", "-")}.json`);
  writeFileSync(archivo, JSON.stringify({ hecha: new Date(), datos }, null, 2));
  console.log(`\nCopia guardada en ${archivo}\n`);
  for (const [tabla, filas] of Object.entries(datos)) console.log(`  ${tabla}: ${filas.length}`);
  console.log("\nContiene datos de clientes: no la compartas ni la subas a ningún sitio.\n");
} catch (e) {
  console.error(`\nNo se ha podido hacer la copia: ${e.message}\n`);
  process.exitCode = 1;
} finally {
  await db.end().catch(() => {});
}
