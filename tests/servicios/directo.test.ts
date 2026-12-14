import { eq } from "drizzle-orm";
import { beforeEach, expect, it, vi } from "vitest";
import { accionDirecta } from "@/app/responder/[token]/acciones";
import { baseNueva, PRIMERO } from "./base";
import { clientes, reservas } from "@/db/esquema";
import { HORA } from "@/dominio/plazos";
import { tokenReserva, type UsoEnlace } from "@/servicios/claves";
import { contextoDe, type Ctx } from "@/servicios/contexto";

const actual = vi.hoisted(() => ({ ctx: null as unknown }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/servicios/contexto", async (original) => ({
  ...(await original<typeof import("@/servicios/contexto")>()),
  crearBase: async () => actual.ctx,
}));

let ctx: Ctx;
let id: string;
beforeEach(async () => {
  ctx = await contextoDe(await baseNueva(), PRIMERO);
  actual.ctx = ctx;
  const inicio = new Date(Math.ceil(ctx.ahora.getTime() / HORA) * HORA + 100 * HORA);
  const [c] = await ctx.db.insert(clientes).values({ estudioId: PRIMERO, email: "a@x.test", nombre: "Ana", instagram: "ana", creadoEn: ctx.ahora }).returning();
  const [r] = await ctx.db
    .insert(reservas)
    .values({
      estudioId: PRIMERO, clienteId: c.id, tipoNombre: "Grabación", descripcion: "", condicionesAceptadas: "-", cancelacionGratisH: 48, estado: "solicitada",
      inicio, fin: new Date(inicio.getTime() + 2 * HORA), finBloqueo: new Date(inicio.getTime() + 2.5 * HORA),
      plazoDesde: ctx.ahora, venceEn: new Date(ctx.ahora.getTime() + 24 * HORA), creadaEn: ctx.ahora,
    })
    .returning();
  id = r.id;
});
const pulsar = (accion: string, uso: UsoEnlace = "responder") =>
  accionDirecta(tokenReserva(ctx.secreto, id, uso), accion, null, new FormData());
const estado = async () => (await ctx.db.select().from(reservas).where(eq(reservas.id, id)))[0].estado;

it("el enlace del productor confirma", async () => {
  expect(await pulsar("confirmar")).toBeNull();
  expect(await estado()).toBe("confirmada");
});

it("el enlace del cliente no permite confirmar", async () => {
  expect(await pulsar("confirmar", "reserva")).toEqual({ error: "Este enlace no es válido." });
  expect(await estado()).toBe("solicitada");
});

it("una vez confirmada, el enlace no cancela, no rechaza ni marca ausencias", async () => {
  await pulsar("confirmar");
  for (const accion of ["cancelar", "no_presentado", "rechazar", "recrear", "restaurar", "confirmar"])
    expect((await pulsar(accion))?.error, accion).toBeTruthy();
  expect(await estado()).toBe("confirmada");
});
