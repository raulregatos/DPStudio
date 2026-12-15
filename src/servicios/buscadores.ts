import type { MetadataRoute } from "next";

/** Lo que es de cada uno (paneles, enlaces privados, altas) no se rastrea. */
export const PRIVADAS = ["/panel", "/admin", "/alta", "/dev", "/api", "/entrar", "/r/", "/responder/"];

export const reglasRobots = (web: string): MetadataRoute.Robots => ({
  rules: { userAgent: "*", allow: "/", disallow: PRIVADAS },
  sitemap: `${web}/sitemap.xml`,
});

/** La portada, sus textos legales y la página de cada estudio que se puede ver. */
export const mapaDelSitio = (web: string, estudios: { slug: string }[]): MetadataRoute.Sitemap => [
  { url: `${web}/`, changeFrequency: "monthly", priority: 1 },
  ...estudios.map((e) => ({ url: `${web}/${e.slug}`, changeFrequency: "weekly" as const, priority: 0.8 })),
  { url: `${web}/privacidad`, changeFrequency: "yearly", priority: 0.2 },
  { url: `${web}/condiciones`, changeFrequency: "yearly", priority: 0.2 },
];
