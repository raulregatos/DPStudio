import { eq, isNull } from "drizzle-orm";
import { DateTime } from "luxon";
import { createTransport } from "nodemailer";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { baseNueva, PRIMERO } from "./base";
import { correos } from "@/db/esquema";
import { sumarHoras } from "@/dominio/plazos";
import { CorreoGmail, CorreoGmailApi, CorreoSimulado, enHtml, type Correo, type Mensaje } from "@/integraciones/correo";
import { pedirCodigo } from "@/servicios/acceso";
import { correosAtascados, enviarPendientes } from "@/servicios/avisos";
import { contextoDe, type Ctx } from "@/servicios/contexto";

const HOY = DateTime.fromISO("2027-01-11T10:00", { zone: "Europe/Madrid" }).toJSDate();
const MENSAJE: Mensaje = {
  clave: "x", para: "ana@x.test", asunto: "Sesión confirmada", cuerpo: "Hola, <b>Ana</b>.\n\nHasta el jueves.",
  botones: [{ texto: "Ver", url: "https://web.test/r/1?a=1&b=2" }],
};
let ctx: Ctx;

beforeEach(async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  ctx = { ...(await contextoDe(await baseNueva(), PRIMERO)), ahora: HOY };
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("email con Gmail", () => {
  // Prepara el mensaje completo sin conectarse a ningún sitio.
  async function preparar(de: { nombre: string; responderA: string }) {
    const t = createTransport({ jsonTransport: true });
    const enviar = vi.spyOn(t, "sendMail");
    await new CorreoGmail("estudio@gmail.test", t).enviar(MENSAJE, de);
    return enviar.mock.calls[0][0];
  }

  it("lleva nombre, texto, botones y a quién responder", async () => {
    const m = await preparar({ nombre: "MANTOTHEPLUGG", responderA: "manto@x.test" });
    expect(m).toMatchObject({
      from: { name: "MANTOTHEPLUGG", address: "estudio@gmail.test" }, to: "ana@x.test", replyTo: "manto@x.test", subject: "Sesión confirmada",
    });
    expect(m.text).toContain("Ver: https://web.test/r/1?a=1&b=2");
    expect(m.html).toContain('href="https://web.test/r/1?a=1&amp;b=2"');
  });

  it("no pide responderse a uno mismo", async () => {
    expect(await preparar({ nombre: "M", responderA: "ana@x.test" })).not.toHaveProperty("replyTo");
  });

  it("lo que escribe un cliente no se convierte en HTML", () => {
    expect(enHtml(MENSAJE, "M & M")).toContain("Hola, &lt;b&gt;Ana&lt;/b&gt;.");
    expect(enHtml(MENSAJE, "M & M")).toContain("M &amp; M");
  });
});

describe("email con la API de Gmail", () => {
  const de = { nombre: "MANTOTHEPLUGG", responderA: "manto@x.test" };
  /** Un Google de mentira: da claves numeradas y contesta al envío lo que se le diga. */
  function google(...respuestas: number[]) {
    let n = 0;
    const envios: { clave: string | null; texto: string }[] = [];
    vi.stubGlobal("fetch", async (url: string, o: RequestInit) => {
      if (url.includes("/token")) return Response.json({ access_token: `clave-${++n}`, expires_in: 3600 });
      envios.push({
        clave: new Headers(o.headers).get("authorization"),
        texto: Buffer.from(JSON.parse(o.body as string).raw, "base64url").toString(),
      });
      return new Response("{}", { status: respuestas.shift() ?? 200 });
    });
    return envios;
  }
  const correo = (permiso: string) => new CorreoGmailApi("estudio@gmail.test", { id: "i", secreto: "s" }, permiso);
  afterEach(() => vi.unstubAllGlobals());

  it("manda el mismo mensaje que la vía normal", async () => {
    const envios = google();
    await correo("p1").enviar(MENSAJE, de);
    expect(envios).toHaveLength(1);
    expect(envios[0].texto).toContain("From: MANTOTHEPLUGG <estudio@gmail.test>");
    expect(envios[0].texto).toContain("To: ana@x.test");
    expect(envios[0].texto).toContain("Reply-To: manto@x.test");
  });

  it("si la clave ya no vale, pide otra una vez", async () => {
    const envios = google(401, 200);
    await correo("p2").enviar(MENSAJE, de);
    expect(envios.map((e) => e.clave)).toEqual(["Bearer clave-1", "Bearer clave-2"]);
  });

  it("si Gmail lo rechaza, avisa para que se reintente", async () => {
    const envios = google(429);
    await expect(correo("p3").enviar(MENSAJE, de)).rejects.toThrow("Gmail ha respondido 429");
    expect(envios).toHaveLength(1);
  });

  it("un asunto con saltos de línea no añade destinatarios", async () => {
    const envios = google();
    await correo("p4").enviar({ ...MENSAJE, asunto: "Hola\r\nBcc: otro@x.test" }, de);
    expect(envios[0].texto).not.toMatch(/^Bcc:/m);
  });
});

describe("envío de pendientes", () => {
  const con = (enviar: Correo["enviar"], ahora = HOY): Ctx => ({ ...ctx, correo: { enviar }, ahora });
  const sinEnviar = () => ctx.db.select().from(correos).where(isNull(correos.enviadoEn));

  const falla = async () => {
    throw new Error("sin conexión");
  };
  const pendiente = (clave: string) => ctx.db.insert(correos).values({ estudioId: PRIMERO, clave, para: "ana@x.test", asunto: clave, cuerpo: "a", creadoEn: HOY });

  it("si el código no sale, se dice en el momento, y no cuenta como pedido", async () => {
    for (let i = 0; i < 8; i++) await expect(pedirCodigo(con(falla), "ana@x.test")).rejects.toThrow("No hemos podido enviar el código");
    expect(await ctx.db.select().from(correos)).toEqual([]);
    const enviar = vi.fn(async () => {});
    await pedirCodigo(con(enviar), "ana@x.test");
    expect(enviar).toHaveBeenCalledTimes(1);
  });

  it("una confirmación sale cuando Gmail vuelve, horas después y una sola vez", async () => {
    await pendiente("reserva:confirmada_cliente:2");
    await enviarPendientes(con(falla));
    await enviarPendientes(con(falla, sumarHoras(HOY, 0.5)));
    expect(await correosAtascados(con(falla, sumarHoras(HOY, 0.9)))).toEqual([]);
    expect(await correosAtascados(con(falla, sumarHoras(HOY, 1.1)))).toEqual([{ estudio: PRIMERO, n: 1 }]);
    const enviar = vi.fn(async () => {});
    await enviarPendientes(con(enviar, sumarHoras(HOY, 5.5))); // Pasada la primera hora, solo al empezar cada una.
    expect(enviar).not.toHaveBeenCalled();
    await enviarPendientes(con(enviar, sumarHoras(HOY, 6.05)));
    await enviarPendientes(con(enviar, sumarHoras(HOY, 7.05)));
    expect(enviar).toHaveBeenCalledTimes(1);
    expect(await sinEnviar()).toEqual([]);
  });

  it("un código o un enlace de entrada viejos no se reenvían, y al día se deja de insistir", async () => {
    for (const clave of ["codigo:1", "enlace:1", "reserva:x"]) await pendiente(clave);
    const enviar = vi.fn(async () => {});
    await enviarPendientes(con(enviar, sumarHoras(HOY, 25)));
    expect(enviar).not.toHaveBeenCalled();
    await enviarPendientes(con(enviar, sumarHoras(HOY, 0.5)));
    expect(enviar.mock.calls.map((x) => (x as unknown as [{ clave: string }])[0].clave)).toEqual(["reserva:x"]);
  });

  it("dos pasadas a la vez no lo mandan dos veces", async () => {
    const [{ id }] = await ctx.db
      .insert(correos)
      .values({ estudioId: PRIMERO, clave: "a", para: "ana@x.test", asunto: "a", cuerpo: "a", creadoEn: HOY })
      .returning();
    const enviar = vi.fn(() => new Promise<void>((r) => setTimeout(r, 50)));
    await Promise.all([enviarPendientes(con(enviar)), enviarPendientes(con(enviar))]);
    expect(enviar).toHaveBeenCalledTimes(1);
    expect((await ctx.db.select().from(correos).where(eq(correos.id, id)))[0].enviadoEn).toEqual(HOY);
  });

  it("fuera del modo prototipo no se envía nada, aunque estén las claves de Gmail", async () => {
    vi.stubEnv("GMAIL_USUARIO", "a@gmail.test");
    vi.stubEnv("GMAIL_CLAVE", "abcd efgh ijkl mnop");
    vi.stubEnv("PROTOTIPO", "1");
    expect((await contextoDe(ctx.db, PRIMERO)).correo).toBeInstanceOf(CorreoSimulado);
    vi.stubEnv("NODE_ENV", "production");
    expect((await contextoDe(ctx.db, PRIMERO)).correo).toBeInstanceOf(CorreoGmail);
  });
});
