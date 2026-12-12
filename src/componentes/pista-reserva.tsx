import { DateTime } from "luxon";
import { franjaDelDia } from "@/dominio/disponibilidad";
import type { Reglas } from "@/dominio/tipos";
import type { Reserva } from "@/servicios/avisos";
import { Pista, type Clip } from "./pista";

export function clipDe(r: Reserva): Clip {
  return {
    id: r.tipoSesionId ?? r.id,
    inicio: r.inicio.getTime(),
    fin: r.fin.getTime(),
    aspecto:
      r.estado === "solicitada" || r.estado === "esperando_senal"
        ? "pendiente"
        : r.estado === "confirmada" || r.estado === "realizada"
          ? "firme"
          : "cerrado",
  };
}

/** El día de la reserva, ampliado si la sesión se sale del horario habitual. */
export function PistaReserva({
  reserva: r,
  reglas,
  alto,
}: {
  reserva: Reserva;
  reglas: Reglas;
  alto?: "normal" | "bajo";
}) {
  const dia = franjaDelDia(DateTime.fromJSDate(r.inicio, { zone: reglas.zona }).toISODate()!, reglas);
  return (
    <Pista
      desde={Math.min(dia?.inicio.getTime() ?? Infinity, r.inicio.getTime())}
      hasta={Math.max(dia?.fin.getTime() ?? -Infinity, r.fin.getTime())}
      zona={reglas.zona}
      alto={alto}
      clips={[clipDe(r)]}
    />
  );
}
