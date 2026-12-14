"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ALTO_PORTADA, ANCHO_PORTADA, MAX_ZOOM, recortar, type Encuadre } from "@/dominio/encuadre";

const LADO = 1600;
const PESO = 850_000;
/** Los móviles hacen fotos enormes: con esto sobra para acercar, y se mueve sin tirones. */
const LADO_TRABAJO = 3200;

async function abrir(archivo: Blob): Promise<HTMLCanvasElement> {
  const original = await createImageBitmap(archivo);
  const escala = Math.min(1, LADO_TRABAJO / Math.max(original.width, original.height));
  const lienzo = document.createElement("canvas");
  lienzo.width = Math.max(1, Math.round(original.width * escala));
  lienzo.height = Math.max(1, Math.round(original.height * escala));
  const c = lienzo.getContext("2d")!;
  c.fillStyle = "#fff"; // JPEG no tiene transparencia.
  c.fillRect(0, 0, lienzo.width, lienzo.height);
  c.drawImage(original, 0, 0, lienzo.width, lienzo.height);
  original.close();
  return lienzo;
}

function pintar(lienzo: HTMLCanvasElement, foto: HTMLCanvasElement, e: Encuadre) {
  const r = recortar(foto.width, foto.height, e);
  const c = lienzo.getContext("2d")!;
  c.imageSmoothingQuality = "high";
  c.drawImage(foto, r.izquierda, r.arriba, r.ancho, r.alto, 0, 0, lienzo.width, lienzo.height);
  return r.encuadre;
}

/** Lo que se ve en el marco, en JPEG. Se reduce en el propio móvil: se sube poco y la página del cliente carga rápido. */
function exportar(foto: HTMLCanvasElement, e: Encuadre) {
  const lienzo = document.createElement("canvas");
  const { ancho } = recortar(foto.width, foto.height, e);
  for (let lado = Math.min(LADO, ancho), calidad = 0.82; ; lado *= 0.8, calidad = 0.72) {
    lienzo.width = Math.max(1, Math.round(lado));
    lienzo.height = Math.max(1, Math.round((lado * ALTO_PORTADA) / ANCHO_PORTADA));
    pintar(lienzo, foto, e);
    const datos = Uint8Array.from(atob(lienzo.toDataURL("image/jpeg", calidad).split(",")[1]), (l) => l.charCodeAt(0));
    if (datos.length <= PESO) return { foto: new Blob([datos], { type: "image/jpeg" }), ancho: lienzo.width, alto: lienzo.height };
  }
}

