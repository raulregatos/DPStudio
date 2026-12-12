"use server";

import { DateTime } from "luxon";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { Respuesta } from "@/componentes/formulario";
import type { Accion } from "@/dominio/transiciones";
import { salir } from "@/servicios/acceso";
import { esUuid } from "@/servicios/claves";
import { crearContexto, leerAjustes, type Ctx } from "@/servicios/contexto";
import { importe, mensajeDeError } from "@/servicios/formularios";
import { DatosNoValidos, ejecutar, recrear, restaurarEvento } from "@/servicios/reservas";
import { borrarCookie, contextoDelProductor, leerCookie } from "@/servicios/sesion-web";

export async function accionSalir() {
  await salir(await crearContexto(), await leerCookie());
  await borrarCookie();
  redirect("/panel/entrar");
}

const texto = (d: FormData, campo: string) => String(d.get(campo) ?? "").trim();
const motivo = (d: FormData) => z.string().max(500, "El mensaje es demasiado largo.").parse(texto(d, "motivo")) || null;

async function leerAccion(ctx: Ctx, nombre: string, d: FormData): Promise<Accion> {
  switch (nombre) {
    case "confirmar":
    case "senal_recibida":
    case "senal_no_llegada":
    case "no_presentado":
      return { tipo: nombre };
    case "pedir_senal":
      return { tipo: nombre, importe: importe.parse(texto(d, "importe")) };
    case "rechazar":
      return { tipo: nombre, motivo: motivo(d) };
    case "cancelar":
      return { tipo: nombre, por: "productor", motivo: motivo(d) };
    case "proponer": {
      const { reglas } = await leerAjustes(ctx.db);
      const inicio = DateTime.fromISO(`${texto(d, "fecha")}T${texto(d, "hora")}`, { zone: reglas.zona });
      const minutos = Number(texto(d, "minutos"));
      if (!inicio.isValid || !(minutos > 0 && minutos <= 24 * 60)) throw new DatosNoValidos("Elige un día y una hora.");
      const senal = texto(d, "importe");
      return {
        tipo: nombre,
        inicio: inicio.toJSDate(),
        fin: inicio.plus({ minutes: minutos }).toJSDate(),
        senal: senal ? importe.parse(senal) : null,
      };
    }
    default:
      throw new DatosNoValidos("No se reconoce la acción.");
  }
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
