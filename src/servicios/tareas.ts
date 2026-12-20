import { and, eq, inArray, lt, notExists, or, gte, isNull, sql } from "drizzle-orm";
import { ajustes, clientes, codigosAcceso, correos, descargas, entorno, invitaciones, reservas, sesionesCliente, sesionesProductor } from "@/db/esquema";
import { ESTADOS_QUE_BLOQUEAN } from "@/dominio/tipos";
import { accionAutomatica, AccionNoPermitida } from "@/dominio/transiciones";
import { CalendarioDesconectado, CalendarioNoDisponible } from "@/integraciones/calendario";
import { FaltaCalendario } from "@/integraciones/google";
import { buscarDesajustes, sincronizar } from "./agenda";
import { enviarPendientes } from "./avisos";
import { rehacerCalendario } from "./conexion";
import { delEstudio, enEstudio, esBeta, leerAjustes, type Base, type Ctx } from "./contexto";
import { resumirDescargas } from "./descargas";
import { anotarFallo } from "./fallos";
import { PLANTILLAS } from "./plantillas";
import { ejecutar, haceMeses } from "./reservas";

const DIA = 86_400_000;

/** Cuántos estudios se atienden a la vez. */
const A_LA_VEZ = 5;

const TURNO = "turno_tarea_periodica";

/**
 * Mientras Render publica una versión nueva conviven dos servidores, cada uno con su tarea periódica. Todo está pensado para
 * repetirse sin daño, pero así solo pasa uno a la vez. El turno lleva su caducidad: si un servidor se cae a medias, caduca
 * solo. Va con el reloj real, porque el de /dev puede ir hacia atrás. Devuelve si le ha tocado.
 */
export async function enTurno(base: Pick<Base, "db">, hacer: () => Promise<void>, minutos = 10): Promise<boolean> {
  const ahora = Date.now();
  const hasta = String(ahora + minutos * 60_000);
  const [mio] = await base.db
    .insert(entorno)
    .values({ clave: TURNO, valor: hasta })
    .onConflictDoUpdate({ target: entorno.clave, set: { valor: hasta }, setWhere: sql`${entorno.valor}::bigint < ${ahora}` })
    .returning({ clave: entorno.clave });
  if (!mio) return false;
  try {
    await hacer();
    return true;
  } finally {
    // Solo el suyo: si ha tardado tanto que el turno ya es de otro, no se lo quita.
    await base.db.delete(entorno).where(and(eq(entorno.clave, TURNO), eq(entorno.valor, hasta)));
  }
}

/** La pasada de toda la web. Cada estudio va por su cuenta: si uno falla, los demás siguen. */
export async function ejecutarTodas(base: Base) {
  await limpiarAccesos(base);
  const todos = await base.db.select().from(ajustes).orderBy(ajustes.id);
  for (let i = 0; i < todos.length; i += A_LA_VEZ)
    await Promise.all(
      todos.slice(i, i + A_LA_VEZ).map((a) =>
        ejecutarTareas(enEstudio(base, a)).catch((e) => {
          console.error(`Fallo en la tarea periódica del estudio ${a.id}`, e);
          anotarFallo(e);
        }),
      ),
    );
  await enviarPendientes(base);
}

/**
 * Pasada periódica de un estudio. Se puede repetir o solapar sin efectos: cada acción comprueba
 * de nuevo si toca, y cada aviso tiene una clave única.
 */
export async function ejecutarTareas(ctx: Ctx) {
  await avanzarReservas(ctx);
  await revisarCalendario(ctx);
  await resumirDescargas(ctx);
  await limpiar(ctx);
  await enviarPendientes(ctx);
}

async function avanzarReservas(ctx: Ctx) {
  const { reglas } = await leerAjustes(ctx);
  const activas = await ctx.db.select().from(reservas).where(and(delEstudio(ctx, reservas), inArray(reservas.estado, ESTADOS_QUE_BLOQUEAN)));
  for (let r of activas) {
    // Pueden tocar varias seguidas si la tarea ha estado parada.
    for (let accion = accionAutomatica(r, ctx.ahora, reglas); accion; accion = accionAutomatica(r, ctx.ahora, reglas)) {
      try {
        r = await ejecutar(ctx, r.id, accion);
      } catch (e) {
        if (!(e instanceof AccionNoPermitida)) {
          console.error(`Fallo al procesar la reserva ${r.id}`, e);
          anotarFallo(e);
        }
        break;
      }
    }
  }
}

/** Un tropiezo de Google suele pasarse solo: se avisa al productor si dura estas pasadas seguidas (unos 15 minutos). */
export const PASADAS_PARA_AVISAR = 3;
export const claveFallosCalendario = (estudio: number) => `fallos_calendario:${estudio}`;

