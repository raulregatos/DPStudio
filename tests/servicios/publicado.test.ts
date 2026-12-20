import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

/** El único que puede salir en el código: es inventado y no abre nada. */
const INVENTADOS = ["1AbCdEfGhIjKlMnOpQrStUvWxYz0123"];
/** Un enlace de Drive o de Docs con un identificador tan largo como los de verdad. */
const ENLACE = /(?:drive|docs)\.google\.com\/[^\s'"`<>]*?(?:folders\/|\/d\/|[?&]id=)([A-Za-z0-9_-]{25,})/g;
const enlacesReales = (texto: string) => [...texto.matchAll(ENLACE)].map((m) => m[1]).filter((id) => !INVENTADOS.includes(id));

it("reconoce los enlaces de Drive en todas sus formas", () => {
  const id = "0".repeat(33);
  for (const enlace of [`drive/folders/${id}?usp=sharing`, `drive/u/1/folders/${id}`, `file/d/${id}/view`, `uc?export=download&id=${id}`, `open?id=${id}`])
    expect(enlacesReales(`https://drive.google.com/${enlace}`), enlace).toEqual([id]);
  expect(enlacesReales("https://drive.google.com/drive/folders/carpetaDePrueba")).toEqual([]);
});

// Quien tiene el enlace baja los beats sin decir quién es, y lo que entra en Git se queda en el historial.
it("ningún archivo del repositorio lleva el enlace de una carpeta o un archivo de verdad", () => {
  const archivos = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { encoding: "utf8" }).split("\0");
  // Dice dónde está, pero no lo repite: la salida de las pruebas también se guarda.
  expect(archivos.filter((f) => f && existsSync(f) && enlacesReales(readFileSync(f, "utf8")).length > 0)).toEqual([]);
});
