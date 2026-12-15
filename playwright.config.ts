import { defineConfig } from "@playwright/test";

const PORT = "3100";
const PUERTO_GOOGLE = "3101";

export default defineConfig({
  testDir: "tests/recorrido",
  workers: 1, // Comparten base de datos y reloj.
  timeout: 120_000,
  expect: { timeout: 20_000 },
  // Usa el Edge que ya trae Windows: no hay que descargar otro navegador.
  use: { baseURL: `http://localhost:${PORT}`, channel: "msedge", viewport: { width: 375, height: 812 }, locale: "es-ES", trace: "retain-on-failure" },
  webServer: [
    {
      command: "node tests/google-falso.ts",
      url: `http://localhost:${PUERTO_GOOGLE}/o/oauth2/v2/auth?client_id=cliente&access_type=offline&prompt=consent`,
      env: { PUERTO_GOOGLE },
    },
    {
      // Datos nuevos en cada ejecución.
      command: `node -e "fs.rmSync('.datos/pruebas',{recursive:true,force:true})" && pnpm dev --port ${PORT}`,
      url: `http://localhost:${PORT}/dev`,
      env: {
        PORT,
        CARPETA_DATOS: ".datos/pruebas",
        CARPETA_NEXT: ".next/pruebas",
        // Nunca el Google de verdad, aunque haya un .env.local.
        GOOGLE_FALSO_URL: `http://localhost:${PUERTO_GOOGLE}`,
        GOOGLE_CLIENT_ID: "cliente",
        GOOGLE_CLIENT_SECRET: "secreto",
        GOOGLE_API_KEY: "clave-de-prueba",
      },
      timeout: 120_000,
    },
  ],
});
