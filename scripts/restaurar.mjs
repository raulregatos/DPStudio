// Vuelca una copia en una base de datos vacía: «pnpm restaurar .datos/copias/ARCHIVO».
// La dirección va en DATABASE_RESTAURAR, que es otra variable a propósito: así no se apunta a la publicada por descuido.
// Para una copia cifrada hace falta además COPIA_CLAVE_PRIVADA. Las dos, en .env.local. Pasos en docs/beta.md.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import pg from "pg";
import { opcionesPostgres } from "../src/db/postgres.ts";
import { descifrar, estaCifrada } from "./cifrado.mjs";

const MIGRACIONES = "src/db/migraciones";
// Una tabla va después de las que necesita.
const ORDEN = ["ajustes", "portada", "tipos_sesion", "clientes", "reservas", "historial_reserva", "correos", "codigos_acceso", "sesiones_productor", "invitaciones", "calendario_simulado", "entorno"];

const fallar = (mensaje) => {
  console.error(`\n${mensaje}\n`);
  process.exit(1);
};
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const [archivo] = process.argv.slice(2);
const url = process.env.DATABASE_RESTAURAR?.trim();
if (!archivo || !existsSync(archivo)) fallar("Di qué copia quieres restaurar: pnpm restaurar .datos/copias/ARCHIVO");
if (!url) fallar("Falta DATABASE_RESTAURAR en .env.local: la dirección de una base de datos vacía.");

const bruto = readFileSync(archivo);
if (estaCifrada(bruto) && !process.env.COPIA_CLAVE_PRIVADA) fallar("Esta copia está cifrada. Pon tu clave en COPIA_CLAVE_PRIVADA, en .env.local.");
let copia;
try {
  copia = JSON.parse(estaCifrada(bruto) ? descifrar(bruto, process.env.COPIA_CLAVE_PRIVADA.trim()) : bruto.toString("utf8"));
} catch {
  fallar("No se puede abrir la copia. Revisa que el archivo esté entero y que la clave sea la suya.");
}
const { datos } = copia;
// Las copias antiguas no dicen de qué versión son, pero se sabe por las tablas que traen.
const hasta = copia.migraciones ?? (datos.invitaciones ? 4 : datos.portada ? 3 : 2);
// En las antiguas, la foto va como una lista de números.
for (const f of datos.portada ?? []) if (Array.isArray(f.datos?.data)) f.datos = `\\x${Buffer.from(f.datos.data).toString("hex")}`;

const db = new pg.Client(opcionesPostgres(url));
try {
  await db.connect();
  const { rows } = await db.query("select tablename from pg_tables where schemaname = 'public'");
  if (rows.length > 0) throw new Error("esa base de datos no está vacía, y no se borra nada por si acaso. Crea otra.");
  await db.query("begin");
  await db.query("create schema if not exists drizzle");
  await db.query("create table drizzle.__drizzle_migrations (id serial primary key, hash text not null, created_at bigint)");
  const { entries } = JSON.parse(readFileSync(`${MIGRACIONES}/meta/_journal.json`, "utf8"));
  if (hasta > entries.length) throw new Error("la copia es de una versión más nueva que este código.");
  for (const { tag, when } of entries.slice(0, hasta)) {
    const sql = readFileSync(`${MIGRACIONES}/${tag}.sql`, "utf8");
    for (const orden of sql.split("--> statement-breakpoint")) await db.query(orden);
    await db.query("insert into drizzle.__drizzle_migrations (hash, created_at) values ($1, $2)", [createHash("sha256").update(sql).digest("hex"), when]);
  }
  const sobran = Object.keys(datos).filter((t) => !ORDEN.includes(t));
  if (sobran.length) throw new Error(`no sé en qué orden va la tabla ${sobran[0]}.`);
  for (const tabla of ORDEN.filter((t) => datos[t]?.length)) {
    const t = db.escapeIdentifier(tabla);
    await db.query(`insert into ${t} select * from jsonb_populate_recordset(null::${t}, $1::jsonb)`, [JSON.stringify(datos[tabla])]);
    console.log(`  ${tabla}: ${datos[tabla].length}`);
  }
  // Los estudios nuevos siguen numerándose después del último.
  await db.query("select setval(s, (select coalesce(max(id), 0) + 1 from ajustes), false) from pg_get_serial_sequence('ajustes', 'id') s where s is not null");
  await db.query("commit");
  console.log("\nRestaurada. Para usarla, pon esa dirección en DATABASE_URL, en Render.\n");
} catch (e) {
  await db.query("rollback").catch(() => {});
  console.error(`\nNo se ha restaurado nada: ${e.message}\n`);
  process.exitCode = 1;
} finally {
  await db.end().catch(() => {});
}
