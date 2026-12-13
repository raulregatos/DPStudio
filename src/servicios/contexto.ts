import path from "node:path";
import { eq } from "drizzle-orm";
import { abrirDb, abrirPostgres, type Db } from "@/db";
import { ajustes, entorno } from "@/db/esquema";
import { CalendarioSimulado, type Calendario } from "@/integraciones/calendario";
import { CalendarioGoogle, descifrar, leerCredenciales } from "@/integraciones/google";
import { correoGmail, CorreoGmailApi, CorreoSimulado, type Correo } from "@/integraciones/correo";

export interface Ctx {
  db: Db;
  calendario: Calendario;
  /** Conectado a Google Calendar. Si no, usa el calendario de prueba. */
  google: boolean;
  correo: Correo;
  ahora: Date;
  secreto: string;
  urlBase: string;
}

export type Ajustes = typeof ajustes.$inferSelect;

export const esLocal = () => process.env.NODE_ENV !== "production";
/**
 * Sesión de prueba con «pnpm prototipo»: la versión compilada, con los datos de este equipo, emails de verdad
 * y abierta a internet durante un rato. Por eso /dev no existe en este modo.
 */
export const esPrototipo = () => !esLocal() && process.env.PROTOTIPO === "1";

/** La web publicada para el productor y gente de confianza. Los pasos están en docs/beta.md. */
export const esBeta = () => !esLocal() && process.env.BETA === "1";
/** Gente de confianza, no clientes: se avisa en la página. */
export const esPrueba = () => esPrototipo() || esBeta();

const NECESARIAS = ["DATABASE_URL", "EMAIL_PRODUCTOR", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GMAIL_USUARIO", "GMAIL_PERMISO"] as const;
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
  if (!esLocal() && !esPrueba()) throw new Error("Falta decir cómo se publica esta web: pon BETA=1. Para usarla en tu equipo, «pnpm dev».");
  const abrir = () => {
    // Solo en la beta. Aunque DATABASE_URL esté en .env.local para hacer copias, «pnpm dev» no toca esos datos.
    if (!esBeta()) return abrirDb(path.join(/* turbopackIgnore: true */ process.cwd(), process.env.CARPETA_DATOS ?? ".datos/bd"));
    const e = entornoBeta();
    return abrirPostgres(e.DATABASE_URL, e.EMAIL_PRODUCTOR.toLowerCase());
  };
  // Una sola conexión por proceso, también cuando Next.js recarga el código.
  return (global_.__db ??= abrir().catch((e) => {
    global_.__db = undefined;
    throw e;
  }));
}

export async function crearContexto(): Promise<Ctx> {
  return contextoDe(await baseDeDatos());
}

export async function contextoDe(db: Db): Promise<Ctx> {
  const valores = Object.fromEntries((await db.select().from(entorno)).map((e) => [e.clave, e.valor]));
  return {
    db,
    ...elegirCalendario(db, valores.google_permiso),
    correo: elegirCorreo(),
    // El reloj se adelanta desde /dev para probar los plazos.
    ahora: new Date(Date.now() + (esBeta() ? 0 : Number(valores.reloj_desfase_ms ?? 0))),
    secreto: valores.secreto,
    // Render dice su propia dirección en la segunda.
    urlBase: process.env.URL_BASE || process.env.RENDER_EXTERNAL_URL || `http://localhost:${process.env.PORT ?? 3000}`,
  };
}

function elegirCorreo(): Correo {
  if (esBeta()) return new CorreoGmailApi(entornoBeta().GMAIL_USUARIO, leerCredenciales(), entornoBeta().GMAIL_PERMISO);
  return (esPrototipo() && correoGmail()) || new CorreoSimulado();
}

/** Con un permiso guardado nunca se vuelve al calendario de prueba, aunque Google falle o falten las credenciales. */
function elegirCalendario(db: Db, cifrado: string | undefined): Pick<Ctx, "calendario" | "google"> {
  const credenciales = leerCredenciales();
  // En la beta no hay calendario de prueba: hasta conectar el de verdad no se ofrecen huecos.
  if (!cifrado) return esBeta() ? { calendario: new CalendarioGoogle(credenciales, null), google: false } : { calendario: new CalendarioSimulado(db), google: false };
  const permiso = credenciales && descifrar(credenciales, cifrado);
  return { calendario: new CalendarioGoogle(credenciales, permiso), google: true };
}

export async function leerAjustes(db: Pick<Db, "select">): Promise<Ajustes> {
  const [a] = await db.select().from(ajustes).where(eq(ajustes.id, 1));
  return a;
}
