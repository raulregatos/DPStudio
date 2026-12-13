/** En local y en la sesión de prueba, la tarea periódica corre dentro del propio servidor. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NODE_ENV === "production" && process.env.PROTOTIPO !== "1") return;
  const g = globalThis as unknown as { __tareas?: NodeJS.Timeout };
  if (g.__tareas) return;
  let ocupada = false;
  g.__tareas = setInterval(async () => {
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
  }, 30_000);
  g.__tareas.unref();
}
