import { CalendarioNoDisponible } from "@/integraciones/calendario";
import { mensajeDeError } from "@/servicios/formularios";
import { estudioDeLaDireccion } from "@/servicios/pagina";
import { EstudioSinPreparar, huecosLibres } from "@/servicios/reservas";

export const dynamic = "force-dynamic";

export async function GET(peticion: Request, { params }: { params: Promise<{ estudio: string }> }) {
  const ctx = await estudioDeLaDireccion((await params).estudio);
  if (!ctx) return Response.json({ error: "Esta página ya no existe." }, { status: 404 });
  const minutos = Number(new URL(peticion.url).searchParams.get("minutos"));
  try {
    const dias = await huecosLibres(ctx, minutos);
    return Response.json({ dias, ahora: ctx.ahora }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    const cerrado = e instanceof CalendarioNoDisponible || e instanceof EstudioSinPreparar;
    return Response.json(
      { error: cerrado ? "Ahora mismo no se pueden pedir sesiones. Vuelve a intentarlo más tarde." : mensajeDeError(e) },
      { status: cerrado ? 503 : 400 },
    );
  }
}
