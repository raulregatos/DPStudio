import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AccesoDenegado, DIAS_SESION, sesionValida } from "./acceso";
import { crearContexto, type Ctx } from "./contexto";

const COOKIE = "sesion_estudio";
export const COOKIE_GOOGLE = "conexion_google";

export const leerCookie = async () => (await cookies()).get(COOKIE)?.value;

export async function guardarCookie(valor: string) {
  (await cookies()).set(COOKIE, valor, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: DIAS_SESION * 86_400,
  });
}

/** Une la ida a Google con la vuelta: solo dura lo que se tarda en dar el permiso. */
export async function guardarEstadoGoogle(estado: string) {
  (await cookies()).set(COOKIE_GOOGLE, estado, {
    httpOnly: true,
    sameSite: "lax", // La vuelta llega desde google.com.
    secure: process.env.NODE_ENV === "production",
    path: "/panel/calendario",
    maxAge: 600,
  });
}

/** Por qué falló la última conexión, si ha sido ahora mismo. */
export const leerAvisoGoogle = async () => (await cookies()).get(`${COOKIE_GOOGLE}_aviso`)?.value;

export const borrarCookie = async () => (await cookies()).delete(COOKIE);

/** Para páginas: sin sesión, lleva a la entrada y vuelve después. */
export async function paginaDelProductor(ruta: string): Promise<Ctx> {
  const ctx = await crearContexto();
  if (!(await sesionValida(ctx, await leerCookie()))) redirect(`/panel/entrar?siguiente=${encodeURIComponent(ruta)}`);
  return ctx;
}

/** Para acciones: se llama siempre, porque se pueden invocar sin pasar por la página. */
export async function contextoDelProductor(): Promise<Ctx> {
  const ctx = await crearContexto();
  if (!(await sesionValida(ctx, await leerCookie())))
    throw new AccesoDenegado("Tu sesión ha terminado. Recarga la página para entrar de nuevo.");
  return ctx;
}
