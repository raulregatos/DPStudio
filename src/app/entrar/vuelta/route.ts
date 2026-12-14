import type { NextRequest } from "next/server";
import { PermisoIncompleto } from "@/integraciones/google";
import { entrarConGoogle, quienVuelve, unirGoogle } from "@/servicios/altas";
import { coincide } from "@/servicios/claves";
import { crearBase } from "@/servicios/contexto";
import { mensajeDeError } from "@/servicios/formularios";
import { contextoDelProductor, guardarAlta, guardarAvisoEntrada, guardarCookie, recogerEntrada } from "@/servicios/sesion-web";

export const dynamic = "force-dynamic";

/** Google devuelve aquí a quien entra con su cuenta. */
export async function GET(peticion: NextRequest) {
  const q = peticion.nextUrl.searchParams;
  const entrada = await recogerEntrada();
  const donde = async (): Promise<string> => {
    // Solo vale la vuelta de una entrada que empezó en este navegador.
    if (!entrada || !coincide(entrada.estado, q.get("state") ?? "")) return avisar("La entrada ha caducado. Empieza de nuevo.");
    const codigo = q.get("code");
    if (q.get("error") || !codigo) return avisar("No has elegido ninguna cuenta de Google.");
    const base = await crearBase();
    const quien = await quienVuelve(base, codigo, entrada);
    if (entrada.unir) {
      await unirGoogle(await contextoDelProductor(), quien);
      return "/panel/ajustes#cuenta";
    }
    const r = await entrarConGoogle(base, quien, entrada.invitacion);
    if ("alta" in r) {
      await guardarAlta(r.alta);
      return "/alta";
    }
    await guardarCookie(r.sesion);
    return r.aDonde === "admin" ? "/admin" : entrada.siguiente;
  };
  const avisar = async (texto: string) => {
    await guardarAvisoEntrada(texto);
    return entrada?.unir ? "/panel/ajustes#cuenta" : "/panel/entrar";
  };
  const destino = await donde().catch((e) => avisar(e instanceof PermisoIncompleto ? e.message : mensajeDeError(e)));
  // Sin dominio: detrás de un alojamiento, el servidor solo conoce su dirección interna.
  return new Response(null, { status: 307, headers: { Location: destino } });
}
