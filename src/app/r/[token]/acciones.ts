"use server";

import { revalidatePath } from "next/cache";
import type { Respuesta } from "@/componentes/formulario";
import type { Accion } from "@/dominio/transiciones";
import { leerTokenReserva } from "@/servicios/claves";
import { crearContexto } from "@/servicios/contexto";
import { mensajeDeError } from "@/servicios/formularios";
import { ejecutar } from "@/servicios/reservas";

const ACCIONES: Record<string, Accion> = {
  cancelar: { tipo: "cancelar", por: "cliente", motivo: null },
  aceptar: { tipo: "aceptar_propuesta" },
  rechazar: { tipo: "rechazar_propuesta" },
  pagado: { tipo: "he_pagado" },
  asistire: { tipo: "asistire" },
};

/** El enlace firmado es la autorización: se comprueba en cada acción. */
export async function accionCliente(token: string, nombre: string): Promise<Respuesta> {
  try {
    const ctx = await crearContexto();
    const id = leerTokenReserva(ctx.secreto, token, "reserva");
    const accion = Object.hasOwn(ACCIONES, nombre) ? ACCIONES[nombre] : null;
    if (!id || !accion) return { error: "Este enlace no es válido." };
    await ejecutar(ctx, id, accion);
    return null;
  } catch (e) {
    return { error: mensajeDeError(e) };
  } finally {
    revalidatePath("/r/[token]", "page");
  }
}
