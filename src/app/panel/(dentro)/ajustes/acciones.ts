"use server";

import { revalidatePath } from "next/cache";
import type { Respuesta } from "@/componentes/formulario";
import { guardarEstudio, guardarReglas, guardarTexto, guardarTipo } from "@/servicios/ajustes";
import { esUuid } from "@/servicios/claves";
import type { Ctx } from "@/servicios/contexto";
import { mensajeDeError } from "@/servicios/formularios";
import { DatosNoValidos } from "@/servicios/reservas";
import { contextoDelProductor } from "@/servicios/sesion-web";

async function guardar(hacer: (ctx: Ctx) => Promise<void>): Promise<Respuesta> {
  try {
    await hacer(await contextoDelProductor());
  } catch (e) {
    return { error: mensajeDeError(e) };
  }
  revalidatePath("/panel", "layout");
  return { hecho: "Guardado." };
}

export const accionEstudio = async (_: Respuesta, d: FormData) => guardar((ctx) => guardarEstudio(ctx, d));
export const accionReglas = async (_: Respuesta, d: FormData) => guardar((ctx) => guardarReglas(ctx, d));
export const accionTexto = async (plantilla: string, _: Respuesta, d: FormData) =>
  guardar((ctx) => guardarTexto(ctx, plantilla, d));
export const accionTipo = async (id: string | null, _: Respuesta, d: FormData) =>
  guardar((ctx) => {
    if (id !== null && !esUuid(id)) throw new DatosNoValidos("Ese tipo de sesión no existe.");
    return guardarTipo(ctx, id, d);
  });
