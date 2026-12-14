"use server";

import { pedirCodigo } from "@/servicios/acceso";
import { enlaceCliente } from "@/servicios/avisos";
import { frenarAbusos } from "@/servicios/frecuencia";
import { datosPersonales, mensajeDeError, solicitudCompleta } from "@/servicios/formularios";
import { estudioDeLaDireccion } from "@/servicios/pagina";
import { DatosNoValidos, HuecoOcupado, solicitar } from "@/servicios/reservas";

export type ResultadoSolicitud = { url: string } | { error: string; huecoPerdido?: boolean };

/** Son públicas, como la página: el estudio es el de la dirección y no da acceso a nada más. */
async function estudio(slug: unknown) {
  const ctx = typeof slug === "string" ? await estudioDeLaDireccion(slug) : null;
  if (!ctx) throw new DatosNoValidos("Esta página ya no existe.");
  return ctx;
}

export async function enviarCodigo(slug: string, datos: unknown): Promise<{ error?: string }> {
  try {
    const { email } = datosPersonales.parse(datos);
    await frenarAbusos();
    await pedirCodigo(await estudio(slug), email);
    return {};
  } catch (e) {
    return { error: mensajeDeError(e) };
  }
}

export async function enviarSolicitud(slug: string, datos: unknown): Promise<ResultadoSolicitud> {
  try {
    const ctx = await estudio(slug);
    const reserva = await solicitar(ctx, solicitudCompleta.parse(datos));
    return { url: new URL(enlaceCliente(ctx, reserva.id)).pathname };
  } catch (e) {
    return { error: mensajeDeError(e), huecoPerdido: e instanceof HuecoOcupado };
  }
}
