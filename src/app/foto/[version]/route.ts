import { eq } from "drizzle-orm";
import { portada } from "@/db/esquema";
import { crearBase } from "@/servicios/contexto";

export const dynamic = "force-dynamic";

/** La foto de la portada. Su dirección cambia con ella, así que el navegador puede guardarla. */
export async function GET(_: Request, { params }: { params: Promise<{ version: string }> }) {
  // Es pública y su nombre sale de su contenido: da igual de qué estudio sea.
  const [p] = await (await crearBase()).db.select().from(portada).where(eq(portada.version, (await params).version)).limit(1);
  if (!p) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(p.datos), {
    headers: { "Content-Type": p.tipo, "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" },
  });
}
