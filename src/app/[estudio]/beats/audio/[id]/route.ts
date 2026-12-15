import { audioEnDrive, beatsDeCarpeta, claveDrive, pedirADrive } from "@/integraciones/drive";
import { leerAjustes } from "@/servicios/contexto";
import { tieneBeats } from "@/servicios/beats";
import { estudioDeLaDireccion } from "@/servicios/pagina";

export const dynamic = "force-dynamic";

const COPIAR = ["content-type", "content-length", "content-range", "accept-ranges"];

/**
 * El puente: para el navegador al que Google no deja escuchar directamente, la web pide el beat y se lo pasa. Gasta el
 * tráfico de la web, así que solo se usa si lo directo falla, y solo da audios de la carpeta de ese estudio.
 */
export async function GET(peticion: Request, { params }: { params: Promise<{ estudio: string; id: string }> }) {
  const { estudio, id } = await params;
  const ctx = await estudioDeLaDireccion(estudio);
  const a = ctx && (await leerAjustes(ctx));
  const clave = claveDrive();
  if (!ctx || !a || !clave || !tieneBeats(a)) return new Response(null, { status: 404 });
  const suyo = await beatsDeCarpeta(a.beatsCarpeta, ctx.urlBase).then((b) => b.some((x) => x.id === id), () => null);
  if (suyo === null) return new Response(null, { status: 503 });
  if (!suyo) return new Response(null, { status: 404 });

  const rango = peticion.headers.get("range");
  const r = await pedirADrive(audioEnDrive(id, clave), ctx.urlBase, rango ? { Range: rango } : {}).catch(() => null);
  // Solo audio: nada que el navegador pueda tomar por una página de esta web.
  if (!r || !(r.ok || r.status === 206) || !r.headers.get("content-type")?.startsWith("audio/")) {
    await r?.body?.cancel();
    return new Response(null, { status: 502 });
  }
  const cabeceras = new Headers({ "Cache-Control": "private, max-age=3600", "Content-Security-Policy": "default-src 'none'" });
  for (const c of COPIAR) if (r.headers.has(c)) cabeceras.set(c, r.headers.get(c)!);
  return new Response(r.body, { status: r.status, headers: cabeceras });
}
