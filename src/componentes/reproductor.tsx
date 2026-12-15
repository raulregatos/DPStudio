"use client";

import { useRef, useState } from "react";
import type { BeatVisible } from "@/servicios/beats";

interface Props {
  beats: BeatVisible[];
  estudio: string;
  /** Direcciones del audio, con «{id}» en lugar del beat: directo de Google, o a través de la web. */
  directo: string;
  puente: string;
}
type Orden = "nuevos" | "tempo";

const minutos = (s: number) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "–:––");

/** La pantalla de bloqueo del móvil enseña qué suena y deja pasar al siguiente. */
function anunciar(titulo: string, artista: string, siguiente: (() => void) | null) {
  if (!("mediaSession" in navigator)) return;
  navigator.mediaSession.metadata = new MediaMetadata({ title: titulo, artist: artista });
  navigator.mediaSession.setActionHandler("nexttrack", siguiente);
}

/**
 * La lista de beats con un solo reproductor. El tempo va en grande, y la línea bajo el que suena enseña cuánto va; para
 * avanzar está la barra del reproductor.
 * Primero se escucha directamente de Google, que no gasta nada. Si el navegador no puede, pasa por la web, y ya sigue así.
 */
export function Reproductor({ beats, estudio, directo, puente }: Props) {
  const audio = useRef<HTMLAudioElement>(null);
  const [orden, setOrden] = useState<Orden>("nuevos");
  const [actual, setActual] = useState<string | null>(null);
  const [sonando, setSonando] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [tiempo, setTiempo] = useState({ va: 0, dura: NaN });
  const [aviso, setAviso] = useState("");
  const porPuente = useRef(false);

  const lista = orden === "tempo" ? [...beats].sort((a, b) => (a.bpm ?? 999) - (b.bpm ?? 999) || b.orden - a.orden) : beats;
  const posicion = lista.findIndex((b) => b.id === actual);
  const beat = posicion >= 0 ? lista[posicion] : null;
  const direccion = (id: string) => (porPuente.current ? puente : directo).replace("{id}", encodeURIComponent(id));

  const sonar = () => {
    setCargando(true);
    audio.current!.play().catch((e: unknown) => {
      // Lo para el navegador hasta que se vuelva a tocar: no es un fallo.
      if (e instanceof DOMException && e.name === "NotAllowedError") setCargando(false);
    });
  };
  const poner = (i: number) => {
    const b = lista[i];
    setActual(b.id);
    setAviso("");
    setTiempo({ va: 0, dura: NaN });
    audio.current!.src = direccion(b.id);
    sonar();
    anunciar(b.titulo, estudio, i + 1 < lista.length ? () => poner(i + 1) : null);
  };
  const tocar = (i: number) => {
    const a = audio.current!;
    if (lista[i].id !== actual) return poner(i);
    if (a.paused) sonar();
    else a.pause();
  };
  const ir = (paso: number) => posicion >= 0 && lista[posicion + paso] && poner(posicion + paso);
  const avanzar = (fraccion: number) => {
    const a = audio.current!;
    if (Number.isFinite(a.duration)) a.currentTime = Math.min(Math.max(fraccion, 0), 1) * a.duration;
  };

  const fallo = () => {
    const a = audio.current!;
    if (!actual || !a.getAttribute("src")) return;
    if (!porPuente.current) {
      porPuente.current = true;
      a.src = direccion(actual);
      return sonar();
    }
    setCargando(false);
    setSonando(false);
    setAviso("Este beat no se puede escuchar ahora. Prueba con otro o vuelve en un rato.");
  };
  const progreso = Number.isFinite(tiempo.dura) && tiempo.dura > 0 ? (tiempo.va / tiempo.dura) * 100 : 0;

  return (
    <>
      <div className="beats-orden">
        <span>{lista.length === 1 ? "1 beat" : `${lista.length} beats`}</span>
        <div role="group" aria-label="Orden">
          {(
            [
              ["nuevos", "Más nuevos"],
              ["tempo", "Por tempo"],
            ] as const
          ).map(([valor, texto]) => (
            <button key={valor} type="button" aria-pressed={orden === valor} onClick={() => setOrden(valor)}>
              {texto}
            </button>
          ))}
        </div>
      </div>
      <div className="beats-columnas" aria-hidden="true">
        <span>Tempo</span>
        <span>Beat</span>
        <span>Tono</span>
        <span>Estilo</span>
        <span>Subido</span>
      </div>
      <ol className="beats-lista">
        {lista.map((b, i) => {
          const este = b.id === actual;
          const estilos = b.estilos.slice(0, 2).join(", ");
          return (
            <li key={b.id} className="beat" data-actual={este ? "" : undefined}>
              <button type="button" className="beat-fila" aria-label={`${este && sonando ? "Pausar" : "Escuchar"} ${b.titulo}`} onClick={() => tocar(i)}>
                <span className="beat-tempo" aria-hidden={b.bpm === null}>
                  <b>{b.bpm ?? "–"}</b>
                  <span>BPM</span>
                </span>
                <span className="min-w-0">
                  <strong className="beat-titulo">{b.titulo}</strong>
                  <span className="beat-datos">
                    {b.tono && <span>{b.tono}</span>}
                    {estilos && <span>{estilos}</span>}
                    {b.nuevo && <span className="beat-nuevo">Nuevo</span>}
                  </span>
                </span>
                <span className="beat-columna">{b.tono}</span>
                <span className="beat-columna">{estilos}</span>
                <span className={`beat-columna ${b.nuevo ? "beat-nuevo" : "text-tenue"}`}>{b.nuevo ? "Nuevo" : b.subido}</span>
                <span className="beat-icono" aria-hidden="true">
                  {este && sonando ? <Pausa /> : <Play />}
                </span>
              </button>
              {este && (
                <div className="beat-avance" aria-hidden="true">
                  <i style={{ width: `${progreso}%` }} />
                </div>
              )}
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
        onEnded={() => ir(1)}
        onError={fallo}
      />
      {beat && (
        <section className="reproductor" aria-label="Reproductor">
          <Avance progreso={progreso} titulo={beat.titulo} avanzar={avanzar} />
          <button type="button" className="reproductor-play" aria-label={sonando ? "Pausar" : "Escuchar"} onClick={() => tocar(posicion)}>
            {sonando ? <Pausa /> : <Play />}
          </button>
          <p className="min-w-0" aria-live="polite">
            <strong className="block truncate font-semibold">{beat.titulo}</strong>
            <span className="text-sm text-tenue tabular-nums">
              {cargando ? "Cargando…" : `${minutos(tiempo.va)} de ${minutos(tiempo.dura)}`}
            </span>
          </p>
          <button type="button" className="boton-icono" aria-label="Anterior" disabled={posicion === 0} onClick={() => ir(-1)}>
            <Anterior />
          </button>
          <button type="button" className="boton-icono" aria-label="Siguiente" disabled={posicion + 1 >= lista.length} onClick={() => ir(1)}>
            <Siguiente />
          </button>
          {aviso && <p className="aviso col-span-full">{aviso}</p>}
        </section>
      )}
    </>
  );
}

/** La barra de arriba del reproductor: enseña cuánto va y, al tocarla o arrastrarla, salta. */
function Avance({ progreso, titulo, avanzar }: { progreso: number; titulo: string; avanzar: (f: number) => void }) {
  const donde = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    avanzar((e.clientX - r.left) / r.width);
  };
  return (
    <div
      className="reproductor-avance"
      role="slider"
      tabIndex={0}
      aria-label={`Avanzar en ${titulo}`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progreso)}
      aria-valuetext={`${Math.round(progreso)} %`}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        donde(e);
      }}
      onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && donde(e)}
      onKeyDown={(e) => {
        const paso = { ArrowRight: 5, ArrowLeft: -5, ArrowUp: 5, ArrowDown: -5 }[e.key];
        if (!paso) return;
        e.preventDefault();
        avanzar((progreso + paso) / 100);
      }}
    >
      <i style={{ width: `${progreso}%` }} />
    </div>
  );
}

const Play = () => (
  <svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true">
    <path d="M4.5 2.5v11l9-5.5z" />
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
const Anterior = () => (
  <svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true">
    <path d="M13.5 2.5v11l-8-5.5zM5 2.5H2.5v11H5z" />
  </svg>
);
