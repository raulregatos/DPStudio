// Abre la herramienta a internet durante una sesión de prueba: «pnpm prototipo».
// Pasos y guion en docs/sesion-de-prueba.md. Se cierra con Ctrl+C.
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import net from "node:net";
import { PGlite } from "@electric-sql/pglite";
import QRCode from "qrcode";

const PUERTO = Number(process.env.PORT ?? 3000);
const DATOS = process.env.CARPETA_DATOS ?? ".datos/bd";
/** Para probar este mismo modo con datos inventados: sin Google ni emails. */
const ENSAYO = process.argv.includes("--ensayo");
const NEXT = "node_modules/next/dist/bin/next";
const CLOUDFLARED = ["cloudflared", "C:/Program Files (x86)/cloudflared/cloudflared.exe", "C:/Program Files/cloudflared/cloudflared.exe"];

const hijos = [];
function salir(mensaje) {
  if (mensaje) console.error(`\n${mensaje}\n`);
  for (const h of hijos) h.kill();
  process.exit(mensaje ? 1 : 0);
}
process.on("SIGINT", () => salir());
process.on("SIGTERM", () => salir());

const ocupado = (puerto) =>
  new Promise((si) => {
    const s = net.connect(puerto, "localhost");
    s.once("connect", () => (s.destroy(), si(true))).once("error", () => si(false));
  });

/** Lo que haría fracasar la sesión, y lo que conviene mirar antes de empezar. */
async function revisar() {
  const faltan = [];
  const avisos = [];
  if (!existsSync(DATOS)) return { faltan: ["No hay datos todavía. Ejecuta antes «pnpm dev» y rellena los Ajustes."], avisos };
  const db = new PGlite(DATOS);
  const uno = async (sql) => (await db.query(sql)).rows[0];
  // Con varios estudios en este equipo, se enseña el primero.
  const a = await uno("select * from ajustes order by id limit 1");
  const entorno = Object.fromEntries((await db.query("select clave, valor from entorno")).rows.map((e) => [e.clave, e.valor]));
  const { n } = await uno("select count(*)::int n from reservas where estado in ('solicitada', 'esperando_senal', 'confirmada')");
  const precios = (await db.query("select nombre, precio_hora from tipos_sesion where activo and precio_hora is not null order by orden")).rows;
  await db.close();

  if (!process.env.GMAIL_USUARIO?.trim() || !process.env.GMAIL_CLAVE?.trim())
    faltan.push("Faltan GMAIL_USUARIO y GMAIL_CLAVE en el archivo .env.local: sin ellas no llega ningún email.");
  if (!a.slug) return { faltan: ["Los datos son de una versión anterior. Ejecuta antes «pnpm dev», que los pone al día."], avisos };
  if (!a.google_permiso || !a.calendario_id) faltan.push("Google Calendar no está conectado. Conéctalo con «pnpm dev», en Panel > Ajustes.");
  if (a.email_productor.endsWith(".test")) faltan.push("El email del estudio es de ejemplo. Pon el del productor en Panel > Ajustes.");
  if (Number(entorno.reloj_desfase_ms ?? 0)) faltan.push("El reloj de pruebas está adelantado. Pulsa «Vaciar los datos» al final de /dev.");

  if (n) avisos.push(`Hay ${n} reservas activas de antes. Si son pruebas, vacía los datos en /dev.`);
  if (a.instagram === "tu_estudio") avisos.push("El Instagram es de ejemplo.");
  if (a.direccion.startsWith("Calle de ejemplo")) avisos.push("La dirección es de ejemplo, y sale en el email de confirmación.");
  if (a.instrucciones_senal.includes("600 000 000")) avisos.push("El Bizum es de ejemplo: si se pide una señal, alguien podría enviarla a ese número.");
  for (const p of precios) avisos.push(`Se enseña el precio de ${p.nombre}: ${p.precio_hora / 100} €/h.`);
  return { faltan, avisos, slug: a.slug };
}

/** Devuelve la dirección temporal cuando el túnel la anuncia. */
function abrirTunel(programa) {
  const t = spawn(programa, ["tunnel", "--no-autoupdate", "--url", `http://localhost:${PUERTO}`], { stdio: ["ignore", "ignore", "pipe"] });
  hijos.push(t);
  t.once("exit", () => salir("El túnel se ha cerrado. Vuelve a ejecutar «pnpm prototipo»: la dirección será otra."));
  return new Promise((si) => {
    let texto = "";
    const limite = setTimeout(() => salir("Cloudflare no ha dado una dirección. Revisa tu conexión y vuelve a intentarlo."), 30_000);
    t.stderr.on("data", (d) => {
      texto = (texto + d).slice(-5000);
      const url = texto.match(/https:\/\/[a-z0-9]+(?:-[a-z0-9]+)+\.trycloudflare\.com/)?.[0];
      if (!url) return;
      clearTimeout(limite);
      si(url);
    });
  });
}

async function esperar(url, segundos) {
  for (let i = 0; i < segundos; i++) {
    const r = await fetch(`${url}/privacidad`, { signal: AbortSignal.timeout(5000) }).catch(() => null);
    if (r?.ok) return true;
    await new Promise((s) => setTimeout(s, 1000));
  }
  return false;
}

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
if (await ocupado(PUERTO)) salir(`El puerto ${PUERTO} está en uso. Cierra antes «pnpm dev» con Ctrl+C.`);
const cloudflared = CLOUDFLARED.find((c) => spawnSync(c, ["--version"], { stdio: "ignore" }).status === 0);
if (!cloudflared) salir("Falta cloudflared. Instálalo con: winget install --id Cloudflare.cloudflared");
let pagina = "mantotheplugg"; // El estudio de ejemplo.
if (!ENSAYO) {
  const { faltan, avisos, slug } = await revisar();
  pagina = slug;
  if (faltan.length) salir(`No se puede empezar todavía:\n\n- ${faltan.join("\n- ")}`);
  if (avisos.length) console.log(`\nRevisa antes de empezar:\n\n- ${avisos.join("\n- ")}\n`);
}

// En el ensayo no sale ningún email, aunque estén las claves.
const env = { ...process.env, ...(ENSAYO && { GMAIL_USUARIO: "", GMAIL_CLAVE: "" }), CARPETA_NEXT: ".next/prototipo", PROTOTIPO: "1" };
console.log("Preparando la web. Tarda cerca de un minuto…");
const compilar = spawnSync(process.execPath, [NEXT, "build"], { env, encoding: "utf8" });
if (compilar.status !== 0) salir(`No se ha podido preparar la web:\n${compilar.stdout}\n${compilar.stderr}`);

const url = await abrirTunel(cloudflared);
const web = spawn(process.execPath, [NEXT, "start", "-H", "localhost", "-p", String(PUERTO)], {
  env: { ...env, URL_BASE: url },
  stdio: ["ignore", "ignore", "inherit"],
});
hijos.push(web);
web.once("exit", () => salir("La web se ha cerrado."));
if (!(await esperar(`http://localhost:${PUERTO}`, 30))) salir("La web no arranca.");
// Una dirección recién creada tarda unos segundos en existir para todo el mundo.
if (!(await esperar(url, 60))) console.log("\nLa dirección todavía no responde desde aquí. Espera un minuto antes de compartirla.");

console.log(`
${await QRCode.toString(`${url}/${pagina}`, { type: "terminal", small: true })}
  Clientes:   ${url}/${pagina}
  Productor:  ${url}/panel

  No cierres esta ventana ni dejes que el equipo se suspenda.
  Para terminar, pulsa Ctrl+C. La dirección dejará de funcionar.
`);
