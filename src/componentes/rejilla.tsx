"use client";

import { useReducedMotion } from "motion/react";
import { memo, useEffect, useState, type ComponentProps, type RefObject } from "react";
import type { DiaCal } from "@/dominio/semana";

/** Lo común al calendario del cliente y al del productor: una tira de días con las horas a la izquierda. */

const mes = new Intl.DateTimeFormat("es-ES", { month: "short", timeZone: "UTC" });
const semana = new Intl.DateTimeFormat("es-ES", { weekday: "short", timeZone: "UTC" });
const mediodia = (fecha: string) => new Date(`${fecha}T12:00:00Z`);

export interface Escala {
  desde: number;
  hasta: number;
}

/** Mide la tira, sabe qué días se ven y pasa de unos a otros. */
export function useTira(dias: DiaCal[], escala: Escala, tira: RefObject<HTMLDivElement | null>, zona: RefObject<HTMLDivElement | null>) {
  const [medida, setMedida] = useState<{ ancho: number; hora: number; visibles: number } | null>(null);
  const [primera, setPrimera] = useState(0);
  const quieto = useReducedMotion();

  useEffect(() => {
    const medir = () => {
      const [z, t] = [zona.current, tira.current];
      if (!z || !t) return; // Puede avisar justo al salir de la página.
      const ancho = z.getBoundingClientRect().width / dias.length;
      setMedida({ ancho, hora: (z.clientHeight / (escala.hasta - escala.desde)) * 60, visibles: Math.round((t.clientWidth - z.offsetLeft) / ancho) });
    };
    const o = new ResizeObserver(medir);
    o.observe(zona.current!);
    o.observe(tira.current!);
    return () => o.disconnect();
  }, [dias.length, escala.desde, escala.hasta, tira, zona]);

  const ultima = dias.length - (medida?.visibles ?? dias.length);
  const irA = (c: number) => tira.current!.scrollTo({ left: c * medida!.ancho, behavior: quieto ? "instant" : "smooth" });
  /** Solo se mueve si el día no se ve. */
  const enseñarDia = (c: number) => {
    if (!medida || c < 0) return;
    const desde = Math.round(tira.current!.scrollLeft / medida.ancho);
    if (c < desde || c >= desde + medida.visibles) irA(Math.min(c, dias.length - medida.visibles));
  };
  const alDesplazar = () =>
    medida && setPrimera(Math.min(Math.max(Math.round(tira.current!.scrollLeft / medida.ancho), 0), Math.max(ultima, 0)));

  const p = Math.min(primera, dias.length - 1);
  const fechas = (
    <Fechas
      desde={dias[p].fecha}
      hasta={dias[Math.min(p + (medida?.visibles ?? 1), dias.length) - 1].fecha}
      antes={p > 0}
      despues={p < ultima}
      mover={(pasos) => irA(Math.min(Math.max(p + pasos * medida!.visibles, 0), ultima))}
    />
  );
  return { medida, quieto, enseñarDia, alDesplazar, fechas };
}

function Fechas({ desde, hasta, antes, despues, mover }: { desde: string; hasta: string; antes: boolean; despues: boolean; mover: (pasos: number) => void }) {
  const [a, b] = [mediodia(desde), mediodia(hasta)];
  return (
    <div className="cal-fechas">
      <button type="button" className="boton-icono" aria-label="Días anteriores" disabled={!antes} onClick={() => mover(-1)}>
        <Flecha trazo="M13 4 7 10l6 6" />
      </button>
      <p className="min-w-28 text-center font-semibold uppercase">
        {a.getUTCDate()}
        {a.getUTCMonth() !== b.getUTCMonth() && ` ${mes.format(a)}`} – {b.getUTCDate()} {mes.format(b)}
      </p>
      <button type="button" className="boton-icono" aria-label="Días siguientes" disabled={!despues} onClick={() => mover(1)}>
        <Flecha trazo="m7 4 6 6-6 6" />
      </button>
    </div>
  );
}

export const Flecha = ({ trazo }: { trazo: string }) => (
  <svg aria-hidden="true" viewBox="0 0 20 20" className="size-5 fill-none stroke-current stroke-[1.5]">
    <path d={trazo} />
  </svg>
);

/** La tira con sus horas. Dentro van las cabeceras y la zona de cada calendario. */
export function Tira({ dias, escala, children, ...resto }: { dias: DiaCal[]; escala: Escala } & ComponentProps<"div">) {
  return (
    <div
      className="cal-tira"
      role="group"
      tabIndex={-1}
      style={{ "--n": dias.length, "--horas-dia": (escala.hasta - escala.desde) / 60 } as React.CSSProperties}
      {...resto}
    >
      <Horas {...escala} />
      {children}
    </div>
  );
}

const Horas = memo(function Horas({ desde, hasta }: Escala) {
  return (
    <div className="cal-horas" aria-hidden="true">
      {Array.from({ length: (hasta - desde) / 60 }, (_, i) => (
        <span key={i}>{desde / 60 + i}</span>
      ))}
    </div>
  );
});

export const Cabeceras = memo(function Cabeceras({ dias }: { dias: DiaCal[] }) {
  return (
    <div className="cal-cabeceras" aria-hidden="true">
      {dias.map((d) => (
        <div key={d.fecha} data-fecha={d.fecha}>
          {semana.format(mediodia(d.fecha))} <strong>{Number(d.fecha.slice(8))}</strong>
        </div>
      ))}
    </div>
  );
});

export const Columnas = memo(function Columnas({ dias, desde, hasta }: { dias: DiaCal[] } & Escala) {
  const lugar = (a: number, b: number) => ({
    top: `${((a - desde) / (hasta - desde)) * 100}%`,
    height: `${((b - a) / (hasta - desde)) * 100}%`,
  });
  return (
    <div className="cal-columnas" aria-hidden="true">
      {dias.map((d) => (
        <div key={d.fecha}>
          {d.abre > desde && <i className="cerrado" style={lugar(desde, d.abre)} />}
          {d.cierra < hasta && <i className="cerrado" style={lugar(d.cierra, hasta)} />}
          {d.pronto > d.abre && <i className="cerrado" style={lugar(d.abre, d.pronto)} />}
          {d.ocupados.map(([a, b]) => (
            <i key={a} className="ocupado" style={lugar(a, b)}>
              <span>Ocupado</span>
            </i>
          ))}
        </div>
      ))}
    </div>
  );
});
