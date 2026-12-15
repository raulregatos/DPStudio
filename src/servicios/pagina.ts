import { notFound, permanentRedirect } from "next/navigation";
import { SLUG } from "@/dominio/servicio";
import { isNull } from "drizzle-orm";
import { ajustes } from "@/db/esquema";
import { crearBase, estudioPorSlug, leerAjustes, type Ajustes, type Base, type Ctx } from "./contexto";

/** El estudio de la dirección, o nulo. */
export async function estudioDeLaDireccion(slug: string): Promise<Ctx | null> {
  return SLUG.test(slug) ? estudioPorSlug(await crearBase(), slug) : null;
}

/** Los estudios que se pueden ver, para el sitemap. Los suspendidos no. */
export async function estudiosVisibles(base: Base) {
  return base.db.select({ slug: ajustes.slug }).from(ajustes).where(isNull(ajustes.suspendidoEn)).orderBy(ajustes.id);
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
