import { dinero } from "./formato";

/**
 * Cómo cobra una sesión. Por hora: solo `precioHora`. Por bloque: las primeras `horasIncluidas` por `precioBloque`, y
 * cada hora de más a `precioHora`. Todo en céntimos. Sin precio, el cliente no lo ve.
 */
export interface Tarifa {
  precioHora: number | null;
  horasIncluidas: number | null;
  precioBloque: number | null;
}

/** Lo que se añade a una sesión, como mezcla y máster. Sin precio: a consultar. */
export interface Extra {
  nombre: string;
  precio: number | null;
}

export const esBloque = (t: Tarifa): t is Tarifa & { horasIncluidas: number; precioBloque: number } =>
  t.horasIncluidas !== null && t.precioBloque !== null;

/** Lo menos que dura esa sesión: el mínimo del estudio, o el bloque si es mayor. En minutos. */
export const minimoDeSesion = (t: Tarifa, minimoEstudio: number) => Math.max(minimoEstudio, esBloque(t) ? t.horasIncluidas * 60 : 0);

/** Precio de la sesión en céntimos, o nulo si no lo tiene. Más corta que el bloque, cuesta el bloque. */
export function precioSesion(t: Tarifa, minutos: number): number | null {
  if (esBloque(t)) {
    const deMas = Math.max(0, minutos - t.horasIncluidas * 60);
    return t.precioBloque + (deMas > 0 ? Math.round(((t.precioHora ?? 0) * deMas) / 60) : 0);
  }
  return t.precioHora === null ? null : Math.round((t.precioHora * minutos) / 60);
}

/** La sesión más los extras con precio. Nulo si nada tiene precio. */
export function precioTotal(t: Tarifa, minutos: number, extras: Extra[]): number | null {
  const conPrecio = extras.filter((e) => e.precio !== null);
  const sesion = precioSesion(t, minutos);
  if (sesion === null && conPrecio.length === 0) return null;
  return (sesion ?? 0) + conPrecio.reduce((s, e) => s + e.precio!, 0);
}

/** El precio de una reserva con los precios que se guardaron al pedirla, extras incluidos. */
export const precioReserva = (r: Tarifa & { inicio: Date; fin: Date; extras: Extra[] }) =>
  precioTotal(r, (r.fin.getTime() - r.inicio.getTime()) / 60_000, r.extras);

/**
 * «2 h por 50 € · +15 €/h» o «20 €/h». Vacío sin precio. Lo que se añade se paga una vez: se suma al bloque
 * («2 h por 100 € · +15 €/h»), y en las que van por hora sale aparte («20 €/h + 50 €»).
 */
export function tarifaCorta(t: Tarifa, extras: Extra[] = []): string {
  const anadido = extras.reduce((s, e) => s + (e.precio ?? 0), 0);
  if (esBloque(t)) return `${t.horasIncluidas} h por ${dinero(t.precioBloque + anadido)}${t.precioHora !== null ? ` · +${dinero(t.precioHora)}/h` : ""}`;
  return t.precioHora === null ? "" : `${dinero(t.precioHora)}/h${anadido ? ` + ${dinero(anadido)}` : ""}`;
}

/** Dentro de una frase: «Mezcla y máster» va en minúscula; «DJ set» y «Mix&Master», como están. */
export const enFrase = (nombre: string) => (/^\p{Lu}\P{Lu}+$/u.test(nombre) ? nombre.charAt(0).toLowerCase() + nombre.slice(1) : nombre);

/** «Grabación + Mezcla y máster». El título de la sesión en todas partes: la página, el email, el panel y el calendario. */
export const sesionConExtras = (nombre: string, extras: Extra[]) => [nombre, ...extras.map((e) => e.nombre)].join(" + ");
