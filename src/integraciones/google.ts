import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { DateTime } from "luxon";
import { CalendarioDesconectado, CalendarioNoDisponible, type Calendario, type EventoCalendario } from "./calendario";

/**
 * Lo mínimo para funcionar. El primero solo dice a qué horas está ocupado, nunca con qué. El segundo permite crear un
 * calendario y tocar únicamente ese. No da acceso a sus eventos, al correo ni a otros datos.
 */
export const PERMISOS = [
  "https://www.googleapis.com/auth/calendar.freebusy",
  "https://www.googleapis.com/auth/calendar.app.created",
] as const;

export interface Credenciales {
  id: string;
  secreto: string;
}

export function leerCredenciales(): Credenciales | null {
  const id = process.env.GOOGLE_CLIENT_ID?.trim();
  const secreto = process.env.GOOGLE_CLIENT_SECRET?.trim();
  return id && secreto ? { id, secreto } : null;
}

/** Los emails pueden salir de otro proyecto de Google. Así, la verificación de este solo trata del calendario. */
export function credencialesCorreo(): Credenciales | null {
  const id = process.env.GMAIL_CLIENT_ID?.trim();
  const secreto = process.env.GMAIL_CLIENT_SECRET?.trim();
  return id && secreto ? { id, secreto } : leerCredenciales();
}
export const correoAparte = () => credencialesCorreo()?.id !== leerCredenciales()?.id;

/** Las pruebas apuntan a un Google falso. En producción se ignora. */
const googleFalso = () => (process.env.NODE_ENV === "production" ? undefined : process.env.GOOGLE_FALSO_URL);
export function direccion(real: string): string {
  const falso = googleFalso();
  return falso ? falso + new URL(real).pathname : real;
}
/** Antes de reintentar se da a Google un respiro. Con el Google falso de las pruebas, casi nada. */
const esperarReintento = () => new Promise((ok) => setTimeout(ok, googleFalso() ? 10 : 800));
const PERMITIR = () => direccion("https://accounts.google.com/o/oauth2/v2/auth");
const CLAVES = () => direccion("https://oauth2.googleapis.com/token");
const RETIRAR = () => direccion("https://oauth2.googleapis.com/revoke");
const CALENDARIOS = () => direccion("https://www.googleapis.com/calendar/v3/calendars");
const OCUPADO = () => direccion("https://www.googleapis.com/calendar/v3/freeBusy");

/** Google ya no acepta el permiso: hay que volver a darlo. */
export class PermisoRetirado extends CalendarioDesconectado {
  constructor() {
    super("Google ha dejado de aceptar el permiso. Vuelve a conectar el calendario en Ajustes.");
  }
}
/** Conectó cuando la web pedía otros permisos, o ha borrado el calendario de sesiones y no se puede rehacer solo. */
export class FaltaCalendario extends CalendarioDesconectado {
  constructor() {
    super("Falta el calendario «Sesiones» en tu cuenta de Google. Vuelve a conectar el calendario en Ajustes.");
  }
}
export class PermisoIncompleto extends Error {}

const aPermitir = (datos: Record<string, string>) => {
  const url = new URL(PERMITIR());
  url.search = new URLSearchParams({ response_type: "code", ...datos }).toString();
  return url.toString();
};

/** Para conectar el calendario. */
export const urlPermiso = (c: Credenciales, vuelta: string, estado: string, cuenta: string) =>
  aPermitir({
    client_id: c.id,
    redirect_uri: vuelta,
    scope: ["openid", "email", ...PERMISOS].join(" "),
    state: estado,
    login_hint: cuenta,
    // Sin esto, Google no da un permiso duradero o solo lo da la primera vez.
    access_type: "offline",
    prompt: "consent",
  });

