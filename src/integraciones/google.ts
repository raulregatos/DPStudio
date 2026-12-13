import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { DateTime } from "luxon";
import { CalendarioNoDisponible, type Calendario, type EventoCalendario } from "./calendario";

/** Ver y editar eventos de los calendarios propios. No da acceso al correo ni a otros datos. */
export const PERMISO = "https://www.googleapis.com/auth/calendar.events.owned";

export interface Credenciales {
  id: string;
  secreto: string;
}

export function leerCredenciales(): Credenciales | null {
  const id = process.env.GOOGLE_CLIENT_ID?.trim();
  const secreto = process.env.GOOGLE_CLIENT_SECRET?.trim();
  return id && secreto ? { id, secreto } : null;
}

/** Las pruebas apuntan a un Google falso. En producción se ignora. */
function direccion(real: string): string {
  const falso = process.env.NODE_ENV === "production" ? undefined : process.env.GOOGLE_FALSO_URL;
  return falso ? falso + new URL(real).pathname : real;
}
const PERMITIR = () => direccion("https://accounts.google.com/o/oauth2/v2/auth");
const CLAVES = () => direccion("https://oauth2.googleapis.com/token");
const RETIRAR = () => direccion("https://oauth2.googleapis.com/revoke");
const EVENTOS = () => direccion("https://www.googleapis.com/calendar/v3/calendars/primary/events");

/** Google ya no acepta el permiso: hay que volver a darlo. */
export class PermisoRetirado extends CalendarioNoDisponible {
  constructor() {
    super("Google ha dejado de aceptar el permiso. Vuelve a conectar el calendario en Ajustes.");
  }
}
export class PermisoIncompleto extends Error {}

export function urlPermiso(c: Credenciales, vuelta: string, estado: string): string {
  const url = new URL(PERMITIR());
  url.search = new URLSearchParams({
    client_id: c.id,
    redirect_uri: vuelta,
    response_type: "code",
    scope: PERMISO,
    state: estado,
    // Sin esto, Google no da un permiso duradero o solo lo da la primera vez.
    access_type: "offline",
    prompt: "consent",
  }).toString();
  return url.toString();
}

export async function pedir(url: string, opciones: RequestInit): Promise<Response> {
  try {
    return await fetch(url, { ...opciones, cache: "no-store", signal: AbortSignal.timeout(10_000) });
  } catch (e) {
    console.error("Google no responde", e instanceof Error ? e.message : e);
    throw new CalendarioNoDisponible();
  }
}

const formulario = (datos: Record<string, string>): RequestInit => ({
  method: "POST",
  body: new URLSearchParams(datos),
});

/** Cambia el código de la vuelta por el permiso duradero. */
export async function canjearCodigo(c: Credenciales, codigo: string, vuelta: string): Promise<string> {
  const r = await pedir(
    CLAVES(),
    formulario({
      client_id: c.id, client_secret: c.secreto, code: codigo, redirect_uri: vuelta, grant_type: "authorization_code",
    }),
  );
  const d = (await r.json().catch(() => ({}))) as { refresh_token?: string; scope?: string; error?: string };
  if (!r.ok) throw new PermisoIncompleto(`Google ha rechazado la conexión (${d.error ?? r.status}).`);
  // La persona puede desmarcar el permiso en la pantalla de Google.
  if (!d.scope?.split(" ").includes(PERMISO) || !d.refresh_token)
    throw new PermisoIncompleto("Falta el permiso para ver y editar tus eventos. Acéptalo en la pantalla de Google.");
  return d.refresh_token;
}

export async function retirarPermiso(permiso: string) {
  await pedir(RETIRAR(), formulario({ token: permiso }));
}

// La clave sale de las credenciales, que están fuera de la base de datos: con una copia de los datos no basta.
const claveDe = (c: Credenciales) => createHash("sha256").update(`permiso:${c.secreto}`).digest();

