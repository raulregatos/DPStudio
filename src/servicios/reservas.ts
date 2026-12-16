import { and, count, desc, eq, gt, inArray, isNull, lte, sql } from "drizzle-orm";
import { DateTime } from "luxon";
import { esSolape, type Tx } from "@/db";
import { clientes, codigosAcceso, extras, historialReserva, reservas, tiposSesion } from "@/db/esquema";
import { prepararAgenda } from "@/dominio/agenda";
import { chocan, diasAbiertos, duracionValida, huecoValido, iniciosLibres, ocupadosDelDia } from "@/dominio/disponibilidad";
import { enHoras, HORA, MINUTO, plazoRespuesta, sumarHoras } from "@/dominio/plazos";
import { CONDICIONES_ANTERIORES, CONDICIONES_INICIALES, CONDICIONES_SIN_SENAL } from "@/dominio/iniciales";
import { minimoDeSesion } from "@/dominio/precios";
import type { Dia } from "@/dominio/semana";
import { ESTADOS_PENDIENTES, ESTADOS_QUE_BLOQUEAN } from "@/dominio/tipos";
import { AccionNoPermitida, aplicar, estaVencida, type Accion } from "@/dominio/transiciones";
import { CalendarioNoDisponible } from "@/integraciones/calendario";
import { AccesoDenegado, comprobarCodigo } from "./acceso";
import { conflictosManuales, eventosPropios, finConMargen, ocupados, sincronizar } from "./agenda";
import { enviarPendientes, guardarAviso, type Cliente, type Reserva } from "./avisos";
import { delEstudio, leerAjustes, type Ajustes, type Ctx } from "./contexto";
import { faltaPorHacer } from "./puesta";

export class HuecoOcupado extends Error {
  constructor(mensaje = "Ese hueco acaba de ocuparse. Elige otro.") {
    super(mensaje);
  }
}
/** El productor tiene otro evento a esa hora y aún no ha dicho que quiere seguir. */
export class ConflictoCalendario extends Error {}
export class DatosNoValidos extends Error {}

/** Errores pensados para que los lea la persona. El resto son fallos nuestros. */
export const esErrorPrevisto = (e: unknown): e is Error =>
  e instanceof AccionNoPermitida ||
  e instanceof EstudioSinPreparar ||
  e instanceof HuecoOcupado ||
  e instanceof ConflictoCalendario ||
  e instanceof DatosNoValidos ||
  e instanceof AccesoDenegado ||
  e instanceof CalendarioNoDisponible;

/** Las que se escriben solas según pida señal o no. */
export const condicionesAutomaticas = (a: Pick<Ajustes, "usaSenal">) => (a.usaSenal ? CONDICIONES_INICIALES : CONDICIONES_SIN_SENAL);
export const condicionesPropias = (a: Ajustes) => (a.condiciones === CONDICIONES_ANTERIORES ? "" : a.condiciones);
export const conHoras = (texto: string, h: number) => texto.replaceAll("{horas} horas", enHoras(h)).replaceAll("{horas}", String(h));
export const condicionesVigentes = (a: Ajustes) => conHoras(condicionesPropias(a) || condicionesAutomaticas(a), a.reglas.cancelacionGratisH);

/** Con la puesta en marcha a medias no se aceptan solicitudes. */
export class EstudioSinPreparar extends Error {}
async function exigirPreparado(ctx: Ctx, a: Ajustes) {
  if (a.suspendidoEn) throw new EstudioSinPreparar("Este estudio no acepta solicitudes.");
  if ((await faltaPorHacer(ctx, a)).some((f) => f.donde !== "calendario")) // El calendario da su propio error al leerlo.
    throw new EstudioSinPreparar("Ahora mismo no se pueden pedir sesiones. Vuelve a intentarlo más tarde.");
}

/**
 * La agenda que ve el cliente: las horas de inicio libres para una duración y qué tramos están ocupados.
 * De lo ocupado solo se sabe cuándo, nunca qué es.
 */
export async function huecosLibres(ctx: Ctx, minutos: number): Promise<Dia[]> {
  const a = await leerAjustes(ctx);
  const { reglas } = a;
  await exigirPreparado(ctx, a);
  if (!duracionValida(minutos, reglas)) throw new DatosNoValidos("Elige una duración de la lista.");
  await caducarVencidas(ctx);
  const ocupado = await ocupados(ctx, ctx.ahora, sumarHoras(ctx.ahora, (reglas.antelacionMaxDias + 1) * 24));
  return diasAbiertos(reglas, ctx.ahora).map((fecha) => ({
    fecha,
    inicios: iniciosLibres(fecha, minutos, reglas, ocupado, ctx.ahora).map((d) => d.toISOString()),
    ocupados: ocupadosDelDia(fecha, reglas, ocupado).map((o): [string, string] => [o.inicio.toISOString(), o.fin.toISOString()]),
    desde: sumarHoras(ctx.ahora, reglas.antelacionMinH).toISOString(),
  }));
}

