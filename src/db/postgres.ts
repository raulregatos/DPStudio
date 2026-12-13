import { readFileSync } from "node:fs";
import path from "node:path";
import type { PoolConfig } from "pg";

/** Opciones de conexión a Postgres. Lo usan la web publicada y «pnpm copia», que se ejecuta fuera de Next.js. */
export function opcionesPostgres(direccion: string): PoolConfig {
  const url = new URL(direccion);
  const local = ["localhost", "127.0.0.1"].includes(url.hostname);
  // El cifrado se decide aquí: un «sslmode» en la dirección quitaría la comprobación del certificado.
  url.searchParams.delete("sslmode");
  // Supabase firma sus certificados con una raíz propia, que no viene en Node.
  const ca = url.hostname.endsWith(".supabase.com")
    ? readFileSync(path.join(/* turbopackIgnore: true */ process.cwd(), "src/db/supabase-ca.crt"), "utf8")
    : undefined;
  return {
    connectionString: url.toString(),
    ssl: local ? false : { rejectUnauthorized: true, ca },
    max: 5,
    connectionTimeoutMillis: 10_000,
    idleTimeoutMillis: 30_000,
  };
}
