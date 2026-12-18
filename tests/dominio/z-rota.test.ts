import { expect, test } from "vitest";

// Prueba rota a propósito: comprueba que GitHub no deja unir. Este pull request se cierra sin unir.
test("falla a propósito", () => {
  expect(1).toBe(2);
});
