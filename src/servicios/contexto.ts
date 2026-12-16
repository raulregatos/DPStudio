import path from "node:path";
import { eq, type SQL } from "drizzle-orm";
import { after } from "next/server";
import type { PgColumn } from "drizzle-orm/pg-core";
import { abrirDb, abrirPostgres, type Db } from "@/db";
import { ajustes, entorno, reservas } from "@/db/esquema";
import { CalendarioSimulado, type Calendario } from "@/integraciones/calendario";
import { CalendarioGoogle, credencialesCorreo, descifrar, leerCredenciales } from "@/integraciones/google";
import { correoGmail, CorreoGmailApi, CorreoSimulado, type Correo } from "@/integraciones/correo";
import { direccionWeb } from "./direccion-web";
import { anotarFallo } from "./fallos";

/** Lo común a toda la web. Con esto no se llega a los datos de ningún estudio. */
export interface Base {
  db: Db;
  correo: Correo;
  ahora: Date;
  secreto: string;
  urlBase: string;
  /** Hace algo que no debe hacer esperar a nadie, como llevar una reserva al calendario. */
  segundoPlano: (tarea: () => Promise<void>) => Promise<void>;
}

/**
 * Una petición dentro de un estudio. Cuál es sale de la dirección, de la sesión o de un enlace firmado, nunca de lo que
 * envíe el navegador. Toda consulta a una tabla con estudio lleva `delEstudio`.
 */
export interface Ctx extends Base {
  estudio: number;
  calendario: Calendario;
  /** Conectado a Google Calendar. Si no, usa el calendario de prueba. */
  google: boolean;
}

export type Ajustes = typeof ajustes.$inferSelect;

/** El filtro que separa a un estudio de los demás. */
export const delEstudio = (ctx: Pick<Ctx, "estudio">, tabla: { estudioId: PgColumn }) => eq(tabla.estudioId, ctx.estudio);

export const esLocal = () => process.env.NODE_ENV !== "production";
/**
 * Sesión de prueba con «pnpm prototipo»: la versión compilada, con los datos de este equipo, emails de verdad
 * y abierta a internet durante un rato. Por eso /dev no existe en este modo.
 */
export const esPrototipo = () => !esLocal() && process.env.PROTOTIPO === "1";

/** La web publicada, por invitación. Los pasos están en docs/beta.md. */
export const esBeta = () => !esLocal() && process.env.BETA === "1";
const publicada = () => esPrototipo() || esBeta();

