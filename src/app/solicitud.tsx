"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Mensaje } from "@/componentes/formulario";
import { Pista } from "@/componentes/pista";
import { franjaDelDia } from "@/dominio/disponibilidad";
import { dinero, duracionMin, fechaLarga, hora } from "@/dominio/formato";
import { REGLAS_INICIALES, type Horario } from "@/dominio/tipos";
import { enviarCodigo, enviarSolicitud } from "./acciones";

interface Props {
  tipos: { id: string; nombre: string; precioHora: number | null }[];
  productor: string;
  condiciones: string;
  zona: string;
  horario: Horario;
  minimo: number;
  maximo: number;
}
interface Dia {
  fecha: string;
  inicios: string[];
}
const VACIO = { nombre: "", instagram: "", email: "", descripcion: "", referenciaUrl: "", acepta: false };

export function Solicitud({ tipos, productor, condiciones, zona, horario, minimo, maximo }: Props) {
  const router = useRouter();
  const [paso, setPaso] = useState<"hueco" | "datos" | "codigo">("hueco");
  const [tipo, setTipo] = useState(tipos[0]?.id ?? "");
  const [minutos, setMinutos] = useState(minimo);
  const [dias, setDias] = useState<Dia[] | null>(null);
  const [fecha, setFecha] = useState<string | null>(null);
  const [inicio, setInicio] = useState<string | null>(null);
  const [datos, setDatos] = useState(VACIO);
  const [codigo, setCodigo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [recarga, setRecarga] = useState(0);
  const [enviando, empezar] = useTransition();
  const titulo = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const control = new AbortController();
    fetch(`/api/huecos?minutos=${minutos}`, { signal: control.signal, cache: "no-store" })
      .then(async (r) => {
        const cuerpo = await r.json();
        if (!r.ok) throw new Error(cuerpo.error);
        const nuevos: Dia[] = cuerpo.dias;
        setDias(nuevos);
        // Conserva lo elegido solo si sigue libre con la duración nueva.
        setFecha((f) => (nuevos.some((d) => d.fecha === f && d.inicios.length) ? f : (nuevos.find((d) => d.inicios.length)?.fecha ?? null)));
        setInicio((i) => (nuevos.some((d) => i !== null && d.inicios.includes(i)) ? i : null));
      })
      .catch((e: Error) => {
        if (control.signal.aborted) return;
        setDias([]);
        setError(e.message || "No se han podido cargar los huecos. Revisa tu conexión y recarga la página.");
      });
    return () => control.abort();
  }, [minutos, recarga]);

  const ir = (p: typeof paso) => {
    setPaso(p);
    setError(null);
    requestAnimationFrame(() => titulo.current?.focus());
  };

  const elegido = tipos.find((t) => t.id === tipo);
  const ini = inicio ? new Date(inicio) : null;
  const fin = ini ? new Date(ini.getTime() + minutos * 60_000) : null;
  const inicios = dias?.find((d) => d.fecha === fecha)?.inicios ?? [];
  const jornada = fecha ? franjaDelDia(fecha, { ...REGLAS_INICIALES, zona, horario }) : null;
  const pista = jornada && (
    <Pista
      desde={jornada.inicio.getTime()}
      hasta={jornada.fin.getTime()}
      zona={zona}
      libres={inicios.map((i) => [Date.parse(i), Date.parse(i) + minutos * 60_000])}
      clips={ini && fin ? [{ id: tipo, inicio: ini.getTime(), fin: fin.getTime(), aspecto: "pendiente" }] : []}
    />
  );
  const resumen = ini && fin && (
    <p>
      <strong>
        {elegido?.nombre}, {fechaLarga(ini, zona)}, de {hora(ini, zona)} a {hora(fin, zona)}
      </strong>
      {elegido?.precioHora != null && <>. Precio orientativo: {dinero((elegido.precioHora * minutos) / 60)}</>}
    </p>
  );

  const pedirCodigo = (despues?: () => void) =>
    empezar(async () => {
      setError(null);
      const r = await enviarCodigo(datos);
      if (r.error) setError(r.error);
      else {
        setCodigo("");
        (despues ?? (() => ir("codigo")))();
      }
    });

  const enviar = () =>
    empezar(async () => {
      setError(null);
      const r = await enviarSolicitud({ ...datos, tipoSesionId: tipo, inicio, minutos, codigo });
      if ("url" in r) {
        router.push(r.url);
        return;
      }
      if (r.huecoPerdido) {
        // Vuelve a la agenda sin perder lo escrito. El código sigue sirviendo.
        setInicio(null);
        setRecarga((n) => n + 1);
        ir("hueco");
      }
      setError(r.error);
    });

  if (tipos.length === 0) return <p className="mt-8">{productor} no acepta solicitudes en este momento.</p>;

  if (paso === "hueco") {
    return (
      <div className="mt-8 grid grid-cols-1 gap-8">
        <h2 ref={titulo} tabIndex={-1} className="sr-only">
          Elige la sesión
        </h2>
        <fieldset>
          <legend className="mb-2 font-semibold">Qué quieres hacer</legend>
          <div className="grid grid-cols-2 gap-2">
            {tipos.map((t) => (
              <label key={t.id} className="opcion flex-col px-3 py-2">
                <input type="radio" name="tipo" className="sr-only" checked={tipo === t.id} onChange={() => setTipo(t.id)} />
                <span>{t.nombre}</span>
                {t.precioHora !== null && <span className="text-sm font-normal">{dinero(t.precioHora)} la hora</span>}
              </label>
            ))}
          </div>
        </fieldset>

        <div role="group" aria-labelledby="duracion">
          <p id="duracion" className="mb-2 font-semibold">
            Cuánto tiempo
          </p>
          <div className="flex items-center gap-3">
            <button type="button" className="opcion size-12 text-2xl" aria-label="Una hora menos" disabled={minutos - 60 < minimo} onClick={() => setMinutos(minutos - 60)}>
              −
            </button>
            <output className="min-w-20 text-center text-2xl font-bold [font-stretch:118%]">{duracionMin(minutos)}</output>
            <button type="button" className="opcion size-12 text-2xl" aria-label="Una hora más" disabled={minutos + 60 > maximo} onClick={() => setMinutos(minutos + 60)}>
              +
            </button>
          </div>
        </div>

        <div role="group" aria-labelledby="dia">
          <p id="dia" className="mb-2 font-semibold">
            Qué día
          </p>
          {dias === null ? (
            <p className="text-tenue">Cargando huecos…</p>
          ) : dias.every((d) => d.inicios.length === 0) ? (
            !error && <p>No queda ningún hueco de {duracionMin(minutos)}. Prueba con menos tiempo.</p>
          ) : (
            <div className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pt-1 pb-3">
              {dias.map((d) => {
                const f = new Date(`${d.fecha}T12:00:00Z`);
                const parte = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("es-ES", { ...o, timeZone: "UTC" }).format(f);
                return (
                  <button
                    key={d.fecha}
                    type="button"
                    className="opcion min-w-14 shrink-0 snap-start flex-col py-1.5"
                    aria-pressed={fecha === d.fecha}
                    aria-label={fechaLarga(f, "UTC")}
                    disabled={d.inicios.length === 0}
                    onClick={() => {
                      setFecha(d.fecha);
                      setInicio(null);
                    }}
                  >
                    <span className="text-sm">{parte({ weekday: "short" })}</span>
                    <span className="text-lg leading-tight font-bold">{parte({ day: "numeric" })}</span>
                    <span className="text-sm">{parte({ month: "short" })}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {inicios.length > 0 && (
          <div role="group" aria-labelledby="hora" className="grid grid-cols-1 gap-3">
            <p id="hora" className="font-semibold">
              A qué hora empiezas
            </p>
            {pista}
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
              {inicios.map((i) => (
                <button key={i} type="button" className="opcion" aria-pressed={inicio === i} onClick={() => setInicio(i)}>
                  {hora(new Date(i), zona)}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="grid gap-4">
          <div aria-live="polite">{resumen}</div>
          <Mensaje respuesta={error ? { error } : null} />
          <button type="button" className="boton w-full sm:w-fit" disabled={!inicio} onClick={() => ir("datos")}>
            Continuar
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-8 grid grid-cols-1 gap-6">
      <div className="grid gap-3">
        {pista}
        {resumen}
        <button type="button" className="enlace w-fit" onClick={() => ir("hueco")}>
          Cambiar el hueco
        </button>
      </div>

      {paso === "datos" ? (
        <form
          className="grid gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            pedirCodigo();
          }}
        >
          <h2 ref={titulo} tabIndex={-1} className="outline-none">
            Tus datos
          </h2>
          <Campo etiqueta="Nombre" valor={datos.nombre} poner={(nombre) => setDatos({ ...datos, nombre })} autoComplete="name" maxLength={80} />
          <Campo
            etiqueta="Usuario de Instagram"
            ayuda={`${productor} te escribirá por ahí si necesita hablar contigo.`}
            valor={datos.instagram}
            poner={(instagram) => setDatos({ ...datos, instagram })}
            placeholder="@tunombre"
            autoCapitalize="none"
            spellCheck={false}
          />
          <Campo
            etiqueta="Email"
            ayuda="Te llegarán aquí la respuesta y los avisos."
            valor={datos.email}
            poner={(email) => setDatos({ ...datos, email })}
            type="email"
            autoComplete="email"
          />
          <label className="grid gap-1.5">
            <span className="font-semibold">Qué quieres hacer</span>
            <textarea
              className="campo"
              rows={4}
              required
              maxLength={1000}
              placeholder="Grabar la voz de dos temas. Ya tengo las bases."
              value={datos.descripcion}
              onChange={(e) => setDatos({ ...datos, descripcion: e.target.value })}
            />
          </label>
          <Campo
            etiqueta="Enlace de referencia (opcional)"
            ayuda="Una maqueta o un tema parecido a lo que buscas."
            valor={datos.referenciaUrl}
            poner={(referenciaUrl) => setDatos({ ...datos, referenciaUrl })}
            inputMode="url"
            autoCapitalize="none"
            required={false}
          />
          <div className="grid gap-3 border-t border-linea pt-5">
            <p className="max-w-[65ch] text-base">{condiciones}</p>
            <label className="flex items-start gap-3">
              <input
                type="checkbox"
                required
                className="mt-1 size-5 shrink-0 accent-tinta"
                checked={datos.acepta}
                onChange={(e) => setDatos({ ...datos, acepta: e.target.checked })}
              />
              <span>
                Acepto estas condiciones y he leído la{" "}
                <a className="enlace" href="/privacidad" target="_blank">
                  información de privacidad
                </a>
                .
              </span>
            </label>
          </div>
          <Mensaje respuesta={error ? { error } : null} />
          <button className="boton w-full sm:w-fit" disabled={enviando}>
            {enviando ? "Enviando el código…" : "Recibir código por email"}
          </button>
        </form>
      ) : (
        <form
          className="grid gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            enviar();
          }}
        >
          <h2 ref={titulo} tabIndex={-1} className="outline-none">
            Escribe el código que te hemos enviado
          </h2>
          <p>
            Lo hemos mandado a <strong className="break-all">{datos.email}</strong>. Mira también en correo no deseado.{" "}
            <button type="button" className="enlace" onClick={() => ir("datos")}>
              Corregir el email
            </button>
          </p>
          <label className="grid gap-1.5">
            <span className="font-semibold">Código de 6 cifras</span>
            <input
              className="campo max-w-48 text-2xl tracking-[0.2em] tabular-nums"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              required
              value={codigo}
              onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ""))}
            />
          </label>
          <Mensaje respuesta={error ? { error } : null} />
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <button className="boton w-full sm:w-fit" disabled={enviando || codigo.length !== 6}>
              {enviando ? "Un momento…" : "Enviar solicitud"}
            </button>
            <button type="button" className="enlace min-h-11" disabled={enviando} onClick={() => pedirCodigo(() => {})}>
              Enviar otro código
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

function Campo({
  etiqueta,
  ayuda,
  valor,
  poner,
  ...resto
}: { etiqueta: string; ayuda?: string; valor: string; poner: (v: string) => void } & Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "value" | "onChange" | "className"
>) {
  return (
    <label className="grid gap-1.5">
      <span className="font-semibold">{etiqueta}</span>
      {ayuda && <span className="text-base text-tenue">{ayuda}</span>}
      <input required className="campo" value={valor} onChange={(e) => poner(e.target.value)} {...resto} />
    </label>
  );
}
