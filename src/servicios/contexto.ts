import path from "node:path";
import { eq } from "drizzle-orm";
import { abrirDb, type Db } from "@/db";
import { ajustes, entorno } from "@/db/esquema";
import { CalendarioSimulado, type Calendario } from "@/integraciones/calendario";
import { CalendarioGoogle, descifrar, leerCredenciales } from "@/integraciones/google";
import { correoGmail, CorreoSimulado, type Correo } from "@/integraciones/correo";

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

const global_ = globalThis as unknown as { __db?: Promise<Db> };

function baseDeDatos(): Promise<Db> {
  if (!esLocal() && !esPrototipo())
    throw new Error(
      "Esta versión solo funciona en local: faltan por conectar el calendario, el email y la base de datos reales. Arráncala con «pnpm dev».",
    );
  // Una sola conexión por proceso, también cuando Next.js recarga el código.
  return (global_.__db ??= abrirDb(path.join(/* turbopackIgnore: true */ process.cwd(), process.env.CARPETA_DATOS ?? ".datos/bd")).catch((e) => {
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
    correo: (esPrototipo() && correoGmail()) || new CorreoSimulado(),
    // El reloj se adelanta desde /dev para probar los plazos.
    ahora: new Date(Date.now() + Number(valores.reloj_desfase_ms ?? 0)),
    secreto: valores.secreto,
    urlBase: process.env.URL_BASE ?? `http://localhost:${process.env.PORT ?? 3000}`,
  };
}

/** Con un permiso guardado nunca se vuelve al calendario de prueba, aunque Google falle o falten las credenciales. */
function elegirCalendario(db: Db, cifrado: string | undefined): Pick<Ctx, "calendario" | "google"> {
  if (!cifrado) return { calendario: new CalendarioSimulado(db), google: false };
  const credenciales = leerCredenciales();
  const permiso = credenciales && descifrar(credenciales, cifrado);
  return { calendario: new CalendarioGoogle(credenciales, permiso), google: true };
}

export async function leerAjustes(db: Pick<Db, "select">): Promise<Ajustes> {
  const [a] = await db.select().from(ajustes).where(eq(ajustes.id, 1));
  return a;
}
