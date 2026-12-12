import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

const firmar = (secreto: string, texto: string) =>
  createHmac("sha256", secreto).update(texto).digest("base64url");

function iguales(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const esUuid = (s: string) => UUID.test(s);

/** «reserva» es el enlace del cliente y «responder», el del productor. La firma de uno no sirve para el otro. */
export type UsoEnlace = "reserva" | "responder";

/** Enlace privado: el id de la reserva y su firma. */
export const tokenReserva = (secreto: string, id: string, uso: UsoEnlace) =>
  `${id}.${firmar(secreto, `${uso}:${id}`)}`;

export function leerTokenReserva(secreto: string, token: string, uso: UsoEnlace): string | null {
  const [id, firma, sobra] = token.split(".");
  if (!id || !firma || sobra !== undefined || !esUuid(id)) return null;
  return iguales(firma, firmar(secreto, `${uso}:${id}`)) ? id : null;
}

export const codigoNuevo = () => String(randomInt(0, 1_000_000)).padStart(6, "0");
export const hashCodigo = (secreto: string, email: string, codigo: string) =>
  firmar(secreto, `codigo:${email}:${codigo}`);
export const coincide = iguales;

export const tokenNuevo = () => randomBytes(32).toString("base64url");
export const hashToken = (token: string) => createHash("sha256").update(token).digest("base64url");
