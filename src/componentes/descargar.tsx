"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { descargarBeat, descargarConCodigo, olvidarQuienSoy, pedirCodigoDeBeat } from "@/app/[estudio]/beats/acciones";
import type { BeatVisible } from "@/servicios/beats";
import { Campo, CampoCodigo } from "./campo";
import { CopiarDireccion } from "./copiar-direccion";
import { Mensaje } from "./formulario";

export interface OpcionesDescarga {
  slug: string;
  productor: string;
  /** Lo que acepta quien descarga. */
  condiciones: string;
  /** El Instagram de quien ya ha dicho quién es en este navegador. */
  como: string | null;
  /** Está dentro de Instagram o similar, donde no se pueden guardar archivos. */
  interno: boolean;
}
/** Si se cae la conexión, se dice aquí: sin esto saldría la página de error, y se perdería lo que suena y lo escrito. */
const oFallo = <T extends object>(accion: Promise<T>): Promise<T | { error: string; identificarse?: undefined }> =>
  accion.catch(() => ({ error: "No se ha podido conectar. Revisa tu conexión y vuelve a intentarlo." }));

type Beat = Pick<BeatVisible, "id" | "titulo">;
type Abierto = { beat: Beat; modo: "datos" | "fuera" | "fallo"; error?: string };

/**
 * Descargar un beat. La primera vez se pregunta quién es; después, es un toque. La web lo apunta antes de dar la dirección,
 * y el archivo baja de Google como adjunto: la página no cambia y lo que suena sigue sonando.
 */
export function useDescargas(o: OpcionesDescarga | null) {
  const [abierto, setAbierto] = useState<Abierto | null>(null);
  const [bajados, setBajados] = useState<readonly string[]>([]);
  const [aviso, setAviso] = useState("");
  const [sinOlvidar, setSinOlvidar] = useState("");
  const [bajando, empezar] = useTransition();

  const bajar = (beat: Beat, url: string) => {
    setAbierto(null);
    setBajados((b) => [...b, beat.id]);
    setAviso(`Descarga de ${beat.titulo} empezada.`);
    window.location.assign(url);
  };
  const pedir = (beat: Beat) => {
    if (!o || bajando) return;
    if (o.interno) return setAbierto({ beat, modo: "fuera" });
    if (!o.como) return setAbierto({ beat, modo: "datos" });
    empezar(async () => {
      const r = await oFallo(descargarBeat(o.slug, beat.id));
      if ("url" in r) bajar(beat, r.url);
      else setAbierto(r.identificarse ? { beat, modo: "datos" } : { beat, modo: "fallo", error: r.error });
    });
  };

  const olvidar = () =>
    empezar(async () => {
      const r = await oFallo(olvidarQuienSoy(o!.slug));
      setSinOlvidar(r.error ?? "");
    });

  return {
    pedir,
    bajando,
    bajado: (id: string) => bajados.includes(id),
    quien: o?.como ? (
      <p className="beats-quien">
        <span>
          Descargas como <strong>@{o.como}</strong>
        </span>
        <button type="button" className="enlace" disabled={bajando} onClick={olvidar}>
          No soy yo
        </button>
        {sinOlvidar && <span role="alert">{sinOlvidar}</span>}
      </p>
    ) : null,
    dialogo: o && (
      <>
        <p aria-live="polite" className="sr-only">
          {aviso}
        </p>
        {abierto && <Dialogo key={abierto.beat.id} opciones={o} {...abierto} bajar={bajar} cerrar={() => setAbierto(null)} />}
      </>
    ),
  };
}

function Dialogo({ opciones: o, beat, modo, error, bajar, cerrar }: Abierto & { opciones: OpcionesDescarga; bajar: (b: Beat, url: string) => void; cerrar: () => void }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialogo.current!;
    if (!d.open) d.showModal();
  }, []);
  return (
    <dialog ref={dialogo} className="dialogo" aria-labelledby="titulo-descarga" onClose={cerrar}>
      <div className="dialogo-cabeza">
        <h2 id="titulo-descarga">Descargar {beat.titulo}</h2>
        <button type="button" className="boton-icono" aria-label="Cerrar" onClick={() => dialogo.current!.close()}>
          <span aria-hidden="true">×</span>
        </button>
      </div>
      {modo === "datos" && <QuienEres opciones={o} beat={beat} bajar={bajar} />}
      {modo === "fuera" && (
        <div className="grid gap-4">
          <p className="aviso">Abre esta página en Safari o Chrome. Desde Instagram y otras aplicaciones no se pueden guardar archivos.</p>
          <p>Pulsa los tres puntos de arriba y elige abrir en el navegador. Si no los ves, copia la dirección y pégala en Safari o Chrome.</p>
          <CopiarDireccion />
        </div>
      )}
      {modo === "fallo" && <Mensaje respuesta={{ error }} />}
    </dialog>
  );
}