/** Cuántas pasadas seguidas lleva fallando el calendario de este estudio, contando esta. */
async function contarFallo(ctx: Ctx): Promise<number> {
  const [{ valor }] = await ctx.db
    .insert(entorno)
    .values({ clave: claveFallosCalendario(ctx.estudio), valor: "1" })
    .onConflictDoUpdate({ target: entorno.clave, set: { valor: sql`(${entorno.valor}::int + 1)::text` } })
    .returning({ valor: entorno.valor });
  return Number(valor);
}

async function revisarCalendario(ctx: Ctx) {
  const a = await leerAjustes(ctx);
  try {
    // Comprueba la conexión aunque no haya reservas.
    await ctx.calendario.eventos(ctx.ahora, new Date(ctx.ahora.getTime() + 60_000)).catch(async (e) => {
      // Ha borrado el calendario de sesiones: se hace otro y vuelven todas.
      if (!(e instanceof FaltaCalendario) || !a.calendarioId) throw e;
      await rehacerCalendario(ctx, a);
    });
    const pendientes = await ctx.db.select({ id: reservas.id }).from(reservas).where(and(delEstudio(ctx, reservas), eq(reservas.calendarioPendiente, true)));
    for (const { id } of pendientes) await sincronizar(ctx, id);
    for (const { id, desajuste } of await buscarDesajustes(ctx)) {
      await ctx.db.transaction(async (tx) => {
        const suya = and(delEstudio(ctx, reservas), eq(reservas.id, id));
        const [r] = await tx.select().from(reservas).where(suya).for("update");
        if (!r || r.calendarioPendiente) return;
        // Sin email: ha sido él quien ha tocado el calendario. Lo ve en la ficha.
        await tx.update(reservas).set({ desajuste, version: r.version + 1 }).where(suya);
      });
    }
    await ctx.db.delete(entorno).where(eq(entorno.clave, claveFallosCalendario(ctx.estudio)));
  } catch (e) {
    if (!(e instanceof CalendarioNoDisponible)) throw e;
    if (esBeta() && !ctx.google) return; // Aún no se ha conectado ninguno: no hay nada que avisar.
    // Si hay que volver a conectar, a la primera. Si no, solo cuando dura.
    if (!(e instanceof CalendarioDesconectado) && (await contarFallo(ctx)) < PASADAS_PARA_AVISAR) return;
    const { asunto, cuerpo } = PLANTILLAS.calendario_caido_productor;
    await ctx.db
      .insert(correos)
      .values({
        estudioId: ctx.estudio,
        clave: `calendario:${ctx.estudio}:${ctx.ahora.toISOString().slice(0, 10)}`, // uno al día como mucho
        para: a.emailProductor,
        asunto,
        cuerpo,
        botones: [{ texto: "Ir a Ajustes", url: `${ctx.urlBase}/panel/ajustes` }],
        creadoEn: ctx.ahora,
      })
      .onConflictDoNothing();
  }
}

/** Accesos gastados y mensajes sueltos, de toda la web. */
async function limpiarAccesos(base: Base) {
  const hace = (dias: number) => new Date(base.ahora.getTime() - dias * DIA);
  await base.db.delete(sesionesProductor).where(lt(sesionesProductor.caducaEn, base.ahora));
  await base.db.delete(sesionesCliente).where(lt(sesionesCliente.caducaEn, base.ahora));
  await base.db.delete(codigosAcceso).where(lt(codigosAcceso.creadoEn, hace(1)));
  await base.db.delete(correos).where(and(isNull(correos.reservaId), lt(correos.creadoEn, hace(30))));
  await base.db.delete(invitaciones).where(and(isNull(invitaciones.usadaEn), lt(invitaciones.caducaEn, hace(30))));
}

/** Borra a los clientes sin actividad en el periodo de conservación. Descargar un beat también es actividad. */
async function limpiar(ctx: Ctx) {
  const { reglas } = await leerAjustes(ctx);
  const limite = haceMeses(ctx.ahora, reglas.conservacionMeses);
  await ctx.db.delete(reservas).where(and(delEstudio(ctx, reservas), lt(reservas.fin, limite), lt(reservas.creadaEn, limite)));
  await ctx.db.delete(descargas).where(and(delEstudio(ctx, descargas), lt(descargas.en, limite)));
  await ctx.db.delete(clientes).where(
    and(
      delEstudio(ctx, clientes),
      lt(clientes.creadoEn, limite),
      notExists(
        ctx.db
          .select()
          .from(reservas)
          .where(and(eq(reservas.clienteId, clientes.id), or(gte(reservas.fin, limite), gte(reservas.creadaEn, limite)))),
      ),
      // Las que quedan son todas recientes.
      notExists(ctx.db.select().from(descargas).where(and(delEstudio(ctx, descargas), eq(descargas.clienteId, clientes.id)))),
    ),
  );
}
