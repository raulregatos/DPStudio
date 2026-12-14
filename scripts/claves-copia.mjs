// Crea las dos claves de las copias automáticas: «pnpm claves-copia». Se hace una vez.
import { writeFileSync } from "node:fs";
import { nuevasClaves } from "./cifrado.mjs";

const ARCHIVO = ".datos/clave-privada-copias.txt";
const { publica, privada } = nuevasClaves();
// «wx»: si ya existe, no la pisa. Sin la clave vieja, las copias viejas no se abren.
try {
  writeFileSync(ARCHIVO, `${privada}\n`, { flag: "wx" });
} catch (e) {
  console.error(e.code === "EEXIST" ? `\nYa hay una clave en ${ARCHIVO}. Si de verdad quieres otra, guarda esa antes y bórrala.\n` : `\n${e.message}\n`);
  process.exit(1);
}
console.log(`
Clave pública. Ponla en GitHub como COPIA_CLAVE_PUBLICA:

${publica}

La privada está en ${ARCHIVO}. No la enseño aquí.
Guárdala en tu gestor de contraseñas y borra el archivo: sin ella no se puede abrir ninguna copia.
`);
