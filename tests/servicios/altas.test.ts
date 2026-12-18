import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/db";
import { ajustes, clientes, correos, invitaciones, reservas, tiposSesion } from "@/db/esquema";
import { aSlug, problemaDeSlug } from "@/dominio/servicio";
import { entrar, leerSesion, pedirCodigo, pedirEnlace } from "@/servicios/acceso";
import {
  altaEnCurso, anularInvitacion, completarAlta, crearInvitacion, crearTraspaso, empezarEntrada, entrarConGoogle, invitacionesPendientes, invitacionVigente,
  listarEstudios, quienVuelve, suspender, unirGoogle,
} from "@/servicios/altas";
import { enviarPendientes, TOPE_AVISO, TOPE_CODIGOS } from "@/servicios/avisos";
import { baseDe, contextoDe, leerAjustes, type Base } from "@/servicios/contexto";
import { contar, ipDelCliente, MAX_POR_DIRECCION } from "@/servicios/frecuencia";
import { faltaPorHacer } from "@/servicios/puesta";
import { huecosLibres } from "@/servicios/reservas";
import { GoogleFalso } from "../google-falso";
import { baseNueva, PRIMERO } from "./base";

let db: Db;
let base: Base;
beforeEach(async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  db = await baseNueva();
  base = await baseDe(db);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const nuevo = { id: "g-nuevo", email: "nuevo@gmail.test" };
const tokenDe = (enlace: string) => enlace.split("/alta/")[1];
const datos = (cambios: Record<string, string | null> = {}) => {
  const d = new FormData();
  for (const [k, v] of Object.entries({ estudio: "Estudio Nuevo", slug: "estudio-nuevo", acepto: "on", ...cambios })) if (v !== null) d.set(k, v);
  return d;
};
async function empezarAlta(quien = nuevo) {
  const r = await entrarConGoogle(base, quien, tokenDe(await crearInvitacion(base, "Nadia")));
  if (!("alta" in r)) throw new Error("No ha empezado el alta.");
  return r.alta;
}
const sesionDe = async (r: Awaited<ReturnType<typeof entrarConGoogle>>) => ("sesion" in r ? leerSesion(base, r.sesion) : null);

describe("entrar con Google", () => {
  it("reconoce por el email a quien ya tenía estudio, y después por su cuenta aunque cambie de email", async () => {
    const cuenta = { id: "g-1", email: "productor@ejemplo.test" };
    expect(await sesionDe(await entrarConGoogle(base, cuenta))).toEqual({ estudio: PRIMERO, admin: false });
    await db.update(ajustes).set({ emailProductor: "otro@ejemplo.test" });
    expect(await sesionDe(await entrarConGoogle(base, cuenta))).toEqual({ estudio: PRIMERO, admin: false });
    // Una cuenta distinta que dice tener ese email ya no entra: el estudio es de la primera.
    await expect(entrarConGoogle(base, { id: "g-2", email: "otro@ejemplo.test" })).rejects.toThrow("hace falta una invitación");
  });

  it("sin estudio ni invitación no se entra, y quien administra no necesita estudio", async () => {
    await expect(entrarConGoogle(base, nuevo)).rejects.toThrow("hace falta una invitación");
    expect(await sesionDe(await entrarConGoogle(base, { id: "g-a", email: "admin@ejemplo.test" }))).toEqual({ estudio: null, admin: true });
    vi.stubEnv("EMAIL_ADMIN", "Productor@Ejemplo.test");
    expect(await sesionDe(await entrarConGoogle(base, { id: "g-1", email: "productor@ejemplo.test" }))).toEqual({ estudio: PRIMERO, admin: true });
  });

  it("quien administra también puede entrar por email", async () => {
    await pedirEnlace(base, "admin@ejemplo.test", "/admin");
    const [m] = await db.select().from(correos);
    const url = new URL(m.botones[0].url);
    expect(url.searchParams.get("siguiente")).toBe("/admin");
    expect(await leerSesion(base, await entrar(base, url.searchParams.get("token")!))).toEqual({ estudio: null, admin: true });
  });

  it("une una cuenta desde el panel, si no es ya de otro estudio", async () => {
    const alta = await empezarAlta();
    const { estudio } = (await leerSesion(base, await completarAlta(base, alta, datos())))!;
    await unirGoogle(await contextoDe(db, PRIMERO), { id: "g-manto", email: "personal@gmail.test" });
    expect(await sesionDe(await entrarConGoogle(base, { id: "g-manto", email: "personal@gmail.test" }))).toEqual({ estudio: PRIMERO, admin: false });
    await expect(unirGoogle(await contextoDe(db, estudio!), { id: "g-manto", email: "x@gmail.test" })).rejects.toThrow("ya es de otro estudio");
  });
});

it("si cambia quien administra, la sesión del anterior deja de servir para eso", async () => {
  const r = await entrarConGoogle(base, { id: "g-a", email: "admin@ejemplo.test" });
  vi.stubEnv("EMAIL_ADMIN", "nueva@ejemplo.test");
  expect(await sesionDe(r)).toEqual({ estudio: null, admin: false });
});

it("frena a quien pide códigos sin parar, y lo olvida a la hora", () => {
  const t = Date.now();
  for (let i = 0; i < MAX_POR_DIRECCION; i++) expect(contar("1.2.3.4", t)).toBe(true);
  expect(contar("1.2.3.4", t)).toBe(false);
  expect(contar("5.6.7.8", t)).toBe(true);
  expect(contar("1.2.3.4", t + 3_600_001)).toBe(true);
});

it("la dirección sale de lo que pone Cloudflare, nunca de lo que el cliente mete en X-Forwarded-For", () => {
  // Como llega a través de Render: la falsa del cliente al principio, la real de Cloudflare aparte.
  const h = new Headers({ "x-forwarded-for": "203.0.113.7, 81.0.0.1, 172.68.0.1, 10.0.0.1", "cf-connecting-ip": "81.0.0.1" });
  expect(ipDelCliente(h)).toBe("81.0.0.1");
  expect(ipDelCliente(new Headers({ "true-client-ip": "81.0.0.1" }))).toBe("81.0.0.1");
  expect(ipDelCliente(new Headers({ "x-forwarded-for": "203.0.113.7" }))).toBeNull();
});

describe("lo que responde Google", () => {
  let google: GoogleFalso;
  beforeEach(async () => {
    google = new GoogleFalso();
    vi.stubEnv("GOOGLE_FALSO_URL", await google.abrir());
    vi.stubEnv("GOOGLE_CLIENT_ID", "cliente");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "secreto");
  });
  afterEach(() => {
    google.servidor.closeAllConnections();
    google.servidor.close();
  });
  /** Va a Google, elige una cuenta y trae el código de vuelta. */
  async function ida(email = "nuevo@gmail.test") {
    const { url, entrada } = empezarEntrada(base, { siguiente: "https://mal.test" });
    const html = await (await fetch(url)).text();
    const enlace = [...html.matchAll(/href="([^"]+)"/g)].map((m) => new URL(m[1].replaceAll("&amp;", "&"))).find((u) => u.searchParams.get("code")?.includes(email))!;
    expect(enlace.searchParams.get("state")).toBe(entrada.estado);
    expect(`${enlace.origin}${enlace.pathname}`).toBe("http://localhost:3000/entrar/vuelta");
    return { codigo: enlace.searchParams.get("code")!, entrada };
  }

  it("dice quién es, y la vuelta nunca sale de la web", async () => {
    const { codigo, entrada } = await ida();
    expect(entrada.siguiente).toBe("/panel");
    expect(await quienVuelve(base, codigo, entrada)).toEqual({ id: "cuenta-nuevo@gmail.test", email: "nuevo@gmail.test" });
  });

  it.each([
    ["para otra web", { aud: "otra" }],
    ["que no es de Google", { iss: "https://mal.test" }],
    ["caducada", { exp: 1 }],
    ["de otra entrada", { nonce: "x" }],
    ["sin email comprobado", { email_verified: false }],
    ["con el comprobado en texto", { email_verified: "true" }],
    ["sin cuenta", { sub: "" }],
  ])("rechaza una respuesta %s", async (_, identidad) => {
    const { codigo, entrada } = await ida();
    google.identidad = identidad;
    await expect(quienVuelve(base, codigo, entrada)).rejects.toThrow();
  });

  it("el código robado no sirve sin lo que se guardó en el navegador", async () => {
    const { codigo } = await ida();
    const { entrada } = empezarEntrada(base, {});
    await expect(quienVuelve(base, codigo, entrada)).rejects.toThrow("invalid_grant");
  });
});

