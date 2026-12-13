export interface Clip {
  inicio: number;
  fin: number;
  aspecto: "pendiente" | "firme" | "cerrado";
}

const HORA = 3_600_000;

/** Una reserva en su jornada, en milisegundos. Es un apoyo visual: el dato va siempre en texto. */
export function Pista({ desde, hasta, zona, clips }: { desde: number; hasta: number; zona: string; clips: Clip[] }) {
  const formato = new Intl.DateTimeFormat("es-ES", { hour: "numeric", timeZone: zona });
  const pos = (t: number) => ((t - desde) / (hasta - desde)) * 100;
  const horas = [];
  for (let t = Math.ceil(desde / HORA) * HORA; t <= hasta; t += HORA) horas.push(t);
  return (
    <div aria-hidden="true">
      <div className="carril" style={{ "--horas": (hasta - desde) / HORA } as React.CSSProperties}>
        {clips.map((c) => (
          <span key={c.inicio} className={`clip clip-${c.aspecto}`} style={{ left: `${pos(c.inicio)}%`, width: `${pos(c.fin) - pos(c.inicio)}%` }} />
        ))}
      </div>
      <div className="relative mt-1 h-5 text-sm text-tenue">
        {horas.filter((_, i) => i % (horas.length > 7 ? 2 : 1) === 0).map((t) => (
          <span key={t} className={`absolute ${pos(t) < 3 ? "" : pos(t) > 97 ? "-translate-x-full" : "-translate-x-1/2"}`} style={{ left: `${pos(t)}%` }}>
            {formato.format(t)}
          </span>
        ))}
      </div>
    </div>
  );
}