export function cifrar(c: Credenciales, texto: string): string {
  const iv = randomBytes(12);
  const x = createCipheriv("aes-256-gcm", claveDe(c), iv);
  const datos = Buffer.concat([x.update(texto, "utf8"), x.final()]);
  return Buffer.concat([iv, x.getAuthTag(), datos]).toString("base64url");
}

/** Nulo si las credenciales han cambiado desde que se guardó. */
export function descifrar(c: Credenciales, cifrado: string): string | null {
  try {
    const b = Buffer.from(cifrado, "base64url");
    const x = createDecipheriv("aes-256-gcm", claveDe(c), b.subarray(0, 12));
    x.setAuthTag(b.subarray(12, 28));
    return Buffer.concat([x.update(b.subarray(28)), x.final()]).toString("utf8");
  } catch {
    return null;
  }
}

interface FechaGoogle {
  date?: string;
  dateTime?: string;
}
interface EventoGoogle {
  id: string;
  status?: string;
  summary?: string;
  start?: FechaGoogle;
  end?: FechaGoogle;
  transparency?: string;
  eventType?: string;
  attendees?: { self?: boolean; responseStatus?: string }[];
  extendedProperties?: { private?: Record<string, string> };
}
interface Lista {
  summary?: string;
  timeZone?: string;
  items?: EventoGoogle[];
  nextPageToken?: string;
}

// Claves de una hora, compartidas entre peticiones. Van con el reloj real, no con el de pruebas.
const claves = new Map<string, { valor: string; caduca: number }>();

/** Cambia el permiso duradero por una clave de una hora. */
export async function claveDeAcceso(credenciales: Credenciales | null, permiso: string | null): Promise<string> {
  if (!credenciales || !permiso) throw new PermisoRetirado();
  const guardada = claves.get(permiso);
  if (guardada && guardada.caduca > Date.now()) return guardada.valor;
  const r = await pedir(
    CLAVES(),
    formulario({ client_id: credenciales.id, client_secret: credenciales.secreto, refresh_token: permiso, grant_type: "refresh_token" }),
  );
  const d = (await r.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error?: string };
  if (d.error === "invalid_grant" || d.error === "invalid_client" || d.error === "unauthorized_client") throw new PermisoRetirado();
  if (!r.ok || !d.access_token) throw new CalendarioNoDisponible();
  claves.set(permiso, { valor: d.access_token, caduca: Date.now() + ((d.expires_in ?? 3600) - 60) * 1000 });
  return d.access_token;
}
export const olvidarClave = (permiso: string) => claves.delete(permiso);

export class CalendarioGoogle implements Calendario {
  constructor(
    private credenciales: Credenciales | null,
    private permiso: string | null,
  ) {}

  /** Devuelve la respuesta si va bien o si el código está entre los `admitidos`. */
  private async llamar(ruta: string, opciones: RequestInit = {}, admitidos: number[] = []): Promise<Response> {
    for (let intento = 0; ; intento++) {
      const r = await pedir(EVENTOS() + ruta, {
        ...opciones,
        headers: { Authorization: `Bearer ${await claveDeAcceso(this.credenciales, this.permiso)}`, "Content-Type": "application/json" },
      });
      if (r.ok || admitidos.includes(r.status)) return r;
      if (r.status === 401) {
        // La clave puede haberse anulado antes de tiempo: se pide otra una vez.
        olvidarClave(this.permiso!);
        if (intento === 0) continue;
        throw new PermisoRetirado();
      }
      console.error(`Google Calendar ha respondido ${r.status}`, (await r.text()).slice(0, 500));
      throw new CalendarioNoDisponible();
    }
  }

