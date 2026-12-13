/** La tarea periódica corre dentro del propio servidor: en local, en la sesión de prueba y en la beta. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const beta = process.env.NODE_ENV === "production" && process.env.BETA === "1";
  if (process.env.NODE_ENV === "production" && process.env.PROTOTIPO !== "1" && !beta) return;
  const g = globalThis as unknown as { __tareas?: NodeJS.Timeout };
  if (g.__tareas) return;
  let ocupada = false;
  const pasada = async () => {
    if (ocupada) return;
    ocupada = true;
    try {
      const { crearContexto } = await import("./servicios/contexto");
      const { ejecutarTareas } = await import("./servicios/tareas");
      await ejecutarTareas(await crearContexto());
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
