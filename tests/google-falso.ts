/**
 * Imita lo que esta herramienta usa de Google: quién entra, permisos, claves, horas ocupadas y calendarios propios.
 * Sigue las reglas de la documentación y rechaza lo que Google rechazaría.
 */
import { createHash } from "node:crypto";
import { createServer, type Server } from "node:http";

export interface EventoFalso {
  id: string;
  /** «primary» es el suyo; los demás los ha creado la web. */
  calendario: string;
  status: string;
  summary?: string;
  start: { date?: string; dateTime?: string };
  end: { date?: string; dateTime?: string };
  [otro: string]: unknown;
}

const PERMISOS = "https://www.googleapis.com/auth/calendar.freebusy https://www.googleapis.com/auth/calendar.app.created";

/** La clave de API de las pruebas, para leer carpetas públicas de Drive. */
export const CLAVE_DRIVE = "clave-de-prueba";
export const CARPETA_BEATS = "carpetaDeBeatsDePrueba";

/** Un audio de verdad, corto: un pitido de unos segundos en WAV. */
export function audioDePrueba(segundos = 2, hz = 440) {
  const muestras = 8000 * segundos;
  const b = Buffer.alloc(44 + muestras * 2);
  b.write("RIFF", 0);
  b.writeUInt32LE(36 + muestras * 2, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(8000, 24);
  b.writeUInt32LE(16000, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write("data", 36);
  b.writeUInt32LE(muestras * 2, 40);
  for (let i = 0; i < muestras; i++) b.writeInt16LE(Math.round(Math.sin((2 * Math.PI * hz * i) / 8000) * 3000), 44 + i * 2);
  return b;
}

export class GoogleFalso {
  eventos = new Map<string, EventoFalso>();
  calendarios = new Set<string>();
  /** Lo que dirá de quien entra. Para probar respuestas manipuladas. */
  identidad: Record<string, unknown> = {};
  permisos = new Set<string>();
  claves = new Set<string>();
  /** Claves de quien conectó con el permiso de antes. */
  antiguas = new Set<string>();
  /** Códigos de error que se devolverán en las próximas llamadas a eventos. */
  fallos: number[] = [];
  /** Mientras sea cierto, el calendario no funciona: ni reintentando. */
  caido = false;
  recupera = true;
  porPagina = 2500;
  zona = "Europe/Madrid";
  peticiones: string[] = [];
  /** Carpetas públicas de Drive y lo que hay en ellas, lo más reciente primero. Las demás no existen o son privadas. */
  carpetas = new Map<string, { id: string; name: string; mimeType: string; modifiedTime?: string }[]>([
    [
      CARPETA_BEATS,
      [
        { id: "beatNocheDePrueba1", name: "Noche Trap - 140 BPM - Am.mp3", mimeType: "audio/mpeg", modifiedTime: "2026-12-10T18:00:00.000Z" },
        { id: "notasDeLaCarpeta01", name: "Notas", mimeType: "application/vnd.google-apps.document" },
        { id: "beatMananaDePrueba", name: "Mañana Dancehall 90 BPM.wav", mimeType: "audio/wav", modifiedTime: "2026-06-02T10:00:00.000Z" },
        { id: "beatTardeDePrueba1", name: "Tarde.mp3", mimeType: "audio/mpeg" },
      ],
    ],
  ]);
  /** Como hace Google: niega el audio a otra web que lo incrusta. Para probar el puente. */
  bloquearIncrustado = false;
  private n = 0;
  private cliente = { id: "cliente", secreto: "secreto" };
  servidor: Server;

  constructor() {
    this.servidor = createServer(async (req, res) => {
      const trozos: Buffer[] = [];
      for await (const t of req) trozos.push(t as Buffer);
      if (this.audio(req, res)) return;
      this.origen = req.headers.referer;
      const r = this.responder(req.method!, new URL(req.url!, "http://x"), req.headers.authorization, Buffer.concat(trozos).toString());
      res.writeHead(r.codigo, { "Content-Type": r.html ? "text/html; charset=utf-8" : "application/json" });
      res.end(r.html ?? (r.datos === undefined ? "" : JSON.stringify(r.datos)));
    });
  }

  private origen: string | undefined;
  /** Lo que se escucha. Como Google: por partes, y solo de las carpetas públicas. */
  private audio(req: import("node:http").IncomingMessage, res: import("node:http").ServerResponse) {
    const url = new URL(req.url!, "http://x");
    if (url.pathname === "/uc" && url.searchParams.get("export") === "download") return this.bajar(url.searchParams.get("id") ?? "", res);
    const id = url.pathname.match(/^\/drive\/v3\/files\/([^/]+)$/)?.[1];
    if (!id || url.searchParams.get("alt") !== "media") return false;
    // Google lo niega a otras webs. Aquí todo es localhost, así que basta con que lo pida un navegador.
    const navegador = req.headers["sec-fetch-site"] !== undefined;
    this.peticiones.push(`AUDIO ${id} ${navegador ? "navegador" : "servidor"}`);
    const publico = [...this.carpetas.values()].some((a) => a.some((x) => x.id === id && x.mimeType.startsWith("audio/")));
    const bloqueado = this.bloquearIncrustado && navegador;
    if (url.searchParams.get("key") !== CLAVE_DRIVE || !req.headers.referer || bloqueado || !publico) {
      res.writeHead(publico ? 403 : 404, { "Content-Type": "text/html" });
      res.end("<h1>Error</h1>");
      return true;
    }
    const datos = audioDePrueba(id.includes("Manana") ? 3 : 2);
    const rango = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
    const [desde, hasta] = rango ? [Number(rango[1]), Math.min(Number(rango[2] || datos.length - 1), datos.length - 1)] : [0, datos.length - 1];
    res.writeHead(rango ? 206 : 200, {
      "Content-Type": "audio/wav",
      "Accept-Ranges": "bytes",
      "Content-Length": hasta - desde + 1,
      "Access-Control-Allow-Origin": "*",
      ...(rango && { "Content-Range": `bytes ${desde}-${hasta}/${datos.length}` }),
    });
    res.end(datos.subarray(desde, hasta + 1));
    return true;
  }

  /** Lo que se descarga: sin clave, y como adjunto con su nombre. */
  private bajar(id: string, res: import("node:http").ServerResponse) {
    const archivo = [...this.carpetas.values()].flat().find((x) => x.id === id && x.mimeType.startsWith("audio/"));
    this.peticiones.push(`DESCARGA ${id}`);
    if (!archivo) {
      res.writeHead(404, { "Content-Type": "text/html" });
      res.end("<h1>Error</h1>");
      return true;
    }
    res.writeHead(200, { "Content-Type": archivo.mimeType, "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(archivo.name)}` });
    res.end(audioDePrueba());
    return true;
  }

  abrir = (puerto = 0) =>
    new Promise<string>((ok) =>
      this.servidor.listen(puerto, "localhost", () => ok(`http://localhost:${(this.servidor.address() as { port: number }).port}`)),
    );

  anotar(e: Partial<EventoFalso>) {
    const id = e.id ?? `manual${this.n++}`;
    this.eventos.set(id, { calendario: "primary", status: "confirmed", start: {}, end: {}, ...e, id });
    return id;
  }
  private todos = () => [...this.eventos.values()].filter((e) => e.status !== "cancelled");
  /** Lo que la web ha apuntado en sus calendarios. */
  vivos = () => this.todos().filter((e) => e.calendario !== "primary" && this.calendarios.has(e.calendario));
  enPrincipal = () => this.todos().filter((e) => e.calendario === "primary");

  private idToken(email: string, extra: Record<string, unknown> = {}) {
    const datos = {
      iss: "https://accounts.google.com", aud: this.cliente.id, exp: Math.floor(Date.now() / 1000) + 3600, sub: `cuenta-${email}`, email,
      email_verified: !email.startsWith("sincomprobar"), ...extra, ...this.identidad,
    };
    return `x.${Buffer.from(JSON.stringify(datos)).toString("base64url")}.firma`;
  }
  private ms(f: EventoFalso["start"]) {
    if (f.dateTime) return Date.parse(f.dateTime);
    // Los de todo el día van de medianoche a medianoche en la zona del calendario. En invierno, en Madrid, una hora antes.
    return Date.parse(`${f.date}T00:00:00${this.zona === "Europe/Madrid" ? "+01:00" : "Z"}`);
  }

  private responder(metodo: string, url: URL, autorizacion: string | undefined, cuerpo: string): { codigo: number; datos?: unknown; html?: string } {
    const ruta = url.pathname;
    const q = url.searchParams;
    const error = (codigo: number, reason: string) => ({ codigo, datos: { error: { code: codigo, errors: [{ reason }] } } });
    this.peticiones.push(`${metodo} ${ruta}`);

    if (ruta === "/control") {
      const orden = JSON.parse(cuerpo);
      if (orden.anotar) this.anotar(orden.anotar);
      if (orden.bloquearIncrustado !== undefined) this.bloquearIncrustado = orden.bloquearIncrustado;
      if (orden.carpeta) this.carpetas.set(orden.carpeta.id, orden.carpeta.archivos);
      if (orden.borrarCalendarios) this.calendarios.clear();
      if (orden.retirar) {
        this.permisos.clear();
        this.claves.clear();
      }
      return { codigo: 200, datos: { vivos: this.vivos() } };
    }
    if (ruta === "/o/oauth2/v2/auth") {
      const vuelta = (extra: Record<string, string>) =>
        `${q.get("redirect_uri")}?${new URLSearchParams({ state: q.get("state") ?? "", ...extra })}`.replaceAll("&", "&amp;");
      if (q.get("scope") === "openid email") {
        // Entrar: la cuenta, el nonce y el reto viajan en el código, que Google guardaría en su casa.
        const codigo = (email: string) => `entrada|${email}|${q.get("nonce")}|${q.get("code_challenge")}`;
        const bien = q.get("code_challenge_method") === "S256" && q.get("nonce") && q.get("client_id") === this.cliente.id;
        const cuentas = ["productor@ejemplo.test", "admin@ejemplo.test", "nuevo@gmail.test", "otro@gmail.test", "sincomprobar@gmail.test"];
        return bien
          ? { codigo: 200, html: `<h1>Google de prueba</h1>${cuentas.map((e) => `<p><a href="${vuelta({ code: codigo(e) })}">${e}</a></p>`).join("")}<a href="${vuelta({ error: "access_denied" })}">Cancelar</a>` }
          : { codigo: 400, html: "Petición mal hecha" };
      }
      const bien =
        q.get("access_type") === "offline" && q.get("prompt") === "consent" && q.get("client_id") === this.cliente.id && q.get("scope") === `openid email ${PERMISOS}`;
      return bien
        ? { codigo: 200, html: `<h1>Google de prueba</h1><a href="${vuelta({ code: "bueno" })}">Permitir</a> <a href="${vuelta({ code: "parcial" })}">Desmarcar el permiso</a> <a href="${vuelta({ error: "access_denied" })}">Cancelar</a>` }
        : { codigo: 400, html: "Petición mal hecha" };
    }
    if (ruta === "/token") {
      const d = new URLSearchParams(cuerpo);
      if (d.get("client_id") !== this.cliente.id || d.get("client_secret") !== this.cliente.secreto)
        return { codigo: 401, datos: { error: "invalid_client" } };
      const clave = `clave${this.n++}`;
      const scope = `openid email ${PERMISOS}`;
      if (d.get("grant_type") === "authorization_code") {
        if (d.get("code")?.startsWith("entrada|")) {
          const [, email, nonce, reto] = d.get("code")!.split("|");
          const bien = d.get("redirect_uri")?.endsWith("/entrar/vuelta") && createHash("sha256").update(d.get("code_verifier") ?? "").digest("base64url") === reto;
          return bien ? { codigo: 200, datos: { access_token: clave, scope: "openid email", id_token: this.idToken(email, { nonce }) } } : { codigo: 400, datos: { error: "invalid_grant" } };
        }
        if (!d.get("redirect_uri")?.endsWith("/panel/calendario/vuelta")) return { codigo: 400, datos: { error: "redirect_uri_mismatch" } };
        if (d.get("code") === "parcial") return { codigo: 200, datos: { access_token: clave, scope: `openid ${PERMISOS.split(" ")[0]}`, refresh_token: "x" } };
        if (d.get("code") !== "bueno") return { codigo: 400, datos: { error: "invalid_grant" } };
        const permiso = `permiso${this.n++}`;
        this.permisos.add(permiso);
        this.claves.add(clave);
        return { codigo: 200, datos: { access_token: clave, expires_in: 3599, refresh_token: permiso, scope, token_type: "Bearer", id_token: this.idToken("alex@gmail.test") } };
      }
      if (!this.permisos.has(d.get("refresh_token") ?? "")) return { codigo: 400, datos: { error: "invalid_grant" } };
      if (d.get("refresh_token") === "permiso-antiguo") this.antiguas.add(clave);
      this.claves.add(clave);
      return { codigo: 200, datos: { access_token: clave, expires_in: 3599, scope, token_type: "Bearer" } };
    }
    if (ruta === "/revoke") {
      this.permisos.delete(new URLSearchParams(cuerpo).get("token") ?? "");
      return { codigo: 200, datos: {} };
    }

    if (ruta === "/drive/v3/files" && metodo === "GET") {
      // La clave solo vale desde las direcciones de la web: sin origen, Google la rechaza.
      if (q.get("key") !== CLAVE_DRIVE || !this.origen) return error(403, "forbidden");
      const carpeta = q.get("q")?.match(/^'([^']+)' in parents and trashed = false$/)?.[1];
      const archivos = carpeta && this.carpetas.get(carpeta);
      if (!archivos) return error(404, "notFound");
      return { codigo: 200, datos: { files: archivos } };
    }

    const fallo = ruta.startsWith("/calendar/") ? (this.caido ? 503 : this.fallos.shift()) : undefined;
    if (fallo) return error(fallo, "backendError");
    if (!this.claves.has(autorizacion?.replace("Bearer ", "") ?? "")) return error(401, "authError");

    if (ruta === "/calendar/v3/freeBusy" && metodo === "POST") {
      const d = JSON.parse(cuerpo) as { timeMin: string; timeMax: string; items: { id: string }[] };
      const [desde, hasta] = [Date.parse(d.timeMin), Date.parse(d.timeMax)];
      if (!(hasta > desde) || hasta - desde > 62 * 86_400_000) return error(400, "timeRangeTooLong");
      const ocupa = (e: EventoFalso) =>
        e.transparency !== "transparent" && e.eventType !== "birthday" &&
        !(e.attendees as { self?: boolean; responseStatus?: string }[] | undefined)?.some((a) => a.self && a.responseStatus === "declined");
      const busy = this.enPrincipal()
        .filter((e) => ocupa(e) && this.ms(e.end) > desde && this.ms(e.start) < hasta)
        .map((e) => ({ start: new Date(Math.max(this.ms(e.start), desde)).toISOString(), end: new Date(Math.min(this.ms(e.end), hasta)).toISOString() }));
      return { codigo: 200, datos: { calendars: { [d.items[0].id]: { busy } } } };
    }
    if (ruta === "/calendar/v3/calendars" && metodo === "POST") {
      const d = JSON.parse(cuerpo) as { summary?: string };
      if (!d.summary) return error(400, "required");
      const id = `sesiones${this.n++}@group.calendar.google.com`;
      this.calendarios.add(id);
      return { codigo: 200, datos: { id, summary: d.summary } };
    }
    const partes = ruta.match(/^\/calendar\/v3\/calendars\/([^/]+)(?:\/events(?:\/(.+))?)?$/);
    const calendario = decodeURIComponent(partes?.[1] ?? "");
    // El permiso antiguo llegaba al principal; con los de ahora solo se toca lo que crea la web.
    if (!partes || !(this.calendarios.has(calendario) || (calendario === "primary" && this.antiguas.has(autorizacion!.replace("Bearer ", "")))))
      return error(404, "notFound");
    if (!ruta.includes("/events")) return { codigo: 200, datos: { id: calendario } };
    const id = partes[2] ?? "";

    if (metodo === "GET") {
      const propiedad = q.get("privateExtendedProperty")?.split("=");
      const todos = this.todos().filter((e) => {
        if (e.calendario !== calendario) return false;
        const p = e.extendedProperties as { private?: Record<string, string> } | undefined;
        if (propiedad && p?.private?.[propiedad[0]] !== propiedad[1]) return false;
        if (q.has("timeMin") && this.ms(e.end) <= Date.parse(q.get("timeMin")!)) return false;
        return !(q.has("timeMax") && this.ms(e.start) >= Date.parse(q.get("timeMax")!));
      });
      const desde = Number(q.get("pageToken") ?? 0);
      const hasta = desde + Math.min(this.porPagina, Number(q.get("maxResults") ?? 250));
      return {
        codigo: 200,
        datos: {
          timeZone: this.zona, items: todos.slice(desde, hasta),
          ...(hasta < todos.length ? { nextPageToken: String(hasta) } : { nextSyncToken: "s" }),
        },
      };
    }
    if (metodo === "DELETE") {
      const e = this.eventos.get(id);
      if (!e) return error(404, "notFound");
      if (e.status === "cancelled") return error(410, "deleted");
      e.status = "cancelled";
      return { codigo: 204 };
    }
    const d = JSON.parse(cuerpo) as EventoFalso;
    const conZona = (f?: { dateTime?: string }) => /(Z|[+-]\d\d:\d\d)$/.test(f?.dateTime ?? "");
    if (!conZona(d.start) || !conZona(d.end) || Date.parse(d.end.dateTime!) <= Date.parse(d.start.dateTime!))
      return error(400, "timeRangeEmpty");
    if (metodo === "POST") {
      if (d.id !== undefined && !/^[a-v0-9]{5,1024}$/.test(d.id)) return error(400, "invalid");
      if (d.id !== undefined && this.eventos.get(d.id)?.calendario === calendario) return error(409, "duplicate");
      const nuevo = this.anotar({ ...d, calendario, id: d.id ?? `creado${this.n++}` });
      return { codigo: 200, datos: this.eventos.get(nuevo) };
    }
    const e = this.eventos.get(id);
    if (!e || (e.status === "cancelled" && !this.recupera)) return error(404, "notFound");
    Object.assign(e, d, { id });
    return { codigo: 200, datos: e };
  }
}

// Como programa suelto, para el recorrido en navegador.
if (process.argv[1]?.endsWith("google-falso.ts")) {
  const google = new GoogleFalso();
  console.log(await google.abrir(Number(process.env.PUERTO_GOOGLE)));
}