/** Una reserva concreta, solo si es de este estudio. Para los demás, no existe. */
const esta = (ctx: Ctx, id: string) => and(delEstudio(ctx, reservas), eq(reservas.id, id));

export interface DatosSolicitud {
  tipoSesionId: string;
  inicio: Date;
  minutos: number;
  nombre: string;
  instagram: string;
  email: string;
  descripcion: string;
  codigo: string;
  /** Los ids de los extras que añade, como mezcla y máster. */
  extras?: string[];
}

export async function solicitar(ctx: Ctx, d: DatosSolicitud): Promise<Reserva> {
  const a = await leerAjustes(ctx);
  await exigirPreparado(ctx, a);
  const [tipo] = await ctx.db
    .select()
    .from(tiposSesion)
    .where(and(delEstudio(ctx, tiposSesion), eq(tiposSesion.id, d.tipoSesionId), eq(tiposSesion.activo, true)));
  if (!tipo) throw new DatosNoValidos("Ese tipo de sesión ya no está disponible. Elige otro.");
  if (d.minutos < minimoDeSesion(tipo, a.reglas.duracionMinH * 60))
    throw new DatosNoValidos(`«${tipo.nombre}» dura al menos ${tipo.horasIncluidas} horas. Elige más tiempo.`);
  const pedidos = [...new Set(d.extras ?? [])];
  const elegidos = pedidos.length
    ? await ctx.db
        .select({ nombre: extras.nombre, precio: extras.precio })
        .from(extras)
        .where(and(delEstudio(ctx, extras), eq(extras.activo, true), inArray(extras.id, pedidos)))
        .orderBy(extras.orden)
    : [];
  if (elegidos.length !== pedidos.length) throw new DatosNoValidos("Alguno de los extras ya no está disponible. Recarga la página.");

  const codigoId = await comprobarCodigo(ctx, d.email, d.codigo);

  await caducarVencidas(ctx);
  const hueco = { inicio: d.inicio, fin: new Date(d.inicio.getTime() + d.minutos * MINUTO) };
  if (!huecoValido(hueco, a.reglas, await ocupados(ctx, hueco.inicio, hueco.fin), ctx.ahora)) throw new HuecoOcupado();

  const creada = await traducirSolape(() =>
    ctx.db.transaction(async (tx) => {
      // Un cliente no puede colar dos solicitudes enviándolas a la vez.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`${ctx.estudio}:${d.email}`}))`);
      const [{ pendientes }] = await tx
        .select({ pendientes: count() })
        .from(reservas)
        .innerJoin(clientes, eq(clientes.id, reservas.clienteId))
        .where(and(delEstudio(ctx, reservas), eq(clientes.email, d.email), inArray(reservas.estado, ESTADOS_PENDIENTES)));
      if (pendientes >= a.reglas.maxPendientes)
        throw new DatosNoValidos(
          "Ya tienes una solicitud pendiente. Espera la respuesta o cancélala desde el enlace que te enviamos por email.",
        );
      const usados = await tx
        .update(codigosAcceso)
        .set({ usadoEn: ctx.ahora })
        .where(and(eq(codigosAcceso.id, codigoId), isNull(codigosAcceso.usadoEn)))
        .returning();
      if (usados.length === 0) throw new DatosNoValidos("Ese código ya se ha usado. Pide otro.");

      const datosCliente = { nombre: d.nombre, instagram: d.instagram };
      const [cliente] = await tx
        .insert(clientes)
        .values({ estudioId: ctx.estudio, email: d.email, ...datosCliente, creadoEn: ctx.ahora })
        .onConflictDoUpdate({ target: [clientes.estudioId, clientes.email], set: datosCliente })
        .returning();
      const [reserva] = await tx
        .insert(reservas)
        .values({
          estudioId: ctx.estudio,
          clienteId: cliente.id,
          tipoSesionId: tipo.id,
          tipoNombre: tipo.nombre,
          precioHora: tipo.precioHora,
          horasIncluidas: tipo.horasIncluidas,
          precioBloque: tipo.precioBloque,
          extras: elegidos,
          descripcion: d.descripcion,
          condicionesAceptadas: condicionesVigentes(a),
          cancelacionGratisH: a.reglas.cancelacionGratisH,
          estado: "solicitada",
          ...hueco,
          finBloqueo: finConMargen(hueco.fin, a.reglas.margenMin),
          plazoDesde: ctx.ahora,
          venceEn: plazoRespuesta(ctx.ahora, hueco.inicio, a.reglas),
          creadaEn: ctx.ahora,
        })
        .returning();
      await anotar(tx, reserva, "solicitar", ctx.ahora);
      await guardarAviso(tx, ctx, a, reserva, cliente, "solicitud_cliente");
      await guardarAviso(tx, ctx, a, reserva, cliente, "solicitud_productor");
      return reserva;
    }),
  );
  await despues(ctx, creada.id);
  return creada;
}

