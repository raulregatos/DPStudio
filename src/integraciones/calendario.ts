import { and, eq, gt, lt } from "drizzle-orm";
import type { Db } from "@/db";
import { calendarioSimulado, entorno } from "@/db/esquema";

export interface EventoCalendario {
  inicio: Date;
  fin: Date;
  /** Presente si el evento lo creó esta herramienta. */
  reservaId: string | null;
}

export interface EventoReserva {
  reservaId: string;
  titulo: string;
  /** Su nombre, que en el título no cabe. */
  cliente: string;
  inicio: Date;
  fin: Date;
  firme: boolean;
  /** Ficha de la reserva en el panel. */
  enlace: string;
}

export interface Calendario {
  /** Todo lo que ocupa: lo suyo, sin decir qué es, y lo que haya en el calendario de sesiones. */
  eventos(desde: Date, hasta: Date): Promise<EventoCalendario[]>;
  /** Solo el calendario de sesiones, para ver si ha tocado alguna. */
  sesiones(desde: Date, hasta: Date): Promise<EventoCalendario[]>;
  /** Crea o actualiza: llamarlo dos veces no duplica el evento. */
  guardar(e: EventoReserva): Promise<void>;
  borrar(reservaId: string): Promise<void>;
}

export class CalendarioNoDisponible extends Error {
  constructor(mensaje = "No hay conexión con el calendario. Vuelve a intentarlo en un momento.") {
    super(mensaje);
  }
}
/** No se arregla solo: el productor tiene que volver a conectar. Se le avisa a la primera, no tras varias pasadas. */
export class CalendarioDesconectado extends CalendarioNoDisponible {}

/** Con esta clave en `entorno`, el calendario de prueba de ese estudio hace como si no respondiera. */
export const claveCaido = (estudio: number) => `calendario_caido:${estudio}`;

/** Hace de Google Calendar mientras no se conecta el de verdad. Se edita desde /dev, también para simular una desconexión. */
export class CalendarioSimulado implements Calendario {
  constructor(
    private db: Db,
    private estudio: number,
  ) {}

  private async comprobar() {
    const [caido] = await this.db.select().from(entorno).where(eq(entorno.clave, claveCaido(this.estudio)));
    // Simula que se ha desconectado, no un tropiezo pasajero.
    if (caido) throw new CalendarioDesconectado();
  }

  async eventos(desde: Date, hasta: Date) {
    await this.comprobar();
    const c = calendarioSimulado;
    return this.db.select().from(c).where(and(eq(c.estudioId, this.estudio), gt(c.fin, desde), lt(c.inicio, hasta))).orderBy(c.inicio);
  }

  async sesiones(desde: Date, hasta: Date) {
    return (await this.eventos(desde, hasta)).filter((e) => e.reservaId !== null);
  }

  async guardar(e: EventoReserva) {
    await this.comprobar();
    const { titulo, inicio, fin, firme, reservaId } = e;
    await this.db
      .insert(calendarioSimulado)
      .values({ id: reservaId, estudioId: this.estudio, reservaId, titulo, inicio, fin, firme })
      .onConflictDoUpdate({ target: calendarioSimulado.id, set: { titulo, inicio, fin, firme } });
  }

  async borrar(reservaId: string) {
    await this.comprobar();
    await this.db.delete(calendarioSimulado).where(and(eq(calendarioSimulado.estudioId, this.estudio), eq(calendarioSimulado.id, reservaId)));
  }
}
