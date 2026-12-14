"use server";

import { redirect } from "next/navigation";
import type { Respuesta } from "@/componentes/formulario";
import { completarAlta } from "@/servicios/altas";
import { crearBase } from "@/servicios/contexto";
import { mensajeDeError } from "@/servicios/formularios";
import { borrarAlta, guardarCookie, leerAlta } from "@/servicios/sesion-web";

export async function accionAlta(_: Respuesta, datos: FormData): Promise<Respuesta> {
  try {
    await guardarCookie(await completarAlta(await crearBase(), await leerAlta(), datos));
    await borrarAlta();
  } catch (e) {
    return { error: mensajeDeError(e) };
  }
  redirect("/panel/ajustes");
}
