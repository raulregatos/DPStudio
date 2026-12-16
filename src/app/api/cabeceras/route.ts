import { isIP } from "node:net";

export const dynamic = "force-dynamic";

/** Dirección de documentación (TEST-NET-3): no es de nadie. Se manda a propósito para ver si Render la deja pasar. */
const MARCA = "203.0.113.7";
const PRIVADA = /^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|::1$|f[cd]|fe80)/i;

/**
 * TEMPORAL (Fase 1, #3 de docs/plan-primera-release.md): cómo llegan las cabeceras de IP a través de Render, sin enseñar
 * ninguna. Cada dirección distinta se cambia por una letra, para ver cuáles coinciden. Se borra en el siguiente cambio.
 */
export async function GET(peticion: Request) {
  const letras = new Map<string, string>();
  const clase = (valor: string | null) => {
    if (valor === null) return null;
    const v = valor.trim();
    if (v === MARCA) return "marca";
    if (!isIP(v)) return "no es una IP";
    if (!letras.has(v)) letras.set(v, String.fromCharCode(65 + letras.size));
    return `${letras.get(v)} (${PRIVADA.test(v) ? "privada" : "pública"})`;
  };
  const h = peticion.headers;
  const datos = {
    "x-forwarded-for": h.get("x-forwarded-for")?.split(",").map(clase) ?? null,
    "cf-connecting-ip": clase(h.get("cf-connecting-ip")),
    "true-client-ip": clase(h.get("true-client-ip")),
    "x-real-ip": clase(h.get("x-real-ip")),
    "x-envoy-external-address": clase(h.get("x-envoy-external-address")),
    forwarded: h.has("forwarded"),
    "cf-ray": h.has("cf-ray"),
  };
  return Response.json(datos, { headers: { "Cache-Control": "no-store" } });
}
