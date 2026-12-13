import { createTransport, type Mail } from "nodemailer";
import { claveDeAcceso, olvidarClave, pedir, type Credenciales } from "./google";

export interface Mensaje {
  clave: string;
  para: string;
  asunto: string;
  cuerpo: string;
  botones: { texto: string; url: string }[];
}

export interface Remitente {
  nombre: string;
  /** A quién llega la respuesta si alguien contesta al email. */
  responderA: string;
}

export interface Correo {
  enviar(m: Mensaje, de: Remitente): Promise<void>;
}

/** No envía nada: los mensajes se leen en el buzón de /dev. */
export class CorreoSimulado implements Correo {
  async enviar() {}
}

const componer = (usuario: string, m: Mensaje, de: Remitente) => ({
  from: { name: de.nombre, address: usuario },
  to: m.para,
  ...(de.responderA !== m.para && { replyTo: de.responderA }),
  subject: m.asunto,
  text: [m.cuerpo, ...m.botones.map((b) => `${b.texto}: ${b.url}`)].join("\n\n"),
  html: enHtml(m, de.nombre),
});

/** Envía desde una cuenta de Gmail con una contraseña de aplicación. Sirve para una prueba, no para clientes. */
export class CorreoGmail implements Correo {
  constructor(
    private usuario: string,
    private transporte: Pick<Mail, "sendMail">,
  ) {}

  async enviar(m: Mensaje, de: Remitente) {
    await this.transporte.sendMail(componer(this.usuario, m, de));
  }
}

/**
 * Envía desde la misma cuenta por la web de Google. Los alojamientos gratuitos bloquean la vía normal (SMTP).
 * El permiso se consigue con «pnpm permiso-correo».
 */
export class CorreoGmailApi implements Correo {
  constructor(
    private usuario: string,
    private credenciales: Credenciales | null,
    private permiso: string,
  ) {}

  async enviar(m: Mensaje, de: Remitente) {
    // Prepara el mensaje completo sin conectarse a ningún sitio.
    const { message } = await createTransport({ streamTransport: true, buffer: true }).sendMail(componer(this.usuario, m, de));
    const body = JSON.stringify({ raw: (message as Buffer).toString("base64url") });
    for (let intento = 0; ; intento++) {
      const r = await pedir("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
        method: "POST",
        headers: { Authorization: `Bearer ${await claveDeAcceso(this.credenciales, this.permiso)}`, "Content-Type": "application/json" },
        body,
      });
      if (r.ok) return;
      if (r.status === 401 && intento === 0) {
        olvidarClave(this.permiso);
        continue;
      }
      throw new Error(`Gmail ha respondido ${r.status}: ${(await r.text()).slice(0, 300)}`);
    }
  }
}

const global_ = globalThis as unknown as { __gmail?: CorreoGmail };

/** Nulo si faltan las claves. Se reutiliza la conexión: abrir una por mensaje es lento. */
export function correoGmail(): Correo | null {
  const usuario = process.env.GMAIL_USUARIO?.trim();
  // Google la enseña en grupos de cuatro letras.
  const clave = process.env.GMAIL_CLAVE?.replace(/\s/g, "");
  if (!usuario || !clave) return null;
  return (global_.__gmail ??= new CorreoGmail(
    usuario,
    createTransport({
      host: "smtp.gmail.com", port: 465, secure: true, pool: true, auth: { user: usuario, pass: clave },
      connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000,
    }),
  ));
}

const ENTIDADES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escapar = (t: string) => t.replace(/[&<>"']/g, (c) => ENTIDADES[c]);

/** Los programas de correo ignoran las hojas de estilo: todo va en cada etiqueta. */
export function enHtml(m: Mensaje, estudio: string): string {
  const parrafos = m.cuerpo
    .split("\n\n")
    .map((p) => `<p style="margin:0 0 16px">${escapar(p).replaceAll("\n", "<br>")}</p>`)
    .join("");
  const botones = m.botones
    .map(
      (b, i) =>
        `<p style="margin:0 0 12px"><a href="${escapar(b.url)}" style="display:inline-block;padding:14px 24px;font-weight:bold;text-decoration:none;border:1px solid ${
          i === m.botones.length - 1 ? "#e10600;background:#e10600;color:#ffffff" : "#111111;background:#ffffff;color:#111111"
        }">${escapar(b.texto)}</a></p>`,
    )
    .join("");
  return `<!doctype html><html lang="es"><body style="margin:0;background:#ffffff"><div style="max-width:520px;margin:0 auto;padding:24px 16px;font:16px/1.5 Arial,sans-serif;color:#111111"><p style="margin:0 0 24px;padding:0 0 12px;border-bottom:1px solid #111111;font-size:20px;font-weight:bold">${escapar(estudio)}</p>${parrafos}${botones}</div></body></html>`;
}
