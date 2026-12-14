import { and, eq, inArray, lt, notExists, or, gte, isNull } from "drizzle-orm";
import { ajustes, clientes, codigosAcceso, correos, invitaciones, reservas, sesionesProductor } from "@/db/esquema";
import { ESTADOS_QUE_BLOQUEAN } from "@/dominio/tipos";
import { accionAutomatica, AccionNoPermitida } from "@/dominio/transiciones";
import { CalendarioNoDisponible } from "@/integraciones/calendario";
import { FaltaCalendario } from "@/integraciones/google";
import { buscarDesajustes, sincronizar } from "./agenda";
import { enviarPendientes } from "./avisos";
import { rehacerCalendario } from "./conexion";
import { delEstudio, enEstudio, esBeta, leerAjustes, type Base, type Ctx } from "./contexto";
import { anotarFallo } from "./fallos";
import { PLANTILLAS } from "./plantillas";
import { ejecutar, haceMeses } from "./reservas";

const DIA = 86_400_000;

/** Cuántos estudios se atienden a la vez. */
const A_LA_VEZ = 5;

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
  } catch (e) {
    if (!(e instanceof CalendarioNoDisponible)) throw e;
    if (esBeta() && !ctx.google) return; // Aún no se ha conectado ninguno: no hay nada que avisar.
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
  await base.db.delete(codigosAcceso).where(lt(codigosAcceso.creadoEn, hace(1)));
  await base.db.delete(correos).where(and(isNull(correos.reservaId), lt(correos.creadoEn, hace(30))));
  await base.db.delete(invitaciones).where(and(isNull(invitaciones.usadaEn), lt(invitaciones.caducaEn, hace(30))));
}

/** Borra a los clientes sin actividad en el periodo de conservación. */
async function limpiar(ctx: Ctx) {
  const { reglas } = await leerAjustes(ctx);
  const limite = haceMeses(ctx.ahora, reglas.conservacionMeses);
  await ctx.db.delete(reservas).where(and(delEstudio(ctx, reservas), lt(reservas.fin, limite), lt(reservas.creadaEn, limite)));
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
    ),
  );
}