/** Para entrar. Solo pide saber quién es. */
export const urlEntrada = (c: Credenciales, vuelta: string, d: { estado: string; nonce: string; verificador: string }) =>
  aPermitir({
    client_id: c.id,
    redirect_uri: vuelta,
    scope: "openid email",
    state: d.estado,
    nonce: d.nonce,
    code_challenge: createHash("sha256").update(d.verificador).digest("base64url"),
    code_challenge_method: "S256",
    prompt: "select_account",
  });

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

interface Canje {
  refresh_token?: string;
  id_token?: string;
  scope?: string;
  error?: string;
}
async function canjear(c: Credenciales, datos: Record<string, string>): Promise<Canje> {
  const r = await pedir(CLAVES(), formulario({ client_id: c.id, client_secret: c.secreto, grant_type: "authorization_code", ...datos }));
  const d = (await r.json().catch(() => ({}))) as Canje;
  if (!r.ok) throw new PermisoIncompleto(`Google ha rechazado la conexión (${d.error ?? r.status}).`);
  return d;
}

export interface Identidad {
  /** Identifica la cuenta para siempre, aunque cambie de email. */
  id: string;
  email: string;
}

/**
 * Quién ha entrado. No hace falta comprobar la firma: el dato llega directamente de Google por una conexión cifrada, no a
 * través del navegador. Sí, que sea para esta web, que no haya caducado y que el email esté comprobado.
 */
function leerIdentidad(c: Credenciales, idToken: string | undefined, nonce?: string): Identidad {
  let d: { iss?: string; aud?: string; exp?: number; sub?: string; email?: string; email_verified?: boolean; nonce?: string };
  try {
    d = JSON.parse(Buffer.from(idToken!.split(".")[1], "base64url").toString("utf8"));
  } catch {
    throw new PermisoIncompleto("Google no ha dicho qué cuenta es. Vuelve a intentarlo.");
  }
  const deGoogle = d.iss === "https://accounts.google.com" || d.iss === "accounts.google.com";
  if (!deGoogle || d.aud !== c.id || !d.exp || d.exp * 1000 < Date.now() || !d.sub || (nonce !== undefined && d.nonce !== nonce))
    throw new PermisoIncompleto("La respuesta de Google no es válida. Vuelve a intentarlo.");
  if (!d.email || d.email_verified !== true) throw new PermisoIncompleto("Esa cuenta de Google no tiene el email comprobado.");
  return { id: d.sub, email: d.email.toLowerCase() };
}

export async function identificar(c: Credenciales, codigo: string, vuelta: string, d: { nonce: string; verificador: string }) {
  const { id_token } = await canjear(c, { code: codigo, redirect_uri: vuelta, code_verifier: d.verificador });
  return leerIdentidad(c, id_token, d.nonce);
}

/** Cambia el código de la vuelta por el permiso duradero. */
export async function canjearCodigo(c: Credenciales, codigo: string, vuelta: string): Promise<{ permiso: string; cuenta: string }> {
  const d = await canjear(c, { code: codigo, redirect_uri: vuelta });
  // La persona puede desmarcar cada permiso en la pantalla de Google.
  const dados = d.scope?.split(" ") ?? [];
  if (!PERMISOS.every((p) => dados.includes(p)) || !d.refresh_token)
    throw new PermisoIncompleto("Faltan permisos del calendario. En la pantalla de Google, deja marcadas las dos casillas.");
  return { permiso: d.refresh_token, cuenta: leerIdentidad(c, d.id_token).email };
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
  start?: FechaGoogle;
  end?: FechaGoogle;
  transparency?: string;
  eventType?: string;
  attendees?: { self?: boolean; responseStatus?: string }[];
  extendedProperties?: { private?: Record<string, string> };
}
interface Lista {
  timeZone?: string;
  items?: EventoGoogle[];
  nextPageToken?: string;
}
interface Ocupacion {
  calendars?: Record<string, { busy?: { start: string; end: string }[]; errors?: unknown[] }>;
}

