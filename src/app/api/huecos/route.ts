import { CalendarioNoDisponible } from "@/integraciones/calendario";
import { crearContexto } from "@/servicios/contexto";
import { mensajeDeError } from "@/servicios/formularios";
import { EstudioSinPreparar, huecosLibres } from "@/servicios/reservas";

export const dynamic = "force-dynamic";

export async function GET(peticion: Request) {
  const minutos = Number(new URL(peticion.url).searchParams.get("minutos"));
  try {
    const dias = await huecosLibres(await crearContexto(), minutos);
    return Response.json({ dias }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    const cerrado = e instanceof CalendarioNoDisponible || e instanceof EstudioSinPreparar;
    return Response.json(
      { error: cerrado ? "Ahora mismo no se pueden pedir sesiones. Vuelve a intentarlo más tarde." : mensajeDeError(e) },
      { status: cerrado ? 503 : 400 },
    );
  }
}
