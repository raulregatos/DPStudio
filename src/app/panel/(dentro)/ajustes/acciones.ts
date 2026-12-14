"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Respuesta } from "@/componentes/formulario";
import { pedirCodigo } from "@/servicios/acceso";
import { cambiarEmail, emailNuevo, guardarAjustes } from "@/servicios/ajustes";
import { cerrarEstudio } from "@/servicios/cierre";
import { desconectar, empezarConexion } from "@/servicios/conexion";
import type { Ctx } from "@/servicios/contexto";
import { mensajeDeError } from "@/servicios/formularios";
import { borrarCookie, contextoDelProductor, guardarEstadoGoogle } from "@/servicios/sesion-web";

async function guardar(hacer: (ctx: Ctx) => Promise<void>, hecho = "Guardado."): Promise<Respuesta> {
  try {
    await hacer(await contextoDelProductor());
  } catch (e) {
    return { error: mensajeDeError(e) };
  }
  revalidatePath("/", "layout");
  return { hecho };
}

export async function accionConectar(): Promise<Respuesta> {
  let destino: string;
  try {
    const { url, estado } = await empezarConexion(await contextoDelProductor());
    await guardarEstadoGoogle(estado);
    destino = url;
  } catch (e) {
    return { error: mensajeDeError(e) };
  }
  redirect(destino);
}
export const accionDesconectar = async () => guardar(desconectar);

export const accionAjustes = async (_: Respuesta, d: FormData) => guardar((ctx) => guardarAjustes(ctx, d));

/** Primero envía el código al email nuevo; con él, lo cambia. */
export const accionCodigoEmail = async (d: FormData): Promise<Respuesta> => {
  try {
    await pedirCodigo(await contextoDelProductor(), emailNuevo(d), "entrar en tu panel con este email");
    return null;
  } catch (e) {
    return { error: mensajeDeError(e) };
  }
};
/** Borra el estudio y sale. */
export async function accionCerrar(_: Respuesta, d: FormData): Promise<Respuesta> {
  try {
    await cerrarEstudio(await contextoDelProductor(), String(d.get("confirmo") ?? ""));
  } catch (e) {
    return { error: mensajeDeError(e) };
  }
  await borrarCookie();
  redirect("/");
}
export const accionEmail = async (d: FormData) => guardar((ctx) => cambiarEmail(ctx, d), "Cambiado. La próxima vez entra con este email.");