/** Google no contesta de una vez por más tiempo. */
const TRAMO = 60 * 86_400_000;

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
    /** El calendario de sesiones. */
    private id: string | null,
  ) {}

  /**
   * Devuelve la respuesta si va bien o si el código está entre los `admitidos`. Un tropiezo pasajero de Google (sin
   * respuesta, límite de peticiones o fallo suyo) se reintenta una vez. `reintentar` es falso en lo que no se puede repetir
   * sin riesgo de hacerlo dos veces, como crear un calendario.
   */
  private async llamar(url: string, opciones: RequestInit = {}, admitidos: number[] = [], reintentar = true): Promise<Response> {
    for (let intento = 0; ; intento++) {
      const otraVez = reintentar && intento === 0;
      let r: Response;
      try {
        r = await pedir(url, {
          ...opciones,
          headers: { Authorization: `Bearer ${await claveDeAcceso(this.credenciales, this.permiso)}`, "Content-Type": "application/json" },
        });
      } catch (e) {
        // Un permiso retirado no se arregla insistiendo.
        if (otraVez && e instanceof CalendarioNoDisponible && !(e instanceof CalendarioDesconectado)) {
          await esperarReintento();
          continue;
        }
        throw e;
      }
      if (r.ok || admitidos.includes(r.status)) return r;
      if (r.status === 401) {
        // La clave puede haberse anulado antes de tiempo: se pide otra una vez.
        olvidarClave(this.permiso!);
        if (intento === 0) continue;
        throw new PermisoRetirado();
      }
      if (otraVez && (await pasajero(r))) {
        await r.body?.cancel();
        await esperarReintento();
        continue;
      }
      console.error(`Google Calendar ha respondido ${r.status}`, (await r.text()).slice(0, 500));
      throw new CalendarioNoDisponible();
    }
  }

  /** Dentro del calendario de sesiones. Si no está, lo dice con su propio error. */
  private async enSesiones(ruta: string, opciones: RequestInit = {}, admitidos: number[] = [], reintentar = true): Promise<Response> {
    // Sin permiso, el error tiene que ser ese y no que falta el calendario.
    if (!this.credenciales || !this.permiso) throw new PermisoRetirado();
    if (!this.id) throw new FaltaCalendario();
    const r = await this.llamar(`${CALENDARIOS()}/${encodeURIComponent(this.id)}/events${ruta}`, opciones, [...admitidos, 404], reintentar);
    if (r.status === 404 && !admitidos.includes(404)) throw new FaltaCalendario();
    return r;
  }

  private async listar(filtros: Record<string, string>): Promise<{ items: EventoGoogle[]; zona: string }> {
    const items: EventoGoogle[] = [];
    let zona = "UTC";
    for (let pagina: string | undefined = ""; pagina !== undefined; ) {
      const q = new URLSearchParams({ ...filtros, ...(pagina && { pageToken: pagina }) });
      const d = (await (await this.enSesiones(`?${q}`)).json()) as Lista;
      items.push(...(d.items ?? []));
      zona = d.timeZone ?? zona;
      pagina = d.nextPageToken;
    }
    return { items, zona };
  }

  async sesiones(desde: Date, hasta: Date): Promise<EventoCalendario[]> {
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
      return [{ inicio, fin, reservaId }];
    });
  }

  /** Cuándo está ocupado en su calendario principal. Google no dice nada más. */
  private async ocupado(desde: Date, hasta: Date): Promise<EventoCalendario[]> {
    const tramos: Promise<EventoCalendario[]>[] = [];
    for (let t = desde.getTime(); t < hasta.getTime(); t += TRAMO) tramos.push(this.ocupadoEntre(new Date(t), new Date(Math.min(t + TRAMO, hasta.getTime()))));
    return (await Promise.all(tramos)).flat();
  }
  private async ocupadoEntre(desde: Date, hasta: Date): Promise<EventoCalendario[]> {
    const body = JSON.stringify({ timeMin: desde.toISOString(), timeMax: hasta.toISOString(), items: [{ id: "primary" }] });
    const d = (await (await this.llamar(OCUPADO(), { method: "POST", body })).json()) as Ocupacion;
    const [principal] = Object.values(d.calendars ?? {});
    // Sin respuesta no se sabe si está libre: es mejor no ofrecer huecos.
    if (!principal?.busy || principal.errors?.length) {
      console.error("Google no dice cuándo está ocupado", JSON.stringify(d).slice(0, 300));
      throw new CalendarioNoDisponible();
    }
    return principal.busy.map((b) => ({ inicio: new Date(b.start), fin: new Date(b.end), reservaId: null }));
  }

  async eventos(desde: Date, hasta: Date): Promise<EventoCalendario[]> {
    const [sesiones, ocupado] = await Promise.all([this.sesiones(desde, hasta), this.ocupado(desde, hasta)]);
    return [...sesiones, ...ocupado];
  }

  /** Crea el calendario de sesiones, o sigue con el que ya había si es de esta cuenta. */
  async prepararSesiones(titulo: string, zona: string): Promise<string> {
    if (this.id) {
      const r = await this.llamar(`${CALENDARIOS()}/${encodeURIComponent(this.id)}`, {}, [403, 404]);
      if (r.ok) return this.id;
    }
    const body = JSON.stringify({ summary: titulo, timeZone: zona, description: "Las sesiones que te piden por la web. Lo que apuntes aquí también quita huecos." });
    // Sin reintento: si la primera llegó y se perdió la respuesta, habría dos calendarios.
    const d = (await (await this.llamar(CALENDARIOS(), { method: "POST", body }, [], false)).json()) as { id?: string };
    if (!d.id) throw new CalendarioNoDisponible();
    return (this.id = d.id);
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
      this.enSesiones(`/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(datos) }, admitidos);
    // Con id, repetirlo no duplica: Google responde 409. Sin id, no se reintenta.
    const crear = (id?: string) =>
      this.enSesiones("", { method: "POST", body: JSON.stringify(id ? { ...datos, id } : datos) }, id ? [409] : [], id !== undefined);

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
      await this.enSesiones(`/${encodeURIComponent(e.id)}`, { method: "DELETE" }, [404, 410]);
  }
}

/**
 * Solo para quien conectó antes de existir el calendario de sesiones: quita las suyas del principal con el permiso antiguo,
 * para que no queden dos veces. Se puede borrar cuando Manto haya vuelto a conectar.
 */
export async function quitarDelPrincipal(credenciales: Credenciales, permiso: string, reservaIds: string[]) {
  const url = `${CALENDARIOS()}/primary/events`;
  const headers = { Authorization: `Bearer ${await claveDeAcceso(credenciales, permiso)}` };
  for (const id of reservaIds) {
    const r = await pedir(`${url}?${new URLSearchParams({ privateExtendedProperty: `reservaId=${id}` })}`, { headers });
    if (!r.ok) throw new CalendarioNoDisponible();
    for (const e of ((await r.json()) as Lista).items ?? []) await pedir(`${url}/${encodeURIComponent(e.id)}`, { method: "DELETE", headers });
  }
}

/** Límite de peticiones o fallo de Google: suele pasarse solo. Google también dice «límite» con un 403. */
async function pasajero(r: Response): Promise<boolean> {
  if (r.status === 429 || r.status >= 500) return true;
  return r.status === 403 && /rateLimitExceeded/i.test(await r.clone().text());
}

/** Lo que aparece como «Disponible», los cumpleaños y las invitaciones rechazadas no quitan huecos. */
function ocupa(e: EventoGoogle): boolean {
  if (e.transparency === "transparent") return false;
  if (e.eventType === "birthday" || e.eventType === "workingLocation") return false;
  return !e.attendees?.some((a) => a.self && a.responseStatus === "declined");
}
