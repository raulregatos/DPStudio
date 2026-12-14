import { notFound, permanentRedirect } from "next/navigation";
import { SLUG } from "@/dominio/servicio";
import { crearBase, estudioPorSlug, leerAjustes, type Ajustes, type Ctx } from "./contexto";

/** El estudio de la dirección, o nulo. */
export async function estudioDeLaDireccion(slug: string): Promise<Ctx | null> {
  return SLUG.test(slug) ? estudioPorSlug(await crearBase(), slug) : null;
}

/** Para páginas. Escrita con mayúsculas, lleva a la buena. */
export async function paginaDelEstudio(params: Promise<{ estudio: string }>, resto = ""): Promise<{ ctx: Ctx; a: Ajustes }> {
  const { estudio } = await params;
  const slug = estudio.toLowerCase();
  if (slug !== estudio && SLUG.test(slug)) permanentRedirect(`/${slug}${resto}`);
  const ctx = await estudioDeLaDireccion(slug);
  if (!ctx) notFound();
  return { ctx, a: await leerAjustes(ctx) };
}
