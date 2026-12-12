"use server";

import { redirect } from "next/navigation";
import type { Respuesta } from "@/componentes/formulario";
import { entrar, pedirEnlace, rutaSegura } from "@/servicios/acceso";
import { crearContexto } from "@/servicios/contexto";
import { emailValido, mensajeDeError } from "@/servicios/formularios";
import { guardarCookie } from "@/servicios/sesion-web";

export async function accionPedirEnlace(siguiente: string, _: Respuesta, datos: FormData): Promise<Respuesta> {
  try {
    await pedirEnlace(await crearContexto(), emailValido.parse(datos.get("email") ?? ""), siguiente);
    return { hecho: "Si es el email del estudio, te llegará un enlace para entrar. Caduca en 15 minutos." };
  } catch (e) {
    return { error: mensajeDeError(e) };
  }
}

export async function accionEntrar(token: string, siguiente: string): Promise<Respuesta> {
  try {
    await guardarCookie(await entrar(await crearContexto(), token));
  } catch (e) {
    return { error: mensajeDeError(e) };
  }
  redirect(rutaSegura(siguiente));
}
