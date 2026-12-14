import { correosAtascados } from "@/servicios/avisos";
import { crearBase } from "@/servicios/contexto";
import { demasiadosFallos } from "@/servicios/fallos";

export const dynamic = "force-dynamic";

const MARGEN = 20 * 60_000;

/**
 * Dice si la web y la base de datos funcionan. La llama un aviso periódico que, de paso, mantiene la web despierta.
 * Emails atascados, tareas paradas o fallos seguidos no cambian el código de respuesta: Render reiniciaría la web, y no lo arregla.
 * De eso avisa .github/workflows/vigilar.yml.
 */
export async function GET() {
  try {
    const atascados = await correosAtascados(await crearBase());
    const ultima = (globalThis as { __ultimaPasada?: number }).__ultimaPasada ?? Date.now() - process.uptime() * 1000;
    const datos = { ok: true, correos: atascados.length === 0, tareas: Date.now() - ultima < MARGEN, sinFallos: !demasiadosFallos() };
    return Response.json(datos, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("La web no está sana", e);
    return Response.json({ ok: false }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
