import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AccesoDenegado, anotarUso, DIAS_SESION, leerSesion, rutaSegura, type Sesion } from "./acceso";
import { crearBase, estudioPorId, type Base, type Ctx } from "./contexto";
import { DIAS_IDENTIFICADO } from "./descargas";

const COOKIE = "sesion_estudio";
export const COOKIE_GOOGLE = "conexion_google";
const COOKIE_ENTRADA = "entrada_google";
const COOKIE_ALTA = "alta";
const COOKIE_IDENTIDAD = "descargas";

export const leerCookie = async () => (await cookies()).get(COOKIE)?.value;

const opciones = (path: string, maxAge: number) => ({
  httpOnly: true,
  sameSite: "lax" as const, // Las vueltas llegan desde google.com.
  secure: process.env.NODE_ENV === "production",
  path,
  maxAge,
});

export async function guardarCookie(valor: string) {
  (await cookies()).set(COOKIE, valor, opciones("/", DIAS_SESION * 86_400));
}

/** Une la ida a Google con la vuelta: solo dura lo que se tarda en dar el permiso. */
export async function guardarEstadoGoogle(estado: string) {
  (await cookies()).set(COOKIE_GOOGLE, estado, opciones("/panel/calendario", 600));
}

/** Por qué falló la última conexión o la última entrada, si ha sido ahora mismo. */
export const leerAvisoGoogle = async () => (await cookies()).get(`${COOKIE_GOOGLE}_aviso`)?.value;
export const leerAvisoEntrada = async () => (await cookies()).get(`${COOKIE_ENTRADA}_aviso`)?.value;
export async function guardarAvisoEntrada(aviso: string) {
  (await cookies()).set(`${COOKIE_ENTRADA}_aviso`, aviso, opciones("/", 30));
}

/** Lo que hay que recordar entre que sale hacia Google y vuelve. */
export interface Entrada {
  estado: string;
  nonce: string;
  verificador: string;
  siguiente: string;
  /** Viene de una invitación. */
  invitacion?: string;
  /** Ya estaba dentro y quiere entrar también con Google. */
  unir?: boolean;
}
export async function guardarEntrada(e: Entrada) {
  (await cookies()).set(COOKIE_ENTRADA, JSON.stringify(e), opciones("/entrar", 600));
}
/** Se lee una sola vez. */
export async function recogerEntrada(): Promise<Entrada | null> {
  const galletas = await cookies();
  const valor = galletas.get(COOKIE_ENTRADA)?.value;
  galletas.delete({ name: COOKIE_ENTRADA, path: "/entrar" });
  try {
    const e = JSON.parse(valor ?? "") as Entrada;
    return typeof e.estado === "string" && typeof e.nonce === "string" && typeof e.verificador === "string"
      ? { ...e, siguiente: rutaSegura(e.siguiente) }
      : null;
  } catch {
    return null;
  }
}

/** Mientras elige la dirección de su estudio. */
export async function guardarAlta(clave: string) {
  (await cookies()).set(COOKIE_ALTA, clave, opciones("/alta", 3600));
}
export const leerAlta = async () => (await cookies()).get(COOKIE_ALTA)?.value;
export const borrarAlta = async () => (await cookies()).delete({ name: COOKIE_ALTA, path: "/alta" });

/** Quién descarga beats en este navegador. Va atada a la página de ese estudio: los demás ni la reciben. */
export async function guardarIdentidad(slug: string, clave: string) {
  (await cookies()).set(COOKIE_IDENTIDAD, clave, opciones(`/${slug}`, DIAS_IDENTIFICADO * 86_400));
}
export const leerIdentidad = async () => (await cookies()).get(COOKIE_IDENTIDAD)?.value;
export const borrarIdentidad = async (slug: string) => (await cookies()).delete({ name: COOKIE_IDENTIDAD, path: `/${slug}` });

export const borrarCookie = async () => (await cookies()).delete(COOKIE);

async function quienEs(): Promise<{ base: Base; sesion: Sesion | null }> {
  const base = await crearBase();
  return { base, sesion: await leerSesion(base, await leerCookie()) };
}
export const sesionActual = async () => (await quienEs()).sesion;

const aEntrar = (ruta: string): never => redirect(`/panel/entrar?siguiente=${encodeURIComponent(ruta)}`);

/** Para páginas: sin sesión, lleva a la entrada y vuelve después. El estudio sale siempre de la sesión. */
export async function paginaDelProductor(ruta: string): Promise<Ctx> {
  const { base, sesion } = await quienEs();
  if (!sesion) return aEntrar(ruta);
  if (sesion.estudio === null) redirect("/admin");
  const ctx = await estudioPorId(base, sesion.estudio);
  if (!ctx) return aEntrar(ruta);
  await anotarUso(ctx);
  return ctx;
}

const CADUCADA = "Tu sesión ha terminado. Recarga la página para entrar de nuevo.";

/** Para acciones: se llama siempre, porque se pueden invocar sin pasar por la página. */
export async function contextoDelProductor(): Promise<Ctx> {
  const { base, sesion } = await quienEs();
  const ctx = sesion && sesion.estudio !== null ? await estudioPorId(base, sesion.estudio) : null;
  if (!ctx) throw new AccesoDenegado(CADUCADA);
  return ctx;
}

/** Quien administra la web. Para los demás, la página no existe. */
export async function paginaDeAdmin(): Promise<Base | null> {
  const { base, sesion } = await quienEs();
  if (!sesion) return aEntrar("/admin");
  return sesion.admin ? base : null;
}
export async function baseDeAdmin(): Promise<Base> {
  const { base, sesion } = await quienEs();
  if (!sesion?.admin) throw new AccesoDenegado(CADUCADA);
  return base;
}
