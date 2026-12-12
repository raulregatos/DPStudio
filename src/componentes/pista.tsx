export interface Clip {
  id: string;
  inicio: number;
  fin: number;
  titulo?: string;
  aspecto: "pendiente" | "firme" | "cerrado";
}

interface Props {
  /** Apertura y cierre del día, en milisegundos. */
  desde: number;
  hasta: number;
  zona: string;
  clips: Clip[];
  /** Tramos en los que cabe una sesión. En el resto del día, la onda queda plana. */
  libres?: [number, number][];
  alto?: "normal" | "bajo";
}

const HORA = 3_600_000;
const BARRAS = 120;

/** Forma de onda estable: el mismo día se reconoce en todas las pantallas. */
function onda(semilla: number): number[] {
  let x = (Math.floor(semilla / HORA) % 2147483646) + 1;
  return Array.from({ length: BARRAS }, (_, i) => {
    x = (x * 48271) % 2147483647;
    const envolvente = 0.5 + 0.45 * Math.abs(Math.sin(i / 9 + (semilla % 7)));
    return Number(((0.3 + 0.7 * (x / 2147483647)) * envolvente).toFixed(3));
  });
}

/** La jornada dibujada como la onda de un reproductor. Es un apoyo visual: el dato va siempre en texto. */
export function Pista({ desde, hasta, zona, clips, libres, alto = "normal" }: Props) {
  const total = hasta - desde;
  const pct = (t: number) => `${(Math.min(Math.max((t - desde) / total, 0), 1) * 100).toFixed(3)}%`;
  const formato = new Intl.DateTimeFormat("es-ES", { hour: "numeric", timeZone: zona });
  const horas: number[] = [];
  for (let t = Math.ceil(desde / HORA) * HORA; t <= hasta; t += HORA) horas.push(t);
  return (
    <div aria-hidden="true" className="select-none">
      <div className={`relative overflow-hidden rounded-xl bg-pieza ${alto === "bajo" ? "h-16" : "h-32 sm:h-40"}`}>
        {clips.map((c) => (
          <div
            key={c.id}
            className={`tramo tramo-${c.aspecto}`}
            style={{ left: pct(c.inicio), width: `${((c.fin - c.inicio) / total) * 100}%` }}
          />
        ))}
        <svg viewBox={`0 0 ${BARRAS} 100`} preserveAspectRatio="none" className="absolute inset-0 size-full">
          {onda(desde).map((nivel, i) => {
            const t = desde + ((i + 0.5) / BARRAS) * total;
            const clip = clips.find((c) => t >= c.inicio && t < c.fin);
            const suena = clip || libres?.some(([a, b]) => t >= a && t < b);
            return (
              <rect
                key={i}
                x={i + 0.22}
                y="0"
                width="0.56"
                height="100"
                className={`barra ${clip ? `barra-${clip.aspecto}` : suena ? "" : "barra-muda"}`}
                style={{ "--nivel": suena ? nivel : 0.02 } as React.CSSProperties}
              />
            );
          })}
        </svg>
      </div>
      <div className="relative mt-1.5 h-5 text-sm text-tenue tabular-nums">
        {horas.map((t, i) => (
          <span
            key={t}
            className={`absolute ${i === 0 ? "" : i === horas.length - 1 ? "-translate-x-full" : "-translate-x-1/2"} ${
              horas.length > 7 && i % 2 ? "max-sm:hidden" : ""
            }`}
            style={{ left: pct(t) }}
          >
            {formato.format(t)}
          </span>
        ))}
      </div>
    </div>
  );
}
