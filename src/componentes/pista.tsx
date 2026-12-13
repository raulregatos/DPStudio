export interface Clip {
  inicio: number;
  fin: number;
  aspecto: "pendiente" | "firme" | "cerrado";
}
interface Tramo {
  /** Apertura y cierre, en la misma unidad que los clips y los huecos. */
  desde: number;
  hasta: number;
}

const HORA = 3_600_000;

/** Forma de onda estable: el mismo hueco se dibuja igual en todas las pantallas. */
function onda(semilla: number, barras: number): number[] {
  let x = (Math.floor(semilla) % 2147483646) + 1;
  return Array.from({ length: barras }, (_, i) => {
    x = (x * 48271) % 2147483647;
    return Number(((0.3 + 0.7 * (x / 2147483647)) * (0.5 + 0.45 * Math.abs(Math.sin(i / 9 + semilla)))).toFixed(3));
  });
}

const posicion = ({ desde, hasta }: Tramo, t: number) => Math.min(Math.max((t - desde) / (hasta - desde), 0), 1) * 100;

/** Un día dibujado como una pista. Es un apoyo visual: el dato va siempre en texto. */
export function Carril({ clips, huecos = [], clase = "", children, ...dia }: Tramo & {
  clips: Clip[];
  huecos?: [number, number][];
  clase?: string;
  children?: React.ReactNode;
}) {
  const lugar = (a: number, b: number) => ({
    left: `${posicion(dia, a).toFixed(3)}%`,
    width: `${(posicion(dia, b) - posicion(dia, a)).toFixed(3)}%`,
  });
  return (
    <span aria-hidden="true" className={`carril block select-none ${clase}`}>
      {huecos.map(([a, b]) => (
        <span key={a} className="hueco" style={lugar(a, b)} />
      ))}
      {children}
      {clips.map((c, k) => {
        const barras = Math.max(12, Math.round(((c.fin - c.inicio) / (dia.hasta - dia.desde)) * 130));
        return (
          <span key={k} className={`clip clip-${c.aspecto}`} style={lugar(c.inicio, c.fin)}>
            <svg viewBox={`0 0 ${barras} 100`} preserveAspectRatio="none" className="size-full">
              {onda((c.inicio / HORA) % 997, barras).map((n, i) => (
                <rect key={i} x={i + 0.22} y={50 - n * 42} width="0.56" height={n * 84} />
              ))}
            </svg>
          </span>
        );
      })}
    </span>
  );
}

/** Horas en punto bajo la pista, una de cada dos si son muchas. */
export function Escala({ marcas, ...dia }: Tramo & { marcas: { t: number; texto: string }[] }) {
  const salto = marcas.length > 7 ? 2 : 1;
  return (
    <span aria-hidden="true" className="relative block h-6 text-base text-tenue">
      {marcas.filter((_, i) => i % salto === 0).map(({ t, texto }) => {
        const p = posicion(dia, t);
        return (
          <span key={t} className={`absolute ${p < 3 ? "" : p > 97 ? "-translate-x-full" : "-translate-x-1/2"}`} style={{ left: `${p.toFixed(3)}%` }}>
            {texto}
          </span>
        );
      })}
    </span>
  );
}

/** La jornada de una sola reserva, con los límites en milisegundos. */
export function Pista({ zona, clips, huecos, ...dia }: Tramo & { zona: string; clips: Clip[]; huecos?: [number, number][] }) {
  const formato = new Intl.DateTimeFormat("es-ES", { hour: "numeric", timeZone: zona });
  const marcas = [];
  for (let t = Math.ceil(dia.desde / HORA) * HORA; t <= dia.hasta; t += HORA) marcas.push({ t, texto: formato.format(t) });
  return (
    <div className="grid grid-cols-1 gap-1">
      <Carril {...dia} clips={clips} huecos={huecos} clase="h-14" />
      <Escala {...dia} marcas={marcas} />
    </div>
  );
}
