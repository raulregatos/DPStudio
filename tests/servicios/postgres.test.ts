import { randomBytes } from "node:crypto";
import { Client } from "pg";
import { expect, it } from "vitest";
import { abrirPostgres } from "@/db";
import { ajustes, portada, tiposSesion } from "@/db/esquema";
import { contextoDe, leerAjustes } from "@/servicios/contexto";
import { faltaPorHacer } from "@/servicios/puesta";

const servidor = process.env.PRUEBAS_PG;

it.runIf(servidor)("publicado para otro productor, empieza en blanco y pide lo que falta", async () => {
  const c = new Client(servidor);
  await c.connect();
  const nombre = `p_${randomBytes(8).toString("hex")}`;
  await c.query(`create database ${nombre}`);
  await c.end();
  const url = new URL(servidor!);
  url.pathname = `/${nombre}`;

  const db = await abrirPostgres(url.toString(), "otro@x.test");
  const a = await leerAjustes(db);
  expect(a).toMatchObject({ emailProductor: "otro@x.test", direccion: "", instruccionesSenal: "", enlaceUrl: "", usaSenal: false });
  expect(await db.select().from(tiposSesion)).toEqual([]);
  expect(await db.select().from(portada)).toEqual([]);
  expect((await faltaPorHacer(await contextoDe(db), a)).map((f) => f.donde)).toEqual(["sesiones", "horario", "pagina", "pagina", "pagina"]);

  // Al volver a arrancar, lo suyo se queda y los datos de ejemplo de versiones anteriores se van.
  await db.update(ajustes).set({ productor: "Nadia", direccion: "Calle de ejemplo, 1" });
  const otra = await leerAjustes(await abrirPostgres(url.toString(), "otro@x.test"));
  expect(otra).toMatchObject({ productor: "Nadia", direccion: "" });
});
