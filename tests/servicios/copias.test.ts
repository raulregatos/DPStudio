import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { REGLAS_INICIALES } from "@/dominio/tipos";
import { cifrar, descifrar, estaCifrada, nuevasClaves } from "../../scripts/cifrado.mjs";
import { ORDEN } from "../../scripts/tablas.mjs";

const MIGRACIONES = "src/db/migraciones";
const diario = JSON.parse(readFileSync(`${MIGRACIONES}/meta/_journal.json`, "utf8")) as { entries: { idx: number; tag: string; when: number }[] };
const migracion = (tag: string) => readFileSync(`${MIGRACIONES}/${tag}.sql`, "utf8").replaceAll("--> statement-breakpoint", "");

it("«pnpm restaurar» conoce todas las tablas, y cada una va después de las que necesita", async () => {
  const pg = new PGlite({ extensions: { btree_gist } });
  for (const { tag } of diario.entries) await pg.exec(migracion(tag));
  const tablas = (await pg.query<{ t: string }>("select tablename as t from pg_tables where schemaname = 'public'")).rows.map((r) => r.t);
  // Si falta una, la restauración rechaza cualquier copia que la traiga.
  expect([...ORDEN].sort()).toEqual(tablas.sort());
  const claves = await pg.query<{ de: string; a: string }>(
    "select conrelid::regclass::text as de, confrelid::regclass::text as a from pg_constraint where contype = 'f' and connamespace = 'public'::regnamespace",
  );
  for (const { de, a } of claves.rows) if (de !== a) expect(ORDEN.indexOf(a), `${de} necesita ${a}`).toBeLessThan(ORDEN.indexOf(de));
});

it("las migraciones van en orden: Drizzle se salta en producción la que tenga una fecha anterior a la última aplicada", () => {
  const { entries } = diario;
  entries.forEach((e, i) => {
    expect(e.idx, e.tag).toBe(i);
    expect(e.tag.startsWith(`${String(i).padStart(4, "0")}_`), e.tag).toBe(true);
    if (i > 0) expect(e.when, `${e.tag} tiene que ser posterior a ${entries[i - 1].tag}`).toBeGreaterThan(entries[i - 1].when);
  });
  // Un archivo que no está en el diario no se aplica nunca.
  const archivos = readdirSync(MIGRACIONES).filter((f) => f.endsWith(".sql")).map((f) => f.slice(0, -4));
  expect(archivos.sort()).toEqual(entries.map((e) => e.tag).sort());
});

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
  const migrar = (n: string) => pg.exec(migracion(n));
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

it("al pasar los extras a cada sesión, todas conservan los de su estudio y ninguno cruza a otro", async () => {
  const pg = new PGlite({ extensions: { btree_gist } });
  for (const { tag } of diario.entries.slice(0, 7)) await pg.exec(migracion(tag));
  await pg.exec(`
    insert into ajustes (slug, estudio, productor, email_productor, instagram, direccion, instrucciones_senal, condiciones, reglas)
      select s, s, '', s || '@x.test', '', '', '', '', '{}' from unnest(array['uno', 'dos', 'vacio']) with ordinality u(s, n) order by n;
    insert into tipos_sesion (estudio_id, nombre, orden, activo) values (1, 'Rec', 1, true), (1, 'Beat', 2, true), (1, 'Vieja', 3, false), (2, 'Voces', 1, true);
    insert into extras (estudio_id, nombre, precio, orden) values (1, 'Mix', 5000, 1), (1, 'Video', null, 2), (2, 'Master', 3000, 1), (3, 'Suelto', 100, 1);
  `);
  await pg.exec(migracion("0007_servicios_por_sesion"));
  const { rows } = await pg.query(`
    select a.slug, t.nombre as sesion, e.nombre, e.precio from extras e join ajustes a on a.id = e.estudio_id
    left join tipos_sesion t on t.id = e.tipo_sesion_id order by a.id, t.orden, e.orden`);
  expect(rows).toEqual([
    { slug: "uno", sesion: "Rec", nombre: "Mix", precio: 5000 },
    { slug: "uno", sesion: "Rec", nombre: "Video", precio: null },
    { slug: "uno", sesion: "Beat", nombre: "Mix", precio: 5000 },
    { slug: "uno", sesion: "Beat", nombre: "Video", precio: null },
    { slug: "dos", sesion: "Voces", nombre: "Master", precio: 3000 },
    // Sin sesiones no hay dónde ponerlo: se conserva y no se enseña.
    { slug: "vacio", sesion: null, nombre: "Suelto", precio: 100 },
  ]);
});
