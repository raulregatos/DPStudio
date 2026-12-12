import { fechaLarga, hora } from "@/dominio/formato";

/** Día y hora de la sesión. La hora es lo que se busca al abrir la página, así que manda. */
export function Cuando({ inicio, fin, zona, tachado = false }: { inicio: Date; fin: Date; zona: string; tachado?: boolean }) {
  return (
    <p className={tachado ? "text-tenue line-through" : undefined}>
      <span className="block text-lg first-letter:uppercase">{fechaLarga(inicio, zona)}
        <span className="sr-only">, </span>
      </span>
      <span className="contador block">
        de {hora(inicio, zona)} a {hora(fin, zona)}
      </span>
    </p>
  );
}