describe("invitaciones", () => {
  it("abre un estudio en blanco, con su dirección, y se gasta", async () => {
    const enlace = await crearInvitacion(base, "Nadia");
    expect(await invitacionesPendientes(base)).toMatchObject([{ nota: "Nadia" }]);
    expect(JSON.stringify(await db.select().from(invitaciones))).not.toContain(tokenDe(enlace));
    const r = await entrarConGoogle(base, nuevo, tokenDe(enlace));
    const clave = "alta" in r ? r.alta : "";
    expect(await altaEnCurso(base, clave)).toMatchObject({ email: "nuevo@gmail.test" });
    const sesion = await leerSesion(base, await completarAlta(base, clave, datos({ slug: "@Estudio Nuevo" })));
    const ctx = await contextoDe(db, sesion!.estudio!);
    const a = await leerAjustes(ctx);
    expect(a).toMatchObject({ slug: "estudio-nuevo", emailProductor: "nuevo@gmail.test", googleId: "g-nuevo", condicionesServicio: expect.any(String), direccion: "" });
    expect(await db.select().from(tiposSesion).where(eq(tiposSesion.estudioId, ctx.estudio))).toEqual([]);
    expect((await faltaPorHacer(ctx, a)).map((f) => f.donde)).toEqual(["sesiones", "horario", "pagina", "pagina", "pagina"]);
    await expect(huecosLibres(ctx, 120)).rejects.toThrow("no se pueden pedir");

    expect(await invitacionVigente(base, tokenDe(enlace))).toBeNull();
    await expect(completarAlta(base, clave, datos({ slug: "segundo" }))).rejects.toThrow("caducado o ya se ha usado");
    await expect(entrarConGoogle(base, { id: "g-3", email: "c@x.test" }, tokenDe(enlace))).rejects.toThrow("ya se ha usado");
    // Y a partir de ahora entra sin ella.
    expect(await sesionDe(await entrarConGoogle(base, nuevo))).toEqual({ estudio: ctx.estudio, admin: false });
  });

  it("inventada, caducada o anulada no crea nada", async () => {
    const enlace = tokenDe(await crearInvitacion(base, "Nadia"));
    await expect(entrarConGoogle(base, nuevo, "inventada")).rejects.toThrow("ya se ha usado o ha caducado");
    const dentroDeUnMes = { ...base, ahora: new Date(base.ahora.getTime() + 31 * 86_400_000) };
    await expect(entrarConGoogle(dentroDeUnMes, nuevo, enlace)).rejects.toThrow("ha caducado");
    const [i] = await invitacionesPendientes(base);
    await anularInvitacion(base, i.id);
    await expect(entrarConGoogle(base, nuevo, enlace)).rejects.toThrow();
    expect(await db.select().from(ajustes)).toHaveLength(1);
  });

  it("quien solo tiene el enlace no puede terminar el alta de otra persona", async () => {
    const enlace = tokenDe(await crearInvitacion(base, "Nadia"));
    await entrarConGoogle(base, nuevo, enlace);
    await expect(completarAlta(base, enlace, datos())).rejects.toThrow();
    await expect(completarAlta(base, undefined, datos())).rejects.toThrow();
    expect(await db.select().from(ajustes)).toHaveLength(1);
  });

  it("dos altas a la vez con la misma invitación abren un solo estudio", async () => {
    const alta = await empezarAlta();
    const r = await Promise.allSettled([completarAlta(base, alta, datos()), completarAlta(base, alta, datos({ slug: "a-la-vez" }))]);
    expect(r.map((x) => x.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(await db.select().from(ajustes)).toHaveLength(2);
  });

  it("no deja repetir dirección, usar una de la web ni saltarse las condiciones", async () => {
    const alta = await empezarAlta();
    await expect(completarAlta(base, alta, datos({ slug: "mantotheplugg" }))).rejects.toThrow("ya la tiene otro estudio");
    for (const slug of ["panel", "admin", "Privacidad", "ab", "---", ""]) await expect(completarAlta(base, alta, datos({ slug })), slug).rejects.toThrow("dirección");
    await expect(completarAlta(base, alta, datos({ acepto: null }))).rejects.toThrow("condiciones");
    await expect(completarAlta(base, alta, datos({ estudio: " " }))).rejects.toThrow("nombre");
    await completarAlta(base, alta, datos()); // La invitación no se gastó con los errores.
  });

  it("la dirección sale limpia de lo que escriba, y toda página de la web está reservada", async () => {
    expect(["@Manto.The.Plug", "Estudio Ñandú 22", "  -hola- "].map(aSlug)).toEqual(["manto_the_plug", "estudio-nandu-22", "hola"]);
    const { readdirSync } = await import("node:fs");
    const rutas = readdirSync("src/app", { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith("[") && d.name.length > 2);
    for (const { name } of rutas) expect(problemaDeSlug(name), name).not.toBeNull();
    expect(problemaDeSlug("r")).not.toBeNull();
  });
});

describe("traspasar un estudio", () => {
  const manto = { id: "g-manto", email: "manto@gmail.test" };
  const aceptar = () => {
    const d = new FormData();
    d.set("acepto", "on");
    return d;
  };
  async function recibir(quien = manto) {
    const enlace = tokenDe(await crearTraspaso(base, PRIMERO));
    const r = await entrarConGoogle(base, quien, enlace);
    return { enlace, clave: "alta" in r ? r.alta : "" };
  }

  it("pasa entero a la cuenta nueva, y la anterior deja de entrar", async () => {
    const yo = { id: "g-yo", email: "productor@ejemplo.test" };
    const vieja = await entrarConGoogle(base, yo);
    await db.update(ajustes).set({ googlePermiso: "x", calendarioId: "c", calendarioCuenta: "yo@gmail.test" });
    const antes = await leerAjustes(await contextoDe(db, PRIMERO));
    const { enlace, clave } = await recibir();
    expect(await invitacionesPendientes(base)).toMatchObject([{ nota: "Traspaso de MANTOTHEPLUGG" }]);
    // Hasta que acepta, no cambia nada.
    expect(await leerAjustes(await contextoDe(db, PRIMERO))).toEqual(antes);
    await expect(completarAlta(base, clave, new FormData())).rejects.toThrow("condiciones");
    expect(await leerSesion(base, await completarAlta(base, clave, aceptar()))).toEqual({ estudio: PRIMERO, admin: false });

    const ctx = await contextoDe(db, PRIMERO);
    expect(await leerAjustes(ctx)).toEqual({
      ...antes, googleId: "g-manto", emailProductor: "manto@gmail.test", googlePermiso: null, calendarioId: null, calendarioCuenta: null,
      condicionesServicio: expect.any(String), condicionesServicioEn: expect.any(Date), ultimaEntradaEn: expect.any(Date),
    });
    expect(await sesionDe(vieja)).toBeNull();
    await expect(entrarConGoogle(base, yo)).rejects.toThrow("hace falta una invitación");
    expect(await sesionDe(await entrarConGoogle(base, manto))).toEqual({ estudio: PRIMERO, admin: false });
    expect(await invitacionVigente(base, enlace)).toBeNull();
    // Quien lo ha soltado puede abrir otro para sí.
    const otra = await empezarAlta(yo);
    expect((await leerSesion(base, await completarAlta(base, otra, datos({ slug: "mio" }))))!.estudio).not.toBe(PRIMERO);
  });

  it("no se lo puede quedar quien ya tiene otro, y un enlace nuevo anula el anterior", async () => {
    const ocupada = await empezarAlta();
    await completarAlta(base, ocupada, datos());
    await expect(recibir(nuevo)).rejects.toThrow("ya tiene un estudio");
    const viejo = tokenDe(await crearTraspaso(base, PRIMERO));
    await crearTraspaso(base, PRIMERO);
    expect(await invitacionVigente(base, viejo)).toBeNull();
    expect((await leerAjustes(await contextoDe(db, PRIMERO))).googleId).toBeNull();
  });
});

describe("administrar", () => {
  it("ve qué estudios hay y cuánto se usan, sin ningún dato de sus clientes", async () => {
    const [e, ...mas] = await listarEstudios(base);
    expect(mas).toEqual([]);
    expect(e).toMatchObject({ slug: "mantotheplugg", solicitudes: 0, confirmadas: 0, sinRespuesta: 0, ausencias: 0, conCalendario: false, suspendidoEn: null });
    expect(Object.keys(e).sort()).toEqual([
      "ausencias", "conCalendario", "confirmadas", "creadoEn", "email", "estudio", "id", "sinRespuesta", "slug", "solicitudes", "suspendidoEn", "ultimaEntradaEn",
    ]);
  });

  it("cuenta las confirmadas, las que caducan sin respuesta y las ausencias de cada estudio", async () => {
    await completarAlta(base, await empezarAlta(), datos());
    const [uno, dos] = await listarEstudios(base);
    const DIA = 86_400_000;
    const poner = async (estudioId: number, filas: Partial<typeof reservas.$inferInsert>[]) => {
      const [c] = await db.insert(clientes).values({ estudioId, email: "a@x.test", nombre: "Ana", instagram: "ana", creadoEn: base.ahora }).returning();
      let n = 0;
      for (const f of filas) {
        const inicio = new Date(base.ahora.getTime() + ++n * DIA);
        const fin = new Date(inicio.getTime() + 7_200_000);
        await db.insert(reservas).values({
          estudioId, clienteId: c.id, tipoNombre: "Grabación", descripcion: "", condicionesAceptadas: "", cancelacionGratisH: 48,
          estado: "solicitada", inicio, fin, finBloqueo: fin, plazoDesde: base.ahora, creadaEn: base.ahora, ...f,
        });
      }
    };
    const confirmadaEn = base.ahora;
    await poner(uno.id, [
      { estado: "confirmada", confirmadaEn }, { estado: "no_presentado", confirmadaEn }, { estado: "caducada", causa: "sin_respuesta" },
      { estado: "caducada", causa: "senal_vencida" }, {}, { estado: "caducada", causa: "sin_respuesta", creadaEn: new Date(base.ahora.getTime() - 31 * DIA) },
    ]);
    await poner(dos.id, [{ estado: "caducada", causa: "sin_respuesta" }]);
    expect(await listarEstudios(base)).toMatchObject([
      { solicitudes: 5, confirmadas: 2, sinRespuesta: 1, ausencias: 1 },
      { solicitudes: 1, confirmadas: 0, sinRespuesta: 1, ausencias: 0 },
    ]);
  });

  it("suspender cierra las solicitudes y se puede deshacer", async () => {
    const ctx = await contextoDe(db, PRIMERO);
    await suspender(base, PRIMERO, true);
    await expect(huecosLibres(ctx, 120)).rejects.toThrow("no acepta solicitudes");
    await suspender(base, PRIMERO, false);
    expect((await huecosLibres(ctx, 120)).length).toBeGreaterThan(0);
  });

  it("cerca del tope de emails avisa una vez, y después deja de dar códigos", async () => {
    const ya = (n: number, desde = 0) =>
      db.insert(correos).values(Array.from({ length: n }, (_, i) => ({ clave: `n${desde + i}`, para: "x@x.test", asunto: "a", cuerpo: "a", creadoEn: base.ahora, enviadoEn: base.ahora })));
    const ctx = await contextoDe(db, PRIMERO);
    const paraAdmin = async () => (await db.select().from(correos).where(eq(correos.para, "admin@ejemplo.test"))).length;
    await ya(TOPE_AVISO - 10);
    await pedirCodigo({ ...ctx, ahora: base.ahora }, "ana@x.test");
    expect(await paraAdmin()).toBe(0);
    await ya(10, 1000);
    await pedirCodigo({ ...ctx, ahora: base.ahora }, "ana@x.test");
    await enviarPendientes(base);
    expect(await paraAdmin()).toBe(1);
    await ya(TOPE_CODIGOS - TOPE_AVISO, 2000);
    await expect(pedirCodigo({ ...ctx, ahora: base.ahora }, "ana@x.test")).rejects.toThrow("Vuelve a intentarlo en unas horas");
    // Al día siguiente vuelve a funcionar.
    await pedirCodigo({ ...ctx, ahora: new Date(base.ahora.getTime() + 25 * 3_600_000) }, "ana@x.test");
  });
});
