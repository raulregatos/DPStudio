import type { MetadataRoute } from "next";
import { reglasRobots } from "@/servicios/buscadores";
import { direccionWeb } from "@/servicios/direccion-web";

// Mientras dure la beta, next.config.ts además pide no salir en Google: esto solo dice qué se puede leer.
export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  return reglasRobots(direccionWeb());
}
