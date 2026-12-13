"use client";

import { useState } from "react";
import { fechaLarga } from "@/dominio/formato";
import { DIAS_POR_PAGINA, escalaComun, huecosDelDia, minutoLocal, paginaDe, type Dia } from "@/dominio/semana";
import type { Horario } from "@/dominio/tipos";
import { Carril, Escala } from "./pista";

interface Props {
  dias: Dia[];
  horario: Horario;
  zona: string;
  minutos: number;
  fecha: string | null;
  inicio: string | null;
  elegir: (fecha: string) => void;
}

const parte = (f: Date, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("es-ES", { ...o, timeZone: "UTC" }).format(f);
const mediodia = (fecha: string) => new Date(`${fecha}T12:00:00Z`);

/** En el móvil no cabe la palabra. */
const Flecha = ({ trazo }: { trazo: string }) => (
  <svg aria-hidden="true" viewBox="0 0 20 20" className="size-5 fill-none stroke-current stroke-2 sm:hidden">
    <path d={trazo} />
  </svg>
);

/** Seis días a la vez, uno por pista, para comparar los huecos de un vistazo. */
export function Semana({ dias, horario, zona, minutos, fecha, inicio, elegir }: Props) {
  const [pagina, setPagina] = useState(() => paginaDe(dias, fecha));
  // Si cambian los huecos o el día elegido, vuelve a la página donde está.
  const [visto, setVisto] = useState({ dias, fecha });
  if (visto.dias !== dias || visto.fecha !== fecha) {
    setVisto({ dias, fecha });
    setPagina(paginaDe(dias, fecha));
  }

  const ultima = Math.ceil(dias.length / DIAS_POR_PAGINA) - 1;
  const visibles = dias.slice(pagina * DIAS_POR_PAGINA, (pagina + 1) * DIAS_POR_PAGINA);
  const meses = [...new Set(visibles.map((d) => parte(mediodia(d.fecha), { month: "long" })))].join(" y ");
  const escala = escalaComun(horario);
  const marcas = [];
  for (let t = Math.ceil(escala.desde / 60) * 60; t <= escala.hasta; t += 60) marcas.push({ t, texto: String(t / 60) });

  return (
    <div className="grid grid-cols-1 gap-2 [--nombre:4.75rem] sm:[--nombre:6.5rem]">
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <p>
          <span id="dia" className="font-semibold">
            Qué día
          </span>{" "}
          <span className="text-tenue" aria-live="polite">
            de {meses}
          </span>
        </p>
        <div className="flex gap-2">
          <button type="button" className="opcion min-w-12 px-3" aria-label="Días anteriores" disabled={pagina === 0} onClick={() => setPagina(pagina - 1)}>
            <Flecha trazo="M12 4 6 10l6 6" />
            <span className="max-sm:hidden">Anteriores</span>
          </button>
          <button type="button" className="opcion min-w-12 px-3" aria-label="Días siguientes" disabled={pagina >= ultima} onClick={() => setPagina(pagina + 1)}>
            <Flecha trazo="m8 4 6 6-6 6" />
            <span className="max-sm:hidden">Siguientes</span>
          </button>
        </div>
      </div>
      <div role="group" aria-labelledby="dia" className="grid grid-cols-1 gap-1">
        {visibles.map((d) => {
          const f = mediodia(d.fecha);
          const lleno = d.inicios.length === 0;
          const i = inicio && d.inicios.includes(inicio) ? minutoLocal(inicio, zona) : null;
          return (
            <button
              key={d.fecha}
              type="button"
              className="dia"
              aria-pressed={fecha === d.fecha}
              aria-label={`${fechaLarga(f, "UTC")}${lleno ? ", sin hueco" : ""}`}
              disabled={lleno}
              onClick={() => elegir(d.fecha)}
            >
              <span className="dia-nombre">
                {parte(f, { weekday: "short" })} <strong className="font-semibold">{parte(f, { day: "numeric" })}</strong>
              </span>
              <Carril
                {...escala}
                huecos={huecosDelDia(d.inicios.map((x) => minutoLocal(x, zona)), minutos)}
                clips={i === null ? [] : [{ inicio: i, fin: i + minutos, aspecto: "pendiente" }]}
              >
                {lleno && <span className="absolute inset-0 flex items-center px-3 text-tenue">Sin hueco</span>}
              </Carril>
            </button>
          );
        })}
      </div>
      <div className="pl-[calc(var(--nombre)+4px)]">
        <Escala {...escala} marcas={marcas} />
      </div>
    </div>
  );
}
