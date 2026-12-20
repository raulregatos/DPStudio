"use server";

import { descargar, identificar, olvidar, pedirCodigoDeDescarga, SinIdentificar } from "@/servicios/descargas";
import { beatConCodigo, mensajeDeError, quienPideBeat } from "@/servicios/formularios";
import { frenarAbusos } from "@/servicios/frecuencia";
import { estudioParaAccion } from "@/servicios/pagina";
import { borrarIdentidad, guardarIdentidad, leerIdentidad } from "@/servicios/sesion-web";

export type ResultadoDescarga = { url: string } | { error: string; identificarse?: boolean };

/** Son públicas, como la página. Quién descarga sale de la cookie, nunca de lo que envíe el navegador. */
export async function pedirCodigoDeBeat(slug: string, datos: unknown): Promise<{ error?: string }> {
  try {
    const { email } = quienPideBeat.parse(datos);
    await frenarAbusos();
    await pedirCodigoDeDescarga(await estudioParaAccion(slug), email);
    return {};
  } catch (e) {
    return { error: mensajeDeError(e) };
  }
}

/** La primera vez: comprueba el código, recuerda quién es en este navegador y descarga. */
export async function descargarConCodigo(slug: string, datos: unknown): Promise<ResultadoDescarga> {
  try {
    const ctx = await estudioParaAccion(slug);
    const d = beatConCodigo.parse(datos);
    const clave = await identificar(ctx, d);
    await guardarIdentidad(slug, clave);
    return { url: await descargar(ctx, clave, d.beat) };
  } catch (e) {
    return { error: mensajeDeError(e) };
  }
}

export async function descargarBeat(slug: string, beat: string): Promise<ResultadoDescarga> {
  try {
    return { url: await descargar(await estudioParaAccion(slug), await leerIdentidad(), String(beat)) };
  } catch (e) {
    if (e instanceof SinIdentificar) return { error: e.message, identificarse: true };
    return { error: mensajeDeError(e) };
  }
}

export async function olvidarQuienSoy(slug: string): Promise<{ error?: string }> {
  try {
    const ctx = await estudioParaAccion(slug);
    await olvidar(ctx, await leerIdentidad());
    await borrarIdentidad(slug);
    return {};
  } catch (e) {
    return { error: mensajeDeError(e) };
  }
}