/**
 * Aplica una acción a una reserva. La fila se bloquea, así que dos acciones simultáneas
 * se resuelven en orden y la segunda ve el resultado de la primera.
 */
export async function ejecutar(
  ctx: Ctx,
  id: string,
  accion: Accion,
  opciones: { conflictoVisto?: boolean } = {},
): Promise<Reserva> {
  const a = await leerAjustes(ctx);

  if (accion.tipo === "proponer") {
    const choca = (await ocupados(ctx, accion.inicio, accion.fin, id)).some((o) =>
      chocan(accion, o, a.reglas.margenMin),
    );
    if (choca) throw new HuecoOcupado("Ya tienes algo a esa hora o demasiado cerca. Elige otra.");
  }
  if (accion.tipo === "aceptar_propuesta") {
    // Desde que la propuso, el productor ha podido apuntar algo a esa hora en su calendario.
    const [r] = await ctx.db.select().from(reservas).where(esta(ctx, id));
    const sigue = r && r.estado === "solicitada" && r.propuestaPendiente && !estaVencida(r, ctx.ahora);
    if (sigue && (await ocupados(ctx, r.inicio, r.fin, id)).some((o) => chocan(r, o, a.reglas.margenMin)))
      throw new HuecoOcupado(`Esa hora ya no está libre. Escribe a ${a.productor || a.estudio} por Instagram para buscar otra.`);
  }
  if ((accion.tipo === "confirmar" || accion.tipo === "pedir_senal") && !opciones.conflictoVisto) {
    const [r] = await ctx.db.select().from(reservas).where(esta(ctx, id));
    const [otro] = r ? await conflictosManuales(ctx, r) : [];
    if (otro)
      throw new ConflictoCalendario("Ya tienes algo en tu calendario a esa hora. Revísalo antes de seguir.");
  }

  const resultado = await traducirSolape(() =>
    ctx.db.transaction(async (tx) => {
      const [r] = await tx.select().from(reservas).where(esta(ctx, id)).for("update");
      if (!r) throw new AccionNoPermitida("Esta reserva no existe.");
      // Si el plazo ya ha vencido, se libera el hueco aunque la tarea periódica no haya pasado.
      const vencida = accion.tipo !== "caducar" && estaVencida(r, ctx.ahora);
      const real: Accion = vencida ? { tipo: "caducar" } : accion;
      const { cambios, avisos } = aplicar(r, real, ctx.ahora, a.reglas);
      const [nueva] = await tx
        .update(reservas)
        .set({
          ...cambios,
          ...(cambios.fin && { finBloqueo: finConMargen(cambios.fin, a.reglas.margenMin) }),
          ...((cambios.estado || cambios.inicio) && { calendarioPendiente: true }),
          version: r.version + 1,
        })
        .where(esta(ctx, id))
        .returning();
      await anotar(tx, nueva, real.tipo === "cancelar" ? `cancelar_${real.aPeticion ? "peticion" : real.por}` : real.tipo, ctx.ahora);
      const [cliente] = await tx.select().from(clientes).where(eq(clientes.id, r.clienteId));
      for (const aviso of avisos) await guardarAviso(tx, ctx, a, nueva, cliente, aviso);
      return { nueva, vencida };
    }),
  );
  await despues(ctx, id);
  if (resultado.vencida) throw new AccionNoPermitida("El plazo ha vencido y el hueco ha quedado libre.");
  return resultado.nueva;
}

/**
 * El pago llegó con la reserva ya caducada: crea otra confirmada en el mismo hueco, si sigue libre.
 */
