import { createTransport, type Mail } from "nodemailer";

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

/** Envía desde una cuenta de Gmail con una contraseña de aplicación. Sirve para una prueba, no para clientes. */
export class CorreoGmail implements Correo {
  constructor(
    private usuario: string,
    private transporte: Pick<Mail, "sendMail">,
  ) {}

  async enviar(m: Mensaje, de: Remitente) {
    await this.transporte.sendMail({
      from: { name: de.nombre, address: this.usuario },
      to: m.para,
      ...(de.responderA !== m.para && { replyTo: de.responderA }),
      subject: m.asunto,
      text: [m.cuerpo, ...m.botones.map((b) => `${b.texto}: ${b.url}`)].join("\n\n"),
      html: enHtml(m, de.nombre),
    });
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
