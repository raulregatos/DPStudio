import type { MetadataRoute } from "next";
import { mapaDelSitio } from "@/servicios/buscadores";
import { crearBase } from "@/servicios/contexto";
import { direccionWeb } from "@/servicios/direccion-web";
import { estudiosVisibles } from "@/servicios/pagina";

// Los estudios cambian: se lee al pedirlo, no al compilar.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  return mapaDelSitio(direccionWeb(), await estudiosVisibles(await crearBase()));
}
