import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { REGLAS_INICIALES } from "@/dominio/tipos";
import { cifrar, descifrar, estaCifrada, nuevasClaves } from "../../scripts/cifrado.mjs";

it("una copia cifrada solo se abre con su clave, y no admite cambios", () => {
  const { publica, privada } = nuevasClaves();
  const copia: Buffer = cifrar("Ñandú, ana@x.test", publica);
  expect(estaCifrada(copia)).toBe(true);
  expect(copia.toString("latin1")).not.toContain("ana@x.test");
  expect(descifrar(copia, privada)).toBe("Ñandú, ana@x.test");
  expect(() => descifrar(copia, nuevasClaves().privada)).toThrow();
  copia[copia.length - 1] ^= 1;
  expect(() => descifrar(copia, privada)).toThrow();
});

it("al pasar a varios estudios, lo que había es del primero y no se pierde nada", async () => {
  const pg = new PGlite({ extensions: { btree_gist } });
  const migrar = (n: string) => pg.exec(readFileSync(`src/db/migraciones/${n}.sql`, "utf8").replaceAll("--> statement-breakpoint", ""));
  for (const n of ["0000_inicial", "0001_sin_solapes", "0002_ajustes_sencillos"]) await migrar(n);
  await pg.query(
    `insert into ajustes (estudio, productor, email_productor, instagram, direccion, instrucciones_senal, condiciones, reglas)
     values ('E', 'Manto', 'm@x.test', 'Manto.The Plug', 'Calle', '', '', $1)`,
    [JSON.stringify(REGLAS_INICIALES)],
  );
  await pg.exec(`
    insert into entorno values ('secreto', 'abc'), ('google_permiso', 'cifrado');
    insert into tipos_sesion (nombre) values ('Grabación');
    insert into sesiones_productor values ('h', now() + interval '1 day');
    insert into clientes (id, email, nombre, instagram, creado_en) values ('00000000-0000-4000-8000-000000000001', 'a@x.test', 'Ana', 'ana', now());
    insert into reservas (cliente_id, tipo_nombre, descripcion, condiciones_aceptadas, cancelacion_gratis_h, estado, inicio, fin, fin_bloqueo, plazo_desde, creada_en)
      values ('00000000-0000-4000-8000-000000000001', 'G', '', '', 48, 'confirmada', '2027-01-21T15:00Z', '2027-01-21T17:00Z', '2027-01-21T17:30Z', now(), now());
  `);
  await migrar("0003_varios_estudios");
  const filas = async (sql: string) => (await pg.query<Record<string, unknown>>(sql)).rows;
  expect(await filas("select id, slug, google_permiso, calendario_id from ajustes")).toEqual([{ id: 1, slug: "manto_the_plug", google_permiso: "cifrado", calendario_id: null }]);
  for (const t of ["reservas", "clientes", "tipos_sesion", "sesiones_productor"]) expect(await filas(`select estudio_id from ${t}`), t).toEqual([{ estudio_id: 1 }]);
  expect(await filas("select tablename from pg_tables where schemaname = 'public' and not rowsecurity")).toEqual([]);
  // La clave de los enlaces es la misma: los emails ya enviados siguen abriendo.
  expect(await filas("select clave, valor from entorno")).toEqual([{ clave: "secreto", valor: "abc" }]);
  // El siguiente estudio es el 2, y nada nuevo cae por descuido en el primero.
  const [nuevo] = await filas(`insert into ajustes (slug, estudio, productor, email_productor, instagram, direccion, instrucciones_senal, condiciones, reglas) values ('otro', 'O', '', 'o@x.test', '', '', '', '', '{}') returning id`);
  expect(nuevo.id).toBe(2);
  await expect(pg.query("insert into tipos_sesion (nombre) values ('suelta')")).rejects.toThrow("estudio_id");
});
