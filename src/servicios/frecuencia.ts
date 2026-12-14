import { createHash, randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { AccesoDenegado } from "./acceso";

const HORA = 3_600_000;
/** Holgado: en un móvil, mucha gente sale a internet con la misma dirección. */
export const MAX_POR_DIRECCION = 20;

/** Cuándo ha pedido códigos cada dirección en la última hora. Solo en memoria, y con una huella en vez de la dirección. */
const pedidos = new Map<string, number[]>();
const sal = randomBytes(16);

export function contar(direccion: string, ahora = Date.now()): boolean {
  const huella = createHash("sha256").update(sal).update(direccion).digest("base64url");
  const suyos = (pedidos.get(huella) ?? []).filter((t) => t > ahora - HORA);
  if (suyos.length >= MAX_POR_DIRECCION) return false;
  pedidos.set(huella, [...suyos, ahora]);
  if (pedidos.size > 5000) for (const [k, v] of pedidos) if (v.every((t) => t <= ahora - HORA)) pedidos.delete(k);
  return true;
}

/**
 * Evita que alguien gaste los emails del día de toda la web pidiendo códigos sin parar. La dirección la pone el alojamiento,
 * que está delante; en local no hay, y no se limita.
 */
export async function frenarAbusos() {
  const h = await headers();
  const direccion = h.get("cf-connecting-ip") ?? h.get("x-forwarded-for")?.split(",")[0].trim();
  if (direccion && process.env.NODE_ENV === "production" && !contar(direccion))
    throw new AccesoDenegado("Se han pedido demasiados códigos desde tu conexión. Espera un rato y vuelve a intentarlo.");
}