/** El marco con el formato de la portada. La foto se mueve debajo, y se recorta al guardar. */
function Marco({ foto }: { foto: HTMLCanvasElement }) {
  const marco = useRef<HTMLCanvasElement>(null);
  const barra = useRef<HTMLInputElement>(null);
  const encuadre = useRef<Encuadre>({ x: foto.width / 2, y: foto.height / 2, zoom: 1 });
  const dedos = useRef(new Map<number, { x: number; y: number }>());

  const poner = (e: Encuadre) => {
    encuadre.current = pintar(marco.current!, foto, e);
    barra.current!.value = String(encuadre.current.zoom);
  };
  useEffect(() => {
    pintar(marco.current!, foto, encuadre.current);
    // Se recorta en el momento de guardar: siempre sale lo que se está viendo.
    const formulario = marco.current!.closest("form")!;
    const incluir = ({ formData }: FormDataEvent) => {
      const r = exportar(foto, encuadre.current);
      formData.set("foto", r.foto, "foto.jpg");
      formData.set("foto_ancho", String(r.ancho));
      formData.set("foto_alto", String(r.alto));
    };
    formulario.addEventListener("formdata", incluir);
    return () => formulario.removeEventListener("formdata", incluir);
  }, [foto]);

  /** Lo que mide en la foto un píxel de la pantalla. */
  const proporcion = () => recortar(foto.width, foto.height, encuadre.current).ancho / marco.current!.clientWidth;
  const medir = () => {
    const [a, b = a] = [...dedos.current.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, separacion: Math.hypot(a.x - b.x, a.y - b.y) };
  };
  const soltar = (e: React.PointerEvent) => dedos.current.delete(e.pointerId);

  return (
    <div className="grid w-full max-w-md gap-2">
      <canvas
        ref={marco}
        width={1200}
        height={640}
        data-cambia
        tabIndex={0}
        role="application"
        aria-label="Encuadre de la foto. Muévela con las flechas."
        className="block w-full cursor-grab touch-none active:cursor-grabbing"
        onPointerDown={(e) => {
          if (dedos.current.size === 2) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          dedos.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        }}
        onPointerMove={(e) => {
          if (!dedos.current.has(e.pointerId)) return;
          const antes = medir();
          dedos.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          const ahora = medir();
          const p = proporcion();
          const { x, y, zoom } = encuadre.current;
          poner({
            x: x - (ahora.x - antes.x) * p,
            y: y - (ahora.y - antes.y) * p,
            zoom: antes.separacion > 0 ? (zoom * ahora.separacion) / antes.separacion : zoom,
          });
        }}
        onPointerUp={soltar}
        onPointerCancel={soltar}
        onKeyDown={(e) => {
          const [x, y] = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key] ?? [0, 0];
          if (!x && !y) return;
          e.preventDefault();
          const paso = 10 * proporcion();
          poner({ ...encuadre.current, x: encuadre.current.x - x * paso, y: encuadre.current.y - y * paso });
        }}
      />
      <p className="text-tenue">Muévela hasta que se vea bien: así saldrá en tu página.</p>
      <label className="flex min-h-11 items-center gap-3">
        Acercar
        <input
          ref={barra}
          type="range"
          min={1}
          max={MAX_ZOOM}
          step="any"
          defaultValue={1}
          className="min-w-0 flex-1 accent-current"
          onChange={(e) => poner({ ...encuadre.current, zoom: Number(e.target.value) })}
        />
      </label>
    </div>
  );
}

export function Foto({ actual }: { actual: string | null }) {
  const [guardada, setGuardada] = useState(actual);
  const [nueva, setNueva] = useState<{ foto: HTMLCanvasElement; vez: number } | null>(null);
  const [error, setError] = useState("");
  const id = useId();

  const encuadrar = async (leer: () => Promise<Blob>) => {
    setError("");
    try {
      const foto = await abrir(await leer());
      setNueva((n) => ({ foto, vez: (n?.vez ?? 0) + 1 }));
    } catch {
      setError("No se ha podido abrir esa foto. Prueba con otra en JPG o PNG.");
    }
  };
  const hay = nueva || guardada;

  return (
    <div className="grid justify-items-start gap-2">
      <span className="font-semibold">Foto de portada (opcional)</span>
      {nueva ? (
        <Marco key={nueva.vez} foto={nueva.foto} />
      ) : (
        guardada && (
          // Se ve como en la portada del móvil.
          // eslint-disable-next-line @next/next/no-img-element -- ya viene reducida
          <img src={guardada} alt="La foto que ven tus clientes" className="aspect-15/8 w-full max-w-md object-cover object-bottom" />
        )
      )}
      {!hay && <input type="hidden" name="sin_foto" value="1" />}
      <div className="flex flex-wrap gap-x-6">
        <label htmlFor={id} className="enlace flex min-h-11 cursor-pointer items-center has-focus-visible:outline-2">
          {hay ? "Cambiar la foto" : "Elegir una foto"}
          <input
            id={id}
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e) => {
              const archivo = e.target.files?.[0];
              if (archivo) encuadrar(async () => archivo);
            }}
          />
        </label>
        {guardada && !nueva && (
          <button type="button" data-cambia className="enlace min-h-11" onClick={() => encuadrar(async () => (await fetch(guardada)).blob())}>
            Ajustar la foto
          </button>
        )}
        {hay && (
          <button
            type="button"
            data-cambia
            className="enlace min-h-11"
            onClick={() => {
              setNueva(null);
              setGuardada(null);
            }}
          >
            Quitar la foto
          </button>
        )}
      </div>
      <div aria-live="polite">{error && <p className="aviso">{error}</p>}</div>
    </div>
  );
}
