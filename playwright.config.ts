import { defineConfig } from "@playwright/test";

const PORT = "3100";

export default defineConfig({
  testDir: "tests/recorrido",
  workers: 1, // Comparten base de datos y reloj.
  timeout: 120_000,
  expect: { timeout: 20_000 },
  // Usa el Edge que ya trae Windows: no hay que descargar otro navegador.
  use: { baseURL: `http://localhost:${PORT}`, channel: "msedge", viewport: { width: 375, height: 812 }, locale: "es-ES", trace: "retain-on-failure" },
  webServer: {
    command: `pnpm dev --port ${PORT}`,
    url: `http://localhost:${PORT}/dev`,
    env: { PORT, CARPETA_DATOS: ".datos/pruebas" },
    timeout: 120_000,
  },
});
