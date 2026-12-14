// Cifra las copias con una clave pública: quien la tenga puede hacer copias, pero solo la privada las abre.
import { createCipheriv, createDecipheriv, createPrivateKey, createPublicKey, diffieHellman, generateKeyPairSync, hkdfSync, randomBytes } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";

const MARCA = Buffer.from("DPC1");
const LARGO_PUBLICA = 44; // x25519 en formato SPKI

const claveDe = (secreto, efimera) => Buffer.from(hkdfSync("sha256", secreto, efimera, "copia-dpstudio", 32));

export function nuevasClaves() {
  const { publicKey, privateKey } = generateKeyPairSync("x25519");
  return {
    publica: publicKey.export({ type: "spki", format: "der" }).toString("base64url"),
    privada: privateKey.export({ type: "pkcs8", format: "der" }).toString("base64url"),
  };
}

export function cifrar(texto, publica) {
  const destino = createPublicKey({ key: Buffer.from(publica, "base64url"), format: "der", type: "spki" });
  const { publicKey, privateKey } = generateKeyPairSync("x25519");
  const efimera = publicKey.export({ type: "spki", format: "der" });
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", claveDe(diffieHellman({ privateKey, publicKey: destino }), efimera), iv);
  const datos = Buffer.concat([c.update(gzipSync(texto)), c.final()]);
  return Buffer.concat([MARCA, efimera, iv, c.getAuthTag(), datos]);
}

export const estaCifrada = (b) => b.subarray(0, 4).equals(MARCA);

export function descifrar(b, privada) {
  const efimera = b.subarray(4, 4 + LARGO_PUBLICA);
  const resto = b.subarray(4 + LARGO_PUBLICA);
  const privateKey = createPrivateKey({ key: Buffer.from(privada, "base64url"), format: "der", type: "pkcs8" });
  const publicKey = createPublicKey({ key: efimera, format: "der", type: "spki" });
  const d = createDecipheriv("aes-256-gcm", claveDe(diffieHellman({ privateKey, publicKey }), efimera), resto.subarray(0, 12));
  d.setAuthTag(resto.subarray(12, 28));
  return gunzipSync(Buffer.concat([d.update(resto.subarray(28)), d.final()])).toString("utf8");
}
