"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Respuesta } from "@/componentes/formulario";
import { salir } from "@/servicios/acceso";
import { leerAccion } from "@/servicios/acciones-productor";
import { esUuid } from "@/servicios/claves";
import { crearContexto } from "@/servicios/contexto";
import { mensajeDeError } from "@/servicios/formularios";
import { DatosNoValidos, ejecutar, recrear, restaurarEvento } from "@/servicios/reservas";
import { borrarCookie, contextoDelProductor, leerCookie } from "@/servicios/sesion-web";

export async function accionSalir() {
  await salir(await crearContexto(), await leerCookie());
  await borrarCookie();
  redirect("/panel/entrar");
}

export async function accionProductor(id: string, nombre: string, _: Respuesta, datos: FormData): Promise<Respuesta> {
  let destino: string | null = null;
  try {
    const ctx = await contextoDelProductor();
    if (!esUuid(id)) throw new DatosNoValidos("Esta reserva no existe.");
    if (nombre === "recrear") destino = (await recrear(ctx, id)).id;
    else if (nombre === "restaurar") await restaurarEvento(ctx, id);
    else await ejecutar(ctx, id, await leerAccion(ctx, nombre, datos), { conflictoVisto: datos.get("visto") === "1" });
  } catch (e) {
    return { error: mensajeDeError(e) };
  } finally {
    revalidatePath("/panel", "layout");
  }
  if (destino) redirect(`/panel/reservas/${destino}`);
  return null;
}