  private async listar(filtros: Record<string, string>): Promise<{ items: EventoGoogle[]; zona: string; nombre: string }> {
    const items: EventoGoogle[] = [];
    let zona = "UTC";
    let nombre = "";
    for (let pagina: string | undefined = ""; pagina !== undefined; ) {
      const q = new URLSearchParams({ ...filtros, ...(pagina && { pageToken: pagina }) });
      const d = (await (await this.llamar(`?${q}`)).json()) as Lista;
      items.push(...(d.items ?? []));
      zona = d.timeZone ?? zona;
      nombre = d.summary ?? nombre;
      pagina = d.nextPageToken;
    }
    return { items, zona, nombre };
  }

  async eventos(desde: Date, hasta: Date): Promise<EventoCalendario[]> {
    const { items, zona } = await this.listar({
      timeMin: desde.toISOString(),
      timeMax: hasta.toISOString(),
      singleEvents: "true", // Cada repetición, como un evento suelto.
      maxResults: "2500",
    });
    const fecha = (f?: FechaGoogle) =>
      f?.dateTime ? new Date(f.dateTime) : f?.date ? DateTime.fromISO(f.date, { zone: zona }).toJSDate() : null;
    return items.flatMap((e) => {
      const inicio = fecha(e.start);
      const fin = fecha(e.end);
      const reservaId = e.extendedProperties?.private?.reservaId ?? null;
      if (!inicio || !fin || e.status === "cancelled") return [];
      if (!reservaId && !ocupa(e)) return [];
      return [{ id: e.id, titulo: e.summary || "Ocupado", inicio, fin, reservaId }];
    });
  }

  /** Nombre del calendario principal, que suele ser el email de la cuenta. Sirve también de comprobación. */
  async nombre(): Promise<string> {
    return (await this.listar({ maxResults: "1", timeMin: new Date().toISOString(), timeMax: new Date(Date.now() + 60_000).toISOString() })).nombre;
  }

  private async deReserva(reservaId: string): Promise<EventoGoogle[]> {
    const { items } = await this.listar({ privateExtendedProperty: `reservaId=${reservaId}`, maxResults: "50" });
    return items.filter((e) => e.status !== "cancelled");
  }

  async guardar(e: Parameters<Calendario["guardar"]>[0]) {
    const datos = {
      summary: e.titulo,
      description: `${e.cliente}\n\nVer y responder: ${e.enlace}`,
      start: { dateTime: e.inicio.toISOString() },
      end: { dateTime: e.fin.toISOString() },
      status: "confirmed",
      transparency: "opaque",
      extendedProperties: { private: { reservaId: e.reservaId } },
    };
    const cambiar = (id: string, admitidos: number[] = []) =>
      this.llamar(`/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(datos) }, admitidos);
    const crear = (id?: string) =>
      this.llamar("", { method: "POST", body: JSON.stringify(id ? { ...datos, id } : datos) }, id ? [409] : []);

    const [existente] = await this.deReserva(e.reservaId);
    if (existente) {
      await cambiar(existente.id);
      return;
    }
    // El id sale de la reserva, así que dos envíos a la vez no crean dos eventos.
    const id = e.reservaId.replaceAll("-", "");
    if ((await crear(id)).ok) return;
    // Ese id ya se usó: es un evento que el productor borró. Se recupera y, si Google no deja, se crea otro.
    const r = await cambiar(id, [400, 403, 404, 409, 410]);
    const recuperado = r.ok && ((await r.json()) as EventoGoogle).status === "confirmed";
    if (!recuperado) await crear();
  }

  async borrar(reservaId: string) {
    for (const e of await this.deReserva(reservaId))
      await this.llamar(`/${encodeURIComponent(e.id)}`, { method: "DELETE" }, [404, 410]);
  }
}

/** Lo que aparece como «Disponible», los cumpleaños y las invitaciones rechazadas no quitan huecos. */
function ocupa(e: EventoGoogle): boolean {
  if (e.transparency === "transparent") return false;
  if (e.eventType === "birthday" || e.eventType === "workingLocation") return false;
  return !e.attendees?.some((a) => a.self && a.responseStatus === "declined");
}
