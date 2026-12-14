"use server";

import { revalidatePath } from "next/cache";
import type { Respuesta } from "@/componentes/formulario";
import { anularInvitacion, crearInvitacion, crearTraspaso, suspender } from "@/servicios/altas";
import { esUuid } from "@/servicios/claves";
import { mensajeDeError } from "@/servicios/formularios";
import { baseDeAdmin } from "@/servicios/sesion-web";

export type Invitada = { error?: string; enlace?: string; nota?: string } | null;

/** El enlace solo se enseña ahora: en la base de datos queda su huella, no el enlace. */
export async function accionInvitar(_: Invitada, datos: FormData): Promise<Invitada> {
  try {
    const nota = String(datos.get("nota") ?? "");
    const enlace = await crearInvitacion(await baseDeAdmin(), nota);
    revalidatePath("/admin");
    return { enlace, nota };
  } catch (e) {
    return { error: mensajeDeError(e) };
  }
}

/** Como una invitación, pero para un estudio que ya existe. */
export async function accionTraspasar(id: number): Promise<Invitada> {
  try {
    const base = await baseDeAdmin();
    if (!Number.isInteger(id)) return { error: "Ese estudio no existe." };
    const enlace = await crearTraspaso(base, id);
    revalidatePath("/admin");
    return { enlace };
  } catch (e) {
    return { error: mensajeDeError(e) };
  }
}

export async function accionAnular(id: string): Promise<Respuesta> {
  try {
    if (esUuid(id)) await anularInvitacion(await baseDeAdmin(), id);
  } catch (e) {
    return { error: mensajeDeError(e) };
  }
  revalidatePath("/admin");
  return null;
}

export async function accionSuspender(id: number, si: boolean): Promise<Respuesta> {
  try {
    const base = await baseDeAdmin();
    if (Number.isInteger(id)) await suspender(base, id, si);
  } catch (e) {
    return { error: mensajeDeError(e) };
  }
  revalidatePath("/admin");
  return null;
}
