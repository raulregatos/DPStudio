import { leerTokenReserva, type UsoEnlace } from "./claves";
import { crearBase, estudioDeReserva, type Ctx } from "./contexto";

/** La firma del enlace es la autorización, y la reserva dice de qué estudio es. Nulo: no vale. */
export async function abrirEnlace(token: string, uso: UsoEnlace): Promise<{ ctx: Ctx; id: string } | null> {
  const base = await crearBase();
  const id = leerTokenReserva(base.secreto, token, uso);
  const ctx = id && (await estudioDeReserva(base, id));
  return ctx ? { ctx, id } : null;
}
