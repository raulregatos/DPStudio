import { and, eq, gt, lt } from "drizzle-orm";
import type { Db } from "@/db";
import { calendarioSimulado, entorno } from "@/db/esquema";

export interface EventoCalendario {
  id: string;
  titulo: string;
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
  eventos(desde: Date, hasta: Date): Promise<EventoCalendario[]>;
  /** Crea o actualiza: llamarlo dos veces no duplica el evento. */
  guardar(e: EventoReserva): Promise<void>;
  borrar(reservaId: string): Promise<void>;
}

export class CalendarioNoDisponible extends Error {
  constructor(mensaje = "No hay conexión con el calendario. Vuelve a intentarlo en un momento.") {
    super(mensaje);
  }
}

/** Hace de Google Calendar mientras no se conecta el de verdad. Se edita desde /dev, también para simular una desconexión. */
export class CalendarioSimulado implements Calendario {
  constructor(private db: Db) {}

  private async comprobar() {
    const [caido] = await this.db.select().from(entorno).where(eq(entorno.clave, "calendario_caido"));
    if (caido) throw new CalendarioNoDisponible();
  }

  async eventos(desde: Date, hasta: Date) {
    await this.comprobar();
    const c = calendarioSimulado;
    return this.db.select().from(c).where(and(gt(c.fin, desde), lt(c.inicio, hasta))).orderBy(c.inicio);
  }

  async guardar(e: EventoReserva) {
    await this.comprobar();
    const { titulo, inicio, fin, firme, reservaId } = e;
    await this.db
      .insert(calendarioSimulado)
      .values({ id: reservaId, reservaId, titulo, inicio, fin, firme })
      .onConflictDoUpdate({ target: calendarioSimulado.id, set: { titulo, inicio, fin, firme } });
  }

  async borrar(reservaId: string) {
    await this.comprobar();
    await this.db.delete(calendarioSimulado).where(eq(calendarioSimulado.id, reservaId));
  }
}
