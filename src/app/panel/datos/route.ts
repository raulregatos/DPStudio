import { datosDelEstudio } from "@/servicios/cierre";
import { contextoDelProductor } from "@/servicios/sesion-web";

export const dynamic = "force-dynamic";

/** Descarga los datos del estudio de la sesión. */
export async function GET() {
  const ctx = await contextoDelProductor().catch(() => null);
  if (!ctx) return new Response(null, { status: 307, headers: { Location: "/panel/entrar?siguiente=%2Fpanel%2Fajustes" } });
  const datos = await datosDelEstudio(ctx);
  return new Response(JSON.stringify(datos, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${datos.estudio.slug}-${ctx.ahora.toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
