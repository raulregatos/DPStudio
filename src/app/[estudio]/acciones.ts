"use server";

import { pedirCodigo } from "@/servicios/acceso";
import { enlaceCliente } from "@/servicios/avisos";
import { frenarAbusos } from "@/servicios/frecuencia";
import { datosPersonales, mensajeDeError, solicitudCompleta } from "@/servicios/formularios";
import { estudioParaAccion } from "@/servicios/pagina";
import { HuecoOcupado, solicitar } from "@/servicios/reservas";

export type ResultadoSolicitud = { url: string } | { error: string; huecoPerdido?: boolean };

export async function enviarCodigo(slug: string, datos: unknown): Promise<{ error?: string }> {
  try {
    const { email } = datosPersonales.parse(datos);
    await frenarAbusos();
    await pedirCodigo(await estudioParaAccion(slug), email);
    return {};
  } catch (e) {
    return { error: mensajeDeError(e) };
  }
}

export async function enviarSolicitud(slug: string, datos: unknown): Promise<ResultadoSolicitud> {
  try {
    const ctx = await estudioParaAccion(slug);
    const reserva = await solicitar(ctx, solicitudCompleta.parse(datos));
    return { url: new URL(enlaceCliente(ctx, reserva.id)).pathname };
  } catch (e) {
    return { error: mensajeDeError(e), huecoPerdido: e instanceof HuecoOcupado };
  }
}
