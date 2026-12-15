"use client";

import { useRef, useState } from "react";

interface Beat {
  id: string;
  nombre: string;
}
interface Props {
  beats: Beat[];
  estudio: string;
  /** Direcciones del audio, con «{id}» en lugar del beat: directo de Google, o a través de la web. */
  directo: string;
  puente: string;
}

/** La pantalla de bloqueo del móvil enseña qué suena y deja pasar al siguiente. */
function anunciar(titulo: string, artista: string, siguiente: (() => void) | null) {
  if (!("mediaSession" in navigator)) return;
  navigator.mediaSession.metadata = new MediaMetadata({ title: titulo, artist: artista });
  navigator.mediaSession.setActionHandler("nexttrack", siguiente);
}

const minutos = (s: number) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "–:––");

/**
 * Un solo reproductor para toda la lista. Primero se escucha directamente de Google, que no gasta nada. Si el navegador no
 * puede, pasa por la web, y ya sigue así con los demás.
 */
export function Reproductor({ beats, estudio, directo, puente }: Props) {
  const audio = useRef<HTMLAudioElement>(null);
  const [actual, setActual] = useState<number | null>(null);
  const [sonando, setSonando] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [tiempo, setTiempo] = useState({ va: 0, dura: NaN });
  const [aviso, setAviso] = useState("");
  const porPuente = useRef(false);

  const direccion = (i: number) => (porPuente.current ? puente : directo).replace("{id}", encodeURIComponent(beats[i].id));

  const poner = (i: number) => {
    const a = audio.current!;
    setActual(i);
    setAviso("");
    setTiempo({ va: 0, dura: NaN });
    a.src = direccion(i);
    sonar();
    anunciar(beats[i].nombre, estudio, i + 1 < beats.length ? () => poner(i + 1) : null);
  };
  const sonar = () => {
    setCargando(true);
    audio.current!.play().catch((e: unknown) => {
      // Lo para el navegador hasta que se vuelva a tocar: no es un fallo.
      if (e instanceof DOMException && e.name === "NotAllowedError") setCargando(false);
    });
  };
  const tocar = (i: number) => {
    const a = audio.current!;
    if (i !== actual) return poner(i);
    if (a.paused) sonar();
    else a.pause();
  };
  const siguiente = () => actual !== null && actual + 1 < beats.length && poner(actual + 1);

  const fallo = () => {
    const a = audio.current!;
    if (actual === null || !a.getAttribute("src")) return;
    if (!porPuente.current) {
      porPuente.current = true;
      a.src = direccion(actual);
      return sonar();
    }
    setCargando(false);
    setSonando(false);
    setAviso("Este beat no se puede escuchar ahora. Prueba con otro o vuelve en un rato.");
  };

  return (
    <>
      <ol className="beats-lista">
        {beats.map((b, i) => {
          const este = i === actual;
          return (
            <li key={b.id}>
              <button
                type="button"
                className="beats-fila"
                data-actual={este ? "" : undefined}
                aria-label={`${este && sonando ? "Pausar" : "Escuchar"} ${b.nombre}`}
                onClick={() => tocar(i)}
              >
                <span className="beats-icono" aria-hidden="true">
                  {este && sonando ? <Pausa /> : <Play />}
                </span>
                <span className="min-w-0 break-words">{b.nombre}</span>
              </button>
            </li>
          );
        })}
      </ol>
      <audio
        ref={audio}
        preload="none"
        onPlaying={() => {
          setSonando(true);
          setCargando(false);
        }}
        onPause={() => setSonando(false)}
        onWaiting={() => setCargando(true)}
        onTimeUpdate={(e) => setTiempo({ va: e.currentTarget.currentTime, dura: e.currentTarget.duration })}
        onDurationChange={(e) => {
          const dura = e.currentTarget.duration;
          setTiempo((t) => ({ ...t, dura }));
        }}
        onEnded={siguiente}
        onError={fallo}
      />
      {actual !== null && (
        <section className="reproductor" aria-label="Reproductor">
          <div className="flex items-center gap-2">
            <button type="button" className="boton-icono" aria-label={sonando ? "Pausar" : "Escuchar"} onClick={() => tocar(actual)}>
              {sonando ? <Pausa /> : <Play />}
            </button>
            <p className="min-w-0 flex-1 truncate font-semibold" aria-live="polite">
              {cargando ? "Cargando… " : ""}
              {beats[actual].nombre}
            </p>
            <button type="button" className="boton-icono" aria-label="Siguiente" disabled={actual + 1 >= beats.length} onClick={siguiente}>
              <Siguiente />
            </button>
          </div>
          <div className="flex items-center gap-3 text-sm tabular-nums">
            <span>{minutos(tiempo.va)}</span>
            <input
              type="range"
              aria-label="Avanzar"
              className="min-w-0 flex-1 accent-current"
              min={0}
              max={Number.isFinite(tiempo.dura) ? tiempo.dura : 0}
              step="any"
              value={Math.min(tiempo.va, Number.isFinite(tiempo.dura) ? tiempo.dura : 0)}
              disabled={!Number.isFinite(tiempo.dura)}
              onChange={(e) => (audio.current!.currentTime = Number(e.target.value))}
            />
            <span>{minutos(tiempo.dura)}</span>
          </div>
          {aviso && <p className="aviso">{aviso}</p>}
        </section>
      )}
    </>
  );
}

const Play = () => (
  <svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true">
    <path d="M4 2.5v11l9-5.5z" />
  </svg>
);
const Pausa = () => (
  <svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true">
    <path d="M3.5 2.5h3v11h-3zM9.5 2.5h3v11h-3z" />
  </svg>
);
const Siguiente = () => (
  <svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true">
    <path d="M2.5 2.5v11l8-5.5zM11 2.5h2.5v11H11z" />
  </svg>
);
