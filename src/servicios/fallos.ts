/**
 * Cuenta los fallos inesperados, para enterarse aunque nadie mire los registros. Solo cuándo: ni qué, ni a quién.
 * Va en memoria, así que empieza de cero al publicar. Lo mira /api/salud.
 */
const VENTANA = 2 * 3_600_000;
/** Uno suelto puede ser una casualidad. */
const DEMASIADOS = 3;

// Las páginas y la tarea periódica van en paquetes distintos: solo comparten lo global.
const g = globalThis as unknown as { __fallos?: number[] };

export function anotarFallo(e: unknown, ahora = Date.now()) {
  // Quien tenía la página abierta al publicar una versión nueva. Se arregla recargando.
  if (e instanceof Error && e.message.includes("Failed to find Server Action")) return;
  // Con saber que son demasiados, basta.
  g.__fallos = [...(g.__fallos ?? []), ahora].slice(-DEMASIADOS);
}

export const demasiadosFallos = (ahora = Date.now()) => (g.__fallos ?? []).filter((t) => ahora - t < VENTANA).length >= DEMASIADOS;