const NECESARIAS = ["DATABASE_URL", "EMAIL_ADMIN", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GMAIL_USUARIO", "GMAIL_PERMISO"] as const;
type Entorno = Record<(typeof NECESARIAS)[number], string>;

/** Con algo a medias la web parecería funcionar y perdería avisos: es mejor que no abra. */
function entornoBeta(): Entorno {
  const valores = NECESARIAS.map((clave) => [clave, process.env[clave]?.trim() ?? ""]);
  const faltan = valores.filter(([, valor]) => !valor).map(([clave]) => clave);
  if (faltan.length) throw new Error(`Faltan variables en el servidor: ${faltan.join(", ")}.`);
  return Object.fromEntries(valores);
}

const global_ = globalThis as unknown as { __db?: Promise<Db> };

function baseDeDatos(): Promise<Db> {
  if (!esLocal() && !publicada()) throw new Error("Falta decir cómo se publica esta web: pon BETA=1. Para usarla en tu equipo, «pnpm dev».");
  const abrir = () => {
    // Solo en la beta. Aunque DATABASE_URL esté en .env.local para hacer copias, «pnpm dev» no toca esos datos.
    if (!esBeta()) return abrirDb(path.join(/* turbopackIgnore: true */ process.cwd(), process.env.CARPETA_DATOS ?? ".datos/bd"));
    return abrirPostgres(entornoBeta().DATABASE_URL);
  };
  // Una sola conexión por proceso, también cuando Next.js recarga el código.
  return (global_.__db ??= abrir().catch((e) => {
    global_.__db = undefined;
    throw e;
  }));
}

export async function crearBase(): Promise<Base> {
  return baseDe(await baseDeDatos());
}

export async function baseDe(db: Db): Promise<Base> {
  const valores = Object.fromEntries((await db.select().from(entorno)).map((e) => [e.clave, e.valor]));
  return {
    db,
    correo: elegirCorreo(),
    // El reloj se adelanta desde /dev para probar los plazos.
    ahora: new Date(Date.now() + (esBeta() ? 0 : Number(valores.reloj_desfase_ms ?? 0))),
    secreto: valores.secreto,
    // Render dice su propia dirección en la segunda.
    urlBase: direccionWeb(),
    segundoPlano: enSegundoPlano,
  };
}

/**
 * En una petición, después de responder: así quien pide hora no espera a Google ni a Gmail. Fuera de una petición (la tarea
 * periódica, las pruebas) no hay a quién responder, y se hace en el momento: `after` lo dice lanzando un error. Lo que hace
 * ya está guardado en la base de datos, así que si se pierde, la tarea periódica lo repite.
 */
async function enSegundoPlano(tarea: () => Promise<void>) {
  const segura = () =>
    tarea().catch((e) => {
      console.error("Fallo al terminar después de guardar", e);
      anotarFallo(e);
    });
  try {
    after(segura);
  } catch {
    await segura();
  }
}

/** Entra en un estudio. Solo aquí se decide con qué calendario trabaja cada uno. */
export const enEstudio = (base: Base, a: Pick<Ajustes, "id" | "googlePermiso" | "calendarioId">): Ctx => ({
  ...base,
  estudio: a.id,
  ...elegirCalendario(base.db, a),
});

async function buscar(base: Base, donde: SQL): Promise<Ctx | null> {
  const [a] = await base.db.select().from(ajustes).where(donde);
  return a ? enEstudio(base, a) : null;
}
export const estudioPorId = (base: Base, id: number) => buscar(base, eq(ajustes.id, id));
export const estudioPorSlug = (base: Base, slug: string) => buscar(base, eq(ajustes.slug, slug));
/** El estudio al que pertenece una reserva. El id tiene que venir de un enlace con la firma comprobada. */
export async function estudioDeReserva(base: Base, id: string): Promise<Ctx | null> {
  const [r] = await base.db.select({ estudio: reservas.estudioId }).from(reservas).where(eq(reservas.id, id));
  return r ? estudioPorId(base, r.estudio) : null;
}

/** El de ejemplo, que es el primero. Solo para /dev. */
export async function estudioDePruebas(): Promise<Ctx> {
  if (!esLocal()) throw new Error("Solo existe en local.");
  const base = await crearBase();
  const [a] = await base.db.select().from(ajustes).orderBy(ajustes.id).limit(1);
  return enEstudio(base, a);
}

/** El estudio con ese número, ya dentro. Para las tareas y las pruebas, que saben cuál quieren. */
export async function contextoDe(db: Db, estudio: number): Promise<Ctx> {
  const ctx = await estudioPorId(await baseDe(db), estudio);
  if (!ctx) throw new Error(`No existe el estudio ${estudio}.`);
  return ctx;
}

function elegirCorreo(): Correo {
  if (esBeta()) return new CorreoGmailApi(entornoBeta().GMAIL_USUARIO, credencialesCorreo(), entornoBeta().GMAIL_PERMISO);
  return (esPrototipo() && correoGmail()) || new CorreoSimulado();
}

/** Con un permiso guardado nunca se vuelve al calendario de prueba, aunque Google falle o falten las credenciales. */
function elegirCalendario(db: Db, a: Pick<Ajustes, "id" | "googlePermiso" | "calendarioId">): Pick<Ctx, "calendario" | "google"> {
  const credenciales = leerCredenciales();
  // En la beta no hay calendario de prueba: hasta conectar el de verdad no se ofrecen huecos.
  if (!a.googlePermiso)
    return esBeta()
      ? { calendario: new CalendarioGoogle(credenciales, null, null), google: false }
      : { calendario: new CalendarioSimulado(db, a.id), google: false };
  const permiso = credenciales && descifrar(credenciales, a.googlePermiso);
  return { calendario: new CalendarioGoogle(credenciales, permiso, a.calendarioId), google: true };
}

export async function leerAjustes(ctx: Pick<Ctx, "db" | "estudio">): Promise<Ajustes> {
  const [a] = await ctx.db.select().from(ajustes).where(eq(ajustes.id, ctx.estudio));
  return a;
}

/** El email de quien administra la web: reparte invitaciones y ve qué estudios hay. */
export const emailAdmin = () => process.env.EMAIL_ADMIN?.trim().toLowerCase() || (esLocal() ? "admin@ejemplo.test" : "");
