import { defineConfig } from "drizzle-kit";

export default defineConfig({ dialect: "postgresql", schema: "./src/db/esquema.ts", out: "./src/db/migraciones" });
