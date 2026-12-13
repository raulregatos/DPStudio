import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { PermisoIncompleto } from "@/integraciones/google";
import { coincide } from "@/servicios/claves";
import { terminarConexion } from "@/servicios/conexion";
import { mensajeDeError } from "@/servicios/formularios";
import { contextoDelProductor, COOKIE_GOOGLE } from "@/servicios/sesion-web";

export const dynamic = "force-dynamic";

/** Google devuelve aquí al productor después de dar el permiso. */
export async function GET(peticion: NextRequest) {
  const q = peticion.nextUrl.searchParams;
  const galletas = await cookies();
  const esperado = galletas.get(COOKIE_GOOGLE)?.value;
  galletas.delete({ name: COOKIE_GOOGLE, path: "/panel/calendario" });
  let aviso = "";
  try {
    const ctx = await contextoDelProductor();
    const codigo = q.get("code");
    // Solo vale la vuelta de una conexión que empezó en este navegador.
    if (!esperado || !coincide(esperado, q.get("state") ?? "")) aviso = "La conexión ha caducado. Empieza de nuevo.";
    else if (q.get("error") || !codigo) aviso = "No has dado el permiso, así que el calendario sigue sin conectar.";
    else await terminarConexion(ctx, codigo);
  } catch (e) {
    aviso = e instanceof PermisoIncompleto ? e.message : mensajeDeError(e);
  }
  const nombre = `${COOKIE_GOOGLE}_aviso`;
  if (aviso) galletas.set(nombre, aviso, { httpOnly: true, sameSite: "lax", path: "/panel", maxAge: 60 });
  else galletas.delete({ name: nombre, path: "/panel" });
  // Sin dominio: detrás de un alojamiento, el servidor solo conoce su dirección interna.
  return new NextResponse(null, { status: 307, headers: { Location: "/panel/ajustes" } });
}
