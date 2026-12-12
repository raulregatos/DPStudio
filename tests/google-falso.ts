/**
 * Imita lo que esta herramienta usa de Google: permiso, claves y eventos.
 * Sigue las reglas de la documentación y rechaza lo que Google rechazaría.
 */
import { createServer, type Server } from "node:http";

export interface EventoFalso {
  id: string;
  status: string;
  summary?: string;
  start: { date?: string; dateTime?: string };
  end: { date?: string; dateTime?: string };
  [otro: string]: unknown;
}

export class GoogleFalso {
  eventos = new Map<string, EventoFalso>();
  permisos = new Set<string>();
  claves = new Set<string>();
  /** Códigos de error que se devolverán en las próximas llamadas a eventos. */
  fallos: number[] = [];
  recupera = true;
  porPagina = 2500;
  zona = "Europe/Madrid";
  peticiones: string[] = [];
  private n = 0;
  private cliente = { id: "cliente", secreto: "secreto" };
  servidor: Server;

  constructor() {
    this.servidor = createServer(async (req, res) => {
      const trozos: Buffer[] = [];
      for await (const t of req) trozos.push(t as Buffer);
      const r = this.responder(req.method!, new URL(req.url!, "http://x"), req.headers.authorization, Buffer.concat(trozos).toString());
      res.writeHead(r.codigo, { "Content-Type": r.html ? "text/html; charset=utf-8" : "application/json" });
      res.end(r.html ?? (r.datos === undefined ? "" : JSON.stringify(r.datos)));
    });
  }

  abrir = (puerto = 0) =>
    new Promise<string>((ok) =>
      this.servidor.listen(puerto, "localhost", () => ok(`http://localhost:${(this.servidor.address() as { port: number }).port}`)),
    );

  anotar(e: Partial<EventoFalso>) {
    const id = e.id ?? `manual${this.n++}`;
    this.eventos.set(id, { status: "confirmed", start: {}, end: {}, ...e, id });
    return id;
  }
  vivos = () => [...this.eventos.values()].filter((e) => e.status !== "cancelled");

  private responder(metodo: string, url: URL, autorizacion: string | undefined, cuerpo: string): { codigo: number; datos?: unknown; html?: string } {
    const ruta = url.pathname;
    const q = url.searchParams;
    const error = (codigo: number, reason: string) => ({ codigo, datos: { error: { code: codigo, errors: [{ reason }] } } });
    this.peticiones.push(`${metodo} ${ruta}`);

    if (ruta === "/control") {
      const orden = JSON.parse(cuerpo);
      if (orden.anotar) this.anotar(orden.anotar);
      if (orden.retirar) {
        this.permisos.clear();
        this.claves.clear();
      }
      return { codigo: 200, datos: { vivos: this.vivos() } };
    }
    if (ruta === "/o/oauth2/v2/auth") {
      const vuelta = (extra: Record<string, string>) =>
        `${q.get("redirect_uri")}?${new URLSearchParams({ state: q.get("state") ?? "", ...extra })}`.replaceAll("&", "&amp;");
      const bien = q.get("access_type") === "offline" && q.get("prompt") === "consent" && q.get("client_id") === this.cliente.id;
      return bien
        ? { codigo: 200, html: `<h1>Google de prueba</h1><a href="${vuelta({ code: "bueno" })}">Permitir</a> <a href="${vuelta({ code: "parcial" })}">Desmarcar el permiso</a> <a href="${vuelta({ error: "access_denied" })}">Cancelar</a>` }
        : { codigo: 400, html: "Petición mal hecha" };
    }
    if (ruta === "/token") {
      const d = new URLSearchParams(cuerpo);
      if (d.get("client_id") !== this.cliente.id || d.get("client_secret") !== this.cliente.secreto)
        return { codigo: 401, datos: { error: "invalid_client" } };
      const clave = `clave${this.n++}`;
      const scope = "https://www.googleapis.com/auth/calendar.events.owned";
      if (d.get("grant_type") === "authorization_code") {
        if (!d.get("redirect_uri")?.endsWith("/panel/calendario/vuelta")) return { codigo: 400, datos: { error: "redirect_uri_mismatch" } };
        if (d.get("code") === "parcial") return { codigo: 200, datos: { access_token: clave, scope: "openid", refresh_token: "x" } };
        if (d.get("code") !== "bueno") return { codigo: 400, datos: { error: "invalid_grant" } };
        const permiso = `permiso${this.n++}`;
        this.permisos.add(permiso);
        this.claves.add(clave);
        return { codigo: 200, datos: { access_token: clave, expires_in: 3599, refresh_token: permiso, scope, token_type: "Bearer" } };
      }
      if (!this.permisos.has(d.get("refresh_token") ?? "")) return { codigo: 400, datos: { error: "invalid_grant" } };
      this.claves.add(clave);
      return { codigo: 200, datos: { access_token: clave, expires_in: 3599, scope, token_type: "Bearer" } };
    }
    if (ruta === "/revoke") {
      this.permisos.delete(new URLSearchParams(cuerpo).get("token") ?? "");
      return { codigo: 200, datos: {} };
    }

    const base = "/calendar/v3/calendars/primary/events";
    if (!ruta.startsWith(base)) return error(404, "notFound");
    const fallo = this.fallos.shift();
    if (fallo) return error(fallo, "backendError");
    if (!this.claves.has(autorizacion?.replace("Bearer ", "") ?? "")) return error(401, "authError");
    const id = ruta.slice(base.length + 1);

    if (metodo === "GET") {
      const ms = (f: EventoFalso["start"]) => Date.parse(f.dateTime ?? `${f.date}T00:00:00Z`);
      const propiedad = q.get("privateExtendedProperty")?.split("=");
      const todos = this.vivos().filter((e) => {
        const p = e.extendedProperties as { private?: Record<string, string> } | undefined;
        if (propiedad && p?.private?.[propiedad[0]] !== propiedad[1]) return false;
        if (q.has("timeMin") && ms(e.end) <= Date.parse(q.get("timeMin")!)) return false;
        return !(q.has("timeMax") && ms(e.start) >= Date.parse(q.get("timeMax")!));
      });
      const desde = Number(q.get("pageToken") ?? 0);
      const hasta = desde + Math.min(this.porPagina, Number(q.get("maxResults") ?? 250));
      return {
        codigo: 200,
        datos: {
          summary: "alex@gmail.test", timeZone: this.zona, items: todos.slice(desde, hasta),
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
      if (d.id !== undefined && this.eventos.has(d.id)) return error(409, "duplicate");
      const nuevo = this.anotar({ ...d, id: d.id ?? `creado${this.n++}` });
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
