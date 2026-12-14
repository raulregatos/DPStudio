/** Cómo se llama lo que usan los productores. Los clientes ven el nombre de cada estudio. */
export const SERVICIO = "DPStudio";

/** Palabras que ya son páginas de la web, o que confundirían si fueran un estudio. */
const RESERVADAS = new Set([
  "admin", "alta", "api", "ayuda", "condiciones", "contacto", "dev", "dpstudio", "entrar", "estudio", "estudios", "foto", "fotos",
  "google", "inicio", "login", "panel", "precios", "privacidad", "registro", "reservas", "responder", "salir", "soporte", "static", "www",
]);

export const SLUG = /^[a-z0-9][a-z0-9_-]{2,39}$/;

/** Convierte lo que escriba en algo que sirva de dirección: «@Manto.The Plug» es «manto_the-plug». */
export const aSlug = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim()
    .replace(/^@/, "")
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9_-]/g, "_")
    .replace(/^[_-]+|[_-]+$/g, "")
    .slice(0, 40);

/** Nulo si vale. */
export function problemaDeSlug(slug: string): string | null {
  if (slug.length < 3) return "La dirección necesita al menos 3 letras o números.";
  if (!SLUG.test(slug)) return "La dirección solo puede llevar letras sin tilde, números y guiones.";
  return RESERVADAS.has(slug) ? "Esa dirección no está disponible. Prueba con otra." : null;
}
