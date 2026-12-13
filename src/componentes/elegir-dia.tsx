"use client";

import { duracionMin, fechaLarga } from "@/dominio/formato";
import type { DiaCal } from "@/dominio/semana";

interface Props {
  dias: DiaCal[];
  minutos: number;
  fecha: string;
  elegir: (fecha: string) => void;
  avisar: (texto: string) => void;
}

const largo = (f: string) => fechaLarga(new Date(`${f}T12:00:00Z`), "UTC");

/**
 * El día, con el calendario propio de cada móvil o navegador. El campo es transparente y ocupa toda la casilla:
 * lo que se ve es el texto de debajo. Ese calendario no sabe qué días están cerrados, así que se avisa al elegirlos.
 */
export function ElegirDia({ dias, minutos, fecha, elegir, avisar }: Props) {
  const [primero, ultimo] = [dias[0].fecha, dias[dias.length - 1].fecha];
  const [dia, mes] = largo(fecha).split(" de ");

  const cambiar = (f: string) => {
    if (!f) return; // «Borrar» en el calendario: se queda el día que había.
    const d = dias.find((x) => x.fecha === f);
    if (d?.inicios.length) elegir(f);
    else if (d) avisar(`Ese día no queda ningún hueco de ${duracionMin(minutos)}. Elige otro.`);
    else if (f < primero) avisar("Es demasiado pronto: ese día ya no se puede pedir.");
    else if (f > ultimo) avisar(`Solo se puede pedir hasta el ${largo(ultimo)}.`);
    else avisar("Ese día el estudio está cerrado. Elige otro.");
  };

  /** Con el teclado: flechas para pasar de día y Entrar para abrir el calendario. */
  const tecla = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Tab" || e.key === "Escape" || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    if (e.key === "Enter" || e.key === " ") {
      try {
        e.currentTarget.showPicker();
      } catch {
        // Un navegador sin calendario: quedan las flechas.
      }
      return;
    }
    const sentido = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (!sentido) return;
    const libres = dias.filter((d) => d.inicios.length > 0 || d.fecha === fecha);
    const otro = libres[libres.findIndex((d) => d.fecha === fecha) + sentido];
    if (otro) elegir(otro.fecha);
  };

  return (
    <label className="resumen-dia">
      <span>Día</span>
      <strong aria-hidden="true">
        <span>
          {dia}
          <span className="max-sm:hidden"> de {mes}</span>
          <span className="sm:hidden"> {mes.slice(0, 3)}</span>
        </span>
        <svg viewBox="0 0 20 20">
          <path d="M3 4.5h14v12H3zM3 8.5h14M7 2.5v4M13 2.5v4" />
        </svg>
      </strong>
      <input
        type="date"
        aria-label="Día"
        min={primero}
        max={ultimo}
        value={fecha}
        onChange={(e) => cambiar(e.target.value)}
        onKeyDown={tecla}
        // En un campo de fecha, :focus-visible salta también al tocarlo. El recuadro es solo para el teclado.
        onKeyUp={(e) => (e.currentTarget.dataset.teclado = "")}
        onPointerDown={(e) => delete e.currentTarget.dataset.teclado}
        onBlur={(e) => delete e.currentTarget.dataset.teclado}
      />
    </label>
  );
}
