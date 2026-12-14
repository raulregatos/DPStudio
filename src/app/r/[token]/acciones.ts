"use server";

import { revalidatePath } from "next/cache";
import type { Respuesta } from "@/componentes/formulario";
import type { Accion } from "@/dominio/transiciones";
import { abrirEnlace } from "@/servicios/enlaces";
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
    const enlace = await abrirEnlace(token, "reserva");
    const accion = Object.hasOwn(ACCIONES, nombre) ? ACCIONES[nombre] : null;
    if (!enlace || !accion) return { error: "Este enlace no es válido." };
    await ejecutar(enlace.ctx, enlace.id, accion);
    return null;
  } catch (e) {
    return { error: mensajeDeError(e) };
  } finally {
    revalidatePath("/r/[token]", "page");
  }
}
