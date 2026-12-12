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
  /** Tramos en los que cabe una sesión. El resto del día se sombrea. */
  libres?: [number, number][];
  alto?: "normal" | "bajo";
}

const HORA = 3_600_000;
const CELDA = HORA / 2;

/** Forma de onda estable para cada sesión: el mismo clip se reconoce en todas las pantallas. */
function onda(semilla: string, barras: number): number[] {
  let x = 7;
  for (const c of semilla) x = (x * 31 + c.charCodeAt(0)) % 2147483647;
  return Array.from({ length: barras }, (_, i) => {
    x = (x * 48271) % 2147483647;
    const envolvente = 0.45 + 0.4 * Math.abs(Math.sin(i / 5 + (x % 3) / 9));
    return Math.round((0.25 + 0.75 * (x / 2147483647)) * envolvente * 100);
  });
}

/** La jornada dibujada como la pista de un secuenciador. Es un apoyo visual: el dato va siempre en texto. */
export function Pista({ desde, hasta, zona, clips, libres, alto = "normal" }: Props) {
  const total = hasta - desde;
  const pct = (t: number) => `${(Math.min(Math.max((t - desde) / total, 0), 1) * 100).toFixed(3)}%`;
  const formato = new Intl.DateTimeFormat("es-ES", { hour: "numeric", timeZone: zona });
  const horas: number[] = [];
  for (let t = Math.ceil(desde / HORA) * HORA; t <= hasta; t += HORA) horas.push(t);
  const ocupadas: number[] = [];
  if (libres)
    for (let t = desde; t < hasta; t += CELDA)
      if (!libres.some(([a, b]) => t >= a && t < b)) ocupadas.push(t);
  return (
    <div aria-hidden="true" className="select-none">
      <div className="relative h-5 text-xs text-tenue tabular-nums">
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
      <div
        className={`relative overflow-hidden rounded-sm border border-linea bg-pista ${alto === "bajo" ? "h-12" : "h-20"}`}
      >
        {ocupadas.map((t) => (
          <span
            key={t}
            className="absolute inset-y-0 bg-[#c5cecb]"
            style={{ left: pct(t), width: `${(CELDA / total) * 100 + 0.1}%` }}
          />
        ))}
        {horas.map((t) => (
          <span key={t} className="absolute inset-y-0 w-px bg-linea" style={{ left: pct(t) }} />
        ))}
        {clips.map((c) => (
          <div
            key={c.id}
            className={`clip ${c.aspecto === "firme" ? "" : `clip-${c.aspecto}`}`}
            style={{ left: pct(c.inicio), width: `${((c.fin - c.inicio) / total) * 100}%` }}
          >
            <svg viewBox="0 0 96 100" preserveAspectRatio="none" className="absolute inset-0 size-full opacity-60">
              {onda(c.id, 48).map((h, i) => (
                <rect key={i} x={i * 2 + 0.4} y={50 - h / 2} width="1.1" height={h} fill="#17282d" />
              ))}
            </svg>
          </div>
        ))}
      </div>
    </div>
  );
}
