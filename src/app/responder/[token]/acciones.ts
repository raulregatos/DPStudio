"use server";

import { revalidatePath } from "next/cache";
import type { Respuesta } from "@/componentes/formulario";
import { leerAccion } from "@/servicios/acciones-productor";
import { abrirEnlace } from "@/servicios/enlaces";
import { mensajeDeError } from "@/servicios/formularios";
import { ejecutar } from "@/servicios/reservas";

/** Responder a la solicitud y nada más. Cancelar una sesión, por ejemplo, exige entrar en el panel. */
const PERMITIDAS = ["confirmar", "pedir_senal", "proponer", "rechazar", "senal_recibida", "senal_no_llegada"];

/** El enlace firmado es la autorización: se comprueba en cada acción. */
export async function accionDirecta(token: string, nombre: string, _: Respuesta, datos: FormData): Promise<Respuesta> {
  try {
    const enlace = await abrirEnlace(token, "responder");
    if (!enlace || !PERMITIDAS.includes(nombre)) return { error: "Este enlace no es válido." };
    const { ctx, id } = enlace;
    await ejecutar(ctx, id, await leerAccion(ctx, nombre, datos), { conflictoVisto: datos.get("visto") === "1" });
    return null;
  } catch (e) {
    return { error: mensajeDeError(e) };
  } finally {
    revalidatePath("/responder/[token]", "page");
  }
}