/** En dos pasos, como al reservar: sus datos, y el código que demuestra que el email es suyo. */
function QuienEres({ opciones: o, beat, bajar }: { opciones: OpcionesDescarga; beat: Beat; bajar: (b: Beat, url: string) => void }) {
  const [datos, setDatos] = useState({ nombre: "", instagram: "", email: "", acepta: false });
  const [codigo, setCodigo] = useState("");
  const [enviado, setEnviado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [esperando, empezar] = useTransition();
  const titulo = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (enviado) titulo.current?.focus();
  }, [enviado]);

  const pedirCodigo = () =>
    empezar(async () => {
      setError(null);
      const r = await oFallo(pedirCodigoDeBeat(o.slug, datos));
      if (r.error) return setError(r.error);
      setCodigo("");
      setEnviado(true);
    });
  const enviar = () =>
    empezar(async () => {
      setError(null);
      const r = await oFallo(descargarConCodigo(o.slug, { ...datos, codigo, beat: beat.id }));
      if ("url" in r) bajar(beat, r.url);
      else setError(r.error);
    });

  if (enviado)
    return (
      <form
        className="grid gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          enviar();
        }}
      >
        <p ref={titulo} tabIndex={-1} className="outline-none">
          Hemos mandado un código a <strong className="break-all">{datos.email}</strong>. Mira también en correo no deseado.{" "}
          <button type="button" className="enlace max-sm:block max-sm:min-h-11" onClick={() => setEnviado(false)}>
            Corregir el email
          </button>
        </p>
        <CampoCodigo valor={codigo} poner={setCodigo} />
        <Mensaje respuesta={error ? { error } : null} />
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <button className="boton w-full sm:w-fit" disabled={esperando || codigo.length !== 6}>
            {esperando ? "Un momento…" : "Descargar"}
          </button>
          <button type="button" className="enlace min-h-11" disabled={esperando} onClick={pedirCodigo}>
            Enviar otro código
          </button>
        </div>
      </form>
    );

  return (
    <form
      className="grid gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        pedirCodigo();
      }}
    >
      <p>{o.productor} quiere saber quién descarga sus beats. Solo te lo preguntamos la primera vez.</p>
      <Campo etiqueta="Nombre" valor={datos.nombre} poner={(nombre) => setDatos({ ...datos, nombre })} autoComplete="name" maxLength={80} />
      <Campo
        etiqueta="Usuario de Instagram"
        valor={datos.instagram}
        poner={(instagram) => setDatos({ ...datos, instagram })}
        placeholder="@tunombre"
        autoCapitalize="none"
        spellCheck={false}
      />
      <Campo
        etiqueta="Email"
        ayuda="Te mandamos un código para comprobar que es tuyo."
        valor={datos.email}
        poner={(email) => setDatos({ ...datos, email })}
        type="email"
        autoComplete="email"
      />
      <div className="grid gap-1.5">
        <p>
          <strong className="font-semibold">Condiciones.</strong> {o.condiciones}
        </p>
        <label className="flex min-h-11 w-fit items-center gap-3">
          <input type="checkbox" required className="size-5 flex-none" checked={datos.acepta} onChange={(e) => setDatos({ ...datos, acepta: e.target.checked })} />
          Acepto las condiciones
        </label>
      </div>
      <p className="text-tenue">
        {o.productor} verá qué descargas y cuándo.{" "}
        <a className="enlace" href={`/${o.slug}/privacidad`} target="_blank">
          Información de privacidad
        </a>
      </p>
      <Mensaje respuesta={error ? { error } : null} />
      <button className="boton w-full sm:w-fit" disabled={esperando}>
        {esperando ? "Enviando el código…" : "Recibir código por email"}
      </button>
    </form>
  );
}