export async function recrear(ctx: Ctx, id: string): Promise<Reserva> {
  const a = await leerAjustes(ctx);
  const [r] = await ctx.db.select().from(reservas).where(esta(ctx, id));
  if (!r || r.estado !== "caducada") throw new AccionNoPermitida("Solo se puede recuperar una solicitud caducada.");
  if (r.inicio <= ctx.ahora) throw new AccionNoPermitida("La hora de esa sesión ya ha pasado.");
  await caducarVencidas(ctx);
  if ((await ocupados(ctx, r.inicio, r.fin)).some((o) => chocan(r, o, a.reglas.margenMin)))
    throw new HuecoOcupado("Ese hueco ya está ocupado. Si has cobrado la señal, devuélvela.");
  const nueva = await traducirSolape(() =>
    ctx.db.transaction(async (tx) => {
      const [creada] = await tx
        .insert(reservas)
        .values({
          estudioId: ctx.estudio,
          clienteId: r.clienteId,
          tipoSesionId: r.tipoSesionId,
          tipoNombre: r.tipoNombre,
          precioHora: r.precioHora,
          horasIncluidas: r.horasIncluidas,
          precioBloque: r.precioBloque,
          extras: r.extras,
          descripcion: r.descripcion,
          referenciaUrl: r.referenciaUrl,
          condicionesAceptadas: r.condicionesAceptadas,
          cancelacionGratisH: r.cancelacionGratisH,
          estado: "confirmada",
          inicio: r.inicio,
          fin: r.fin,
          finBloqueo: finConMargen(r.fin, a.reglas.margenMin),
          plazoDesde: ctx.ahora,
          confirmadaEn: ctx.ahora,
          senalImporte: r.senalImporte,
          senalRecibidaEn: r.senalImporte === null ? null : ctx.ahora,
          creadaEn: ctx.ahora,
        })
        .returning();
      await anotar(tx, creada, "recrear", ctx.ahora);
      const [cliente] = await tx.select().from(clientes).where(eq(clientes.id, r.clienteId));
      await guardarAviso(tx, ctx, a, creada, cliente, "confirmada_cliente");
      return creada;
    }),
  );
  await despues(ctx, nueva.id);
  return nueva;
}

/** El productor quiere que el evento vuelva a su sitio. */
export async function restaurarEvento(ctx: Ctx, id: string) {
  await ctx.db.update(reservas).set({ calendarioPendiente: true }).where(esta(ctx, id));
  await sincronizar(ctx, id);
}

/** Libera los huecos cuyo plazo ha pasado, sin esperar a la tarea periódica. */
export async function caducarVencidas(ctx: Ctx) {
  const vencidas = await ctx.db
    .select({ id: reservas.id })
    .from(reservas)
    .where(and(delEstudio(ctx, reservas), inArray(reservas.estado, ESTADOS_PENDIENTES), lte(reservas.venceEn, ctx.ahora)));
  for (const { id } of vencidas) {
    try {
      await ejecutar(ctx, id, { tipo: "caducar" });
    } catch (e) {
      // Otra petición se ha adelantado.
      if (!(e instanceof AccionNoPermitida)) throw e;
    }
  }
}

export interface Ficha {
  reserva: Reserva;
  cliente: Cliente;
}

export async function leerReserva(ctx: Ctx, id: string): Promise<Ficha | null> {
  const [f] = await ctx.db
    .select()
    .from(reservas)
    .innerJoin(clientes, eq(clientes.id, reservas.clienteId))
    .where(esta(ctx, id));
  return f ? { reserva: f.reservas, cliente: f.clientes } : null;
}

export const leerHistorial = (ctx: Ctx, id: string) =>
  ctx.db
    .select({ id: historialReserva.id, accion: historialReserva.accion, en: historialReserva.en })
    .from(historialReserva)
    .innerJoin(reservas, eq(reservas.id, historialReserva.reservaId))
    .where(esta(ctx, id))
    .orderBy(historialReserva.en);

export interface Antecedentes {
  realizadas: number;
  ausencias: number;
  tardias: number;
}

/** Lo que han hecho estos clientes en el periodo que se conserva el historial. */
export async function antecedentes(ctx: Ctx, clienteIds: string[], meses: number): Promise<(clienteId: string) => Antecedentes> {
  const filas =
    clienteIds.length === 0
      ? []
      : await ctx.db
          .select({ clienteId: reservas.clienteId, estado: reservas.estado, tardia: reservas.tardia, n: count() })
          .from(reservas)
          .where(and(delEstudio(ctx, reservas), inArray(reservas.clienteId, clienteIds), gt(reservas.inicio, haceMeses(ctx.ahora, meses))))
          .groupBy(reservas.clienteId, reservas.estado, reservas.tardia);
  return (id) => {
    const suma = (f: (x: (typeof filas)[number]) => boolean) =>
      filas.filter((x) => x.clienteId === id && f(x)).reduce((t, x) => t + x.n, 0);
    return {
      realizadas: suma((x) => x.estado === "realizada"),
      ausencias: suma((x) => x.estado === "no_presentado"),
      tardias: suma((x) => x.estado === "cancelada" && x.tardia),
    };
  };
}

