// Guarda una copia de los datos de la web publicada: «pnpm copia». Solo lee: no cambia nada en la web.
// Necesita DATABASE_URL en .env.local. Con COPIA_CLAVE_PUBLICA, la copia sale cifrada (así la hace GitHub cada día).
// Para recuperarla, «pnpm restaurar». Pasos en docs/beta.md.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import pg from "pg";
import { opcionesPostgres } from "../src/db/postgres.ts";
import { cifrar } from "./cifrado.mjs";

const CARPETA = ".datos/copias";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const url = process.env.DATABASE_URL?.trim();
const publica = process.env.COPIA_CLAVE_PUBLICA?.trim();
if (!url) {
  console.error("\nFalta DATABASE_URL en .env.local. Pasos en docs/beta.md.\n");
  process.exit(1);
}

const db = new pg.Client(opcionesPostgres(url));
try {
  await db.connect();
  // Todo del mismo momento, aunque entre una reserva mientras tanto.
  await db.query("begin transaction isolation level repeatable read read only");
  const { rows: tablas } = await db.query("select tablename from pg_tables where schemaname = 'public' order by tablename");
  const datos = {};
  // Lo convierte la propia base de datos: fechas, fotos y números vuelven a entrar igual que salieron.
  for (const { tablename } of tablas)
    datos[tablename] = (await db.query(`select to_jsonb(t) as fila from ${db.escapeIdentifier(tablename)} t`)).rows.map((r) => r.fila);
  const { rows: [{ n }] } = await db.query("select count(*)::int as n from drizzle.__drizzle_migrations");
  await db.query("commit");

  const texto = JSON.stringify({ formato: 2, hecha: new Date(), migraciones: n, datos });
  mkdirSync(CARPETA, { recursive: true });
  const archivo = path.join(CARPETA, `${new Date().toISOString().slice(0, 19).replaceAll(":", "-")}${publica ? ".copia" : ".json"}`);
  writeFileSync(archivo, publica ? cifrar(texto, publica) : texto);
  console.log(`\nCopia${publica ? " cifrada" : ""} guardada en ${archivo}\n`);
  for (const [tabla, filas] of Object.entries(datos)) console.log(`  ${tabla}: ${filas.length}`);
  if (!publica) console.log("\nContiene datos de clientes: no la compartas ni la subas a ningún sitio.");
  console.log("");
} catch (e) {
  console.error(`\nNo se ha podido hacer la copia: ${e.message}\n`);
  process.exitCode = 1;
} finally {
  await db.end().catch(() => {});
}
