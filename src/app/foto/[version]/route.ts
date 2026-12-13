import { portada } from "@/db/esquema";
import { crearContexto } from "@/servicios/contexto";

export const dynamic = "force-dynamic";

/** La foto de la portada. Su dirección cambia con ella, así que el navegador puede guardarla. */
export async function GET(_: Request, { params }: { params: Promise<{ version: string }> }) {
  const [p] = await (await crearContexto()).db.select().from(portada);
  if (!p || p.version !== (await params).version) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(p.datos), {
    headers: { "Content-Type": p.tipo, "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" },
  });
}
