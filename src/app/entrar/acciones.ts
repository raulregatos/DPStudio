"use server";

import { redirect } from "next/navigation";
import type { Respuesta } from "@/componentes/formulario";
import { empezarEntrada } from "@/servicios/altas";
import { crearBase } from "@/servicios/contexto";
import { mensajeDeError } from "@/servicios/formularios";
import { contextoDelProductor, guardarEntrada } from "@/servicios/sesion-web";

async function irAGoogle(d: { siguiente?: string; invitacion?: string; unir?: boolean }): Promise<Respuesta> {
  let destino: string;
  try {
    const { url, entrada } = empezarEntrada(d.unir ? await contextoDelProductor() : await crearBase(), d);
    await guardarEntrada(entrada);
    destino = url;
  } catch (e) {
    return { error: mensajeDeError(e) };
  }
  redirect(destino);
}

export const accionGoogle = async (siguiente: string) => irAGoogle({ siguiente });
export const accionGoogleConInvitacion = async (invitacion: string) => irAGoogle({ invitacion });
/** Desde Ajustes: añade esta forma de entrar a quien ya está dentro. */
export const accionUnirGoogle = async () => irAGoogle({ siguiente: "/panel/ajustes", unir: true });
