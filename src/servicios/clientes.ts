import type { Tx } from "@/db";
import { clientes } from "@/db/esquema";
import type { Ctx } from "./contexto";

/** Da de alta a la persona en ese estudio, o pone al día a la que ya estaba. El email tiene que estar comprobado. */
export async function guardarCliente(tx: Tx, ctx: Ctx, d: { nombre: string; instagram: string; email: string }) {
  const datos = { nombre: d.nombre, instagram: d.instagram };
  const [cliente] = await tx
    .insert(clientes)
    .values({ estudioId: ctx.estudio, email: d.email, ...datos, creadoEn: ctx.ahora })
    .onConflictDoUpdate({ target: [clientes.estudioId, clientes.email], set: datos })
    .returning();
  return cliente;
}
