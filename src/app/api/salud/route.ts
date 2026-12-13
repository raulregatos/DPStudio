import { crearContexto } from "@/servicios/contexto";

export const dynamic = "force-dynamic";

/** Dice si la web y la base de datos funcionan. La llama un aviso periódico que, de paso, mantiene la web despierta. */
export async function GET() {
  try {
    await crearContexto();
    return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("La web no está sana", e);
    return Response.json({ ok: false }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
