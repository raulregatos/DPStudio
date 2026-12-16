import type { Instrumentation } from "next";
import { anotarFallo } from "./servicios/fallos";

/** Lo que falla al enseñar una página o en una ruta. Next.js ya lo escribe en los registros. */
export const onRequestError: Instrumentation.onRequestError = (e) => anotarFallo(e);

/** La tarea periódica corre dentro del propio servidor: en local, en la sesión de prueba y en la beta. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const beta = process.env.NODE_ENV === "production" && process.env.BETA === "1";
  if (process.env.NODE_ENV === "production" && process.env.PROTOTIPO !== "1" && !beta) return;
  const g = globalThis as unknown as { __tareas?: NodeJS.Timeout; __ultimaPasada?: number };
  if (g.__tareas) return;
  let ocupada = false;
  const pasada = async () => {
    if (ocupada) return;
    ocupada = true;
    try {
      const { crearBase } = await import("./servicios/contexto");
      const { ejecutarTodas, enTurno } = await import("./servicios/tareas");
      const base = await crearBase();
      // Si le toca a otro servidor (mientras Render publica), esta vez no pasa.
      if (await enTurno(base, () => ejecutarTodas(base))) g.__ultimaPasada = Date.now(); // La mira /api/salud.
    } catch (e) {
      console.error("Fallo en la tarea periódica", e);
    } finally {
      ocupada = false;
    }
  };
  // En la beta, cada pasada viaja a otra base de datos y a Google: más espaciadas. Y una al arrancar, por si ha estado parada.
  g.__tareas = setInterval(pasada, beta ? 300_000 : 30_000);
  g.__tareas.unref();
  if (beta) void pasada();
}
