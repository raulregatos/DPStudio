"use server";

import { pedirCodigo } from "@/servicios/acceso";
import { enlaceCliente } from "@/servicios/avisos";
import { crearContexto } from "@/servicios/contexto";
import { datosPersonales, mensajeDeError, solicitudCompleta } from "@/servicios/formularios";
import { HuecoOcupado, solicitar } from "@/servicios/reservas";

export type ResultadoSolicitud = { url: string } | { error: string; huecoPerdido?: boolean };

export async function enviarCodigo(datos: unknown): Promise<{ error?: string }> {
  try {
    const { email } = datosPersonales.parse(datos);
    await pedirCodigo(await crearContexto(), email);
    return {};
  } catch (e) {
    return { error: mensajeDeError(e) };
  }
}

export async function enviarSolicitud(datos: unknown): Promise<ResultadoSolicitud> {
  try {
    const ctx = await crearContexto();
    const reserva = await solicitar(ctx, solicitudCompleta.parse(datos));
    return { url: new URL(enlaceCliente(ctx, reserva.id)).pathname };
  } catch (e) {
    return { error: mensajeDeError(e), huecoPerdido: e instanceof HuecoOcupado };
  }
}
