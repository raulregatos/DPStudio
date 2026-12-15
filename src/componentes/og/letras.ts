import { readFile } from "node:fs/promises";
import { join } from "node:path";

/**
 * Las letras de las imágenes que se generan (al compartir un enlace y el icono). El generador no lee letras variables,
 * así que van fijas: Archivo extra estrecha y extra gruesa, la de la marca, y seminegrita para lo pequeño.
 * Licencia OFL, junto a ellas en src/recursos.
 */
const leer = (archivo: string) => readFile(join(process.cwd(), "src", "recursos", archivo));
const [estrecha, seminegrita] = await Promise.all([leer("archivo-estrecha.ttf"), leer("archivo-seminegrita.ttf")]);

export const LETRAS = [
  { name: "Estrecha", data: estrecha, weight: 800 as const, style: "normal" as const },
  { name: "Archivo", data: seminegrita, weight: 600 as const, style: "normal" as const },
];
