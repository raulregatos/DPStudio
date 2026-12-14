import { reloj, type DiaCal } from "@/dominio/semana";
import { Cabeceras, Columnas, Tira } from "./rejilla";

const escala = { desde: 11 * 60, hasta: 21 * 60 };
const BLOQUES = [
  { dia: 0, desde: 16 * 60, hasta: 18 * 60, quien: "@lucia.mp3", que: "Grabación", aspecto: "firme" },
  { dia: 1, desde: 12 * 60, hasta: 15 * 60, quien: "@nilo.wav", que: "Producción", aspecto: "pendiente" },
  { dia: 3, desde: 17 * 60, hasta: 20 * 60, quien: "@sara.beats", que: "Grabación", aspecto: "firme" },
];
const OCUPADOS: Record<number, [number, number][]> = { 1: [[17 * 60, 19 * 60]], 2: [[11 * 60, 14 * 60]] };

/** Una semana inventada, dibujada con las piezas del panel de verdad. Es un adorno: lo cuenta el texto de al lado. */
export function Muestra({ fechas }: { fechas: string[] }) {
  const dias = fechas.map((fecha, i): DiaCal => ({ fecha, abre: escala.desde, cierra: escala.hasta, pronto: escala.desde, inicios: [], ocupados: OCUPADOS[i] ?? [] }));
  const alto = escala.hasta - escala.desde;
  return (
    <div className="cal muestra" aria-hidden="true" inert>
      <Tira dias={dias} escala={escala} role={undefined} tabIndex={undefined}>
        <div className="cal-cuerpo">
          <Cabeceras dias={dias} />
          <div className="cal-zona">
            <Columnas dias={dias} {...escala} />
            {BLOQUES.filter((b) => b.dia < dias.length).map((b) => (
              <div
                key={b.quien}
                className="agenda-bloque"
                data-aspecto={b.aspecto}
                style={{
                  left: `calc(var(--ancho) * ${b.dia} + 1px)`,
                  width: "calc(var(--ancho) - 1px)",
                  top: `${((b.desde - escala.desde) / alto) * 100}%`,
                  height: `${((b.hasta - b.desde) / alto) * 100}%`,
                }}
              >
                <strong>{b.quien}</strong>
                <span>
                  {reloj(b.desde)} – {reloj(b.hasta)}
                </span>
                <span>{b.que}</span>
              </div>
            ))}
          </div>
        </div>
      </Tira>
    </div>
  );
}
