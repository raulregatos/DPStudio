import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { onRequestError } from "@/instrumentation";
import { anotarFallo, demasiadosFallos } from "@/servicios/fallos";
import { mensajeDeError } from "@/servicios/formularios";
import { DatosNoValidos } from "@/servicios/reservas";

const borrar = () => void delete (globalThis as { __fallos?: number[] }).__fallos;
beforeEach(() => {
  borrar();
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  borrar();
  vi.restoreAllMocks();
});
const H = 3_600_000;

it("avisa con tres fallos en dos horas, y después se olvida", () => {
  for (const t of [0, H]) anotarFallo(new Error("x"), t);
  expect(demasiadosFallos(H)).toBe(false);
  anotarFallo(new Error("x"), 1.5 * H);
  expect(demasiadosFallos(1.6 * H)).toBe(true);
  expect(demasiadosFallos(2.1 * H)).toBe(false);
});

it("cuentan los de las páginas y los formularios, no los mensajes previstos ni las páginas viejas", () => {
  for (let i = 0; i < 5; i++) mensajeDeError(new DatosNoValidos("Elige una hora."));
  for (let i = 0; i < 5; i++) anotarFallo(new Error('Failed to find Server Action "abc".'));
  expect(demasiadosFallos()).toBe(false);
  mensajeDeError(new Error("x"));
  mensajeDeError(new Error("x"));
  void onRequestError(new Error("x"), {} as never, {} as never);
  expect(demasiadosFallos()).toBe(true);
});