export function haceMeses(ahora: Date, meses: number): Date {
  const d = new Date(ahora);
  d.setUTCMonth(d.getUTCMonth() - meses);
  return d;
}

/** Todo lo que enseña el panel, de una vez. Sin conexión con el calendario, `propios` es nulo y lo demás sigue saliendo. */
export async function leerPanel(ctx: Ctx) {
  await caducarVencidas(ctx);
  const [a, { activas, cerradas }] = await Promise.all([leerAjustes(ctx), listarPanel(ctx)]);
  const z = a.reglas.zona;
  const hoy = DateTime.fromJSDate(ctx.ahora, { zone: z }).startOf("day");
  // Una hora propuesta puede caer más allá de lo que pueden pedir los clientes.
  const ultima = activas.at(-1);
  const dias = Math.max(a.reglas.antelacionMaxDias, ultima ? Math.ceil((ultima.reserva.fin.getTime() - hoy.toMillis()) / (24 * HORA)) : 0);
  const [propios, previas] = await Promise.all([
    eventosPropios(ctx, hoy.toJSDate(), hoy.plus({ days: dias + 1 }).toJSDate()).catch((e) => {
      if (e instanceof CalendarioNoDisponible) return null;
      throw e;
    }),
    antecedentes(ctx, [...new Set([...activas, ...cerradas].map((f) => f.cliente.id))], a.reglas.conservacionMeses),
  ]);
  const fechas = Array.from({ length: dias + 1 }, (_, i) => hoy.plus({ days: i }).toISODate()!);
  // Las que ya han terminado hoy siguen en su sitio.
  const deHoy = cerradas.filter((f) => ["realizada", "no_presentado"].includes(f.reserva.estado) && f.reserva.fin > hoy.toJSDate());
  const agenda = prepararAgenda(
    fechas,
    a.reglas,
    [...deHoy, ...activas].map((ficha) => ({ inicio: ficha.reserva.inicio, fin: ficha.reserva.fin, ficha })),
    propios ?? [],
    ctx.ahora,
  );
  return { ajustes: a, activas, cerradas, previas, agenda, propios };
}

async function listarPanel(ctx: Ctx) {
  const filas = await ctx.db
    .select()
    .from(reservas)
    .innerJoin(clientes, eq(clientes.id, reservas.clienteId))
    .where(and(delEstudio(ctx, reservas), inArray(reservas.estado, ESTADOS_QUE_BLOQUEAN)))
    .orderBy(reservas.inicio);
  const pasadas = await ctx.db
    .select()
    .from(reservas)
    .innerJoin(clientes, eq(clientes.id, reservas.clienteId))
    .where(and(delEstudio(ctx, reservas), sql`${reservas.estado} not in ('solicitada', 'esperando_senal', 'confirmada')`, gt(reservas.inicio, new Date(ctx.ahora.getTime() - 30 * 24 * HORA))))
    .orderBy(desc(reservas.inicio))
    .limit(20);
  const ficha = (f: (typeof filas)[number]): Ficha => ({ reserva: f.reservas, cliente: f.clientes });
  return { activas: filas.map(ficha), cerradas: pasadas.map(ficha) };
}

async function anotar(tx: Tx, r: Reserva, accion: string, en: Date) {
  await tx.insert(historialReserva).values({ reservaId: r.id, accion, estado: r.estado, en });
}

/**
 * Lo que sale fuera va después de guardar: un fallo del calendario o del email no deshace la reserva. En una petición, va
 * después de responder (`segundoPlano`): nadie espera a Google. Si se pierde, la tarea periódica lo repite.
 */
async function despues(ctx: Ctx, id: string) {
  await ctx.segundoPlano(async () => {
    await sincronizar(ctx, id);
    await enviarPendientes(ctx);
  });
}

async function traducirSolape<T>(f: () => Promise<T>): Promise<T> {
  try {
    return await f();
  } catch (e) {
    if (esSolape(e)) throw new HuecoOcupado();
    throw e;
  }
}
