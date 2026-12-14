/**
 * Pide a Google permiso para enviar emails desde GMAIL_USUARIO y lo guarda en .env.local.
 * Con «--probar» envía un email de prueba a esa misma cuenta. Nunca escribe las claves en pantalla.
 */
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createTransport } from "nodemailer";

const ARCHIVO = ".env.local";
// La misma dirección que ya está autorizada en Google para el calendario: así no hay que añadir otra.
const VUELTA = "http://localhost:3000/panel/calendario/vuelta";
const PERMISO = "https://www.googleapis.com/auth/gmail.send";

const fallar = (mensaje) => {
  console.error(`\n${mensaje}\n`);
  process.exit(1);
};

try {
  process.loadEnvFile(ARCHIVO);
} catch {
  fallar(`No encuentro ${ARCHIVO}. Ejecuta esto desde la carpeta del proyecto.`);
}
const leer = (clave) => process.env[clave]?.trim() || fallar(`Falta ${clave} en ${ARCHIVO}.`);
// Solo para probar este script sin Google.
const direccion = (real) => (process.env.GOOGLE_FALSO_URL ? process.env.GOOGLE_FALSO_URL + new URL(real).pathname : real);

// Los emails pueden salir de un proyecto de Google aparte (docs/beta.md). Si no hay, del mismo que el calendario.
const aparte = process.env.GMAIL_CLIENT_ID?.trim() && process.env.GMAIL_CLIENT_SECRET?.trim();
const id = leer(aparte ? "GMAIL_CLIENT_ID" : "GOOGLE_CLIENT_ID");
const secreto = leer(aparte ? "GMAIL_CLIENT_SECRET" : "GOOGLE_CLIENT_SECRET");
const usuario = leer("GMAIL_USUARIO").toLowerCase();

async function pedirClaves(datos) {
  const r = await fetch(direccion("https://oauth2.googleapis.com/token"), {
    method: "POST",
    body: new URLSearchParams({ client_id: id, client_secret: secreto, ...datos }),
    signal: AbortSignal.timeout(15_000),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) fallar(`Google ha rechazado la petición: ${d.error ?? r.status}. ${d.error_description ?? ""}`);
  return d;
}

async function probar() {
  const { access_token } = await pedirClaves({ grant_type: "refresh_token", refresh_token: leer("GMAIL_PERMISO") });
  const { message } = await createTransport({ streamTransport: true, buffer: true }).sendMail({
    from: { name: "Reservas estudio", address: usuario },
    to: usuario,
    subject: "Prueba de envío de las reservas",
    text: "Si lees esto, la web ya puede enviar emails desde esta cuenta.",
  });
  const r = await fetch(direccion("https://gmail.googleapis.com/gmail/v1/users/me/messages/send"), {
    method: "POST",
    headers: { Authorization: `Bearer ${access_token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ raw: message.toString("base64url") }),
    signal: AbortSignal.timeout(15_000),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) fallar(`Gmail no ha aceptado el envío (${r.status}): ${d.error?.message ?? "sin detalles"}`);
  console.log(`\nEmail de prueba enviado a ${usuario}. Mira la bandeja de entrada y el correo no deseado.\n`);
}

function guardar(permiso) {
  const texto = readFileSync(ARCHIVO, "utf8");
  const salto = texto.includes("\r\n") ? "\r\n" : "\n";
  const linea = `GMAIL_PERMISO=${permiso}`;
  const nuevo = /^GMAIL_PERMISO=.*$/m.test(texto)
    ? texto.replace(/^GMAIL_PERMISO=[^\r\n]*/m, () => linea)
    : `${texto.replace(/\s*$/, "")}${salto}${linea}${salto}`;
  writeFileSync(ARCHIVO, nuevo);
}

async function autorizar() {
  const estado = randomBytes(24).toString("base64url");
  const url = new URL(direccion("https://accounts.google.com/o/oauth2/v2/auth"));
  url.search = new URLSearchParams({
    client_id: id,
    redirect_uri: VUELTA,
    response_type: "code",
    // El email solo sirve para comprobar que se ha elegido la cuenta correcta.
    scope: `openid email ${PERMISO}`,
    state: estado,
    login_hint: usuario,
    access_type: "offline",
    prompt: "consent",
  }).toString();

  const servidor = createServer();
  const codigo = new Promise((listo) => {
    servidor.on("request", (pet, res) => {
      const u = new URL(pet.url, VUELTA);
      if (u.pathname !== new URL(VUELTA).pathname) return res.writeHead(404).end();
      const valido = u.searchParams.get("state") === estado;
      res.writeHead(valido ? 200 : 400, { "Content-Type": "text/html; charset=utf-8", Connection: "close" });
      res.end(valido ? "<p>Ya puedes cerrar esta pestaña y volver a la terminal.</p>" : "<p>Esta página no es válida.</p>");
      if (valido) listo({ codigo: u.searchParams.get("code"), error: u.searchParams.get("error") });
    });
  });
  servidor.on("error", (e) =>
    fallar(e.code === "EADDRINUSE" ? "El puerto 3000 está ocupado. Cierra «pnpm dev» o «pnpm prototipo» y repite." : e.message),
  );
  await new Promise((listo) => servidor.listen(3000, "localhost", listo));

  console.log(`\nAcepta el permiso en el navegador con la cuenta ${usuario}.\nSi no se abre solo, copia esta dirección:\n\n${url}\n`);
  if (!process.env.GOOGLE_FALSO_URL && process.platform === "win32")
    spawn("rundll32", ["url.dll,FileProtocolHandler", url.toString()], { stdio: "ignore", detached: true }).unref();

  const r = await codigo;
  servidor.close();
  servidor.closeAllConnections();
  if (!r.codigo) fallar(`No se ha dado el permiso (${r.error ?? "sin detalles"}).`);
  const d = await pedirClaves({ grant_type: "authorization_code", code: r.codigo, redirect_uri: VUELTA });
  const elegida = JSON.parse(Buffer.from(d.id_token.split(".")[1], "base64url").toString()).email?.toLowerCase();
  if (elegida !== usuario) fallar(`Has elegido ${elegida}, pero GMAIL_USUARIO es ${usuario}. Repite con esa cuenta.`);
  if (!d.scope?.split(" ").includes(PERMISO) || !d.refresh_token)
    fallar("Falta el permiso para enviar emails. Repite y deja marcada esa casilla en la pantalla de Google.");
  guardar(d.refresh_token);
  console.log(`\nPermiso guardado en ${ARCHIVO}. Para probarlo: pnpm permiso-correo --probar\n`);
}

await (process.argv.includes("--probar") ? probar() : autorizar());
