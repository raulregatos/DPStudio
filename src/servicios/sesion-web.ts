import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AccesoDenegado, DIAS_SESION, sesionValida } from "./acceso";
import { crearContexto, type Ctx } from "./contexto";

const COOKIE = "sesion_estudio";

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
