"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Desplegable, Mensaje } from "@/componentes/formulario";
import { Cuando } from "@/componentes/cuando";
import { Pista } from "@/componentes/pista";
import { Semana } from "@/componentes/semana";
import { franjaDelDia } from "@/dominio/disponibilidad";
import { diaSemana, dinero, duracionMin, hora } from "@/dominio/formato";
import { diasVisibles, huecosDelDia, type Dia } from "@/dominio/semana";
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
const VACIO = { nombre: "", instagram: "", email: "", descripcion: "" };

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
        const nuevos = diasVisibles(cuerpo.dias, horario);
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
  }, [minutos, recarga, horario]);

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
      huecos={huecosDelDia(inicios.map(Date.parse), minutos * 60_000)}
      clips={ini && fin ? [{ inicio: ini.getTime(), fin: fin.getTime(), aspecto: "pendiente" }] : []}
    />
  );
  const resumen = ini && fin && (
    <div>
      <Cuando inicio={ini} fin={fin} zona={zona} />
      <p className="text-tenue">
        {elegido?.nombre}
        {elegido?.precioHora != null && <>, unos {dinero((elegido.precioHora * minutos) / 60)}</>}
      </p>
    </div>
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

  if (tipos.length === 0) return <p className="mt-6">{productor} no acepta solicitudes en este momento.</p>;

  if (paso === "hueco") {
    return (
      <div className="mt-5 grid grid-cols-1 gap-6 sm:mt-6">
        <h2 ref={titulo} tabIndex={-1} className="sr-only">
          Elige la sesión
        </h2>
        <div className="grid grid-cols-1 gap-x-12 gap-y-5 sm:flex sm:flex-wrap">
          <fieldset>
            <legend className="mb-2 font-semibold">Qué quieres hacer</legend>
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
              {tipos.map((t) => (
                <label key={t.id} className="opcion flex-col px-4 py-1.5 sm:flex-row sm:gap-3">
                  <input type="radio" name="tipo" className="sr-only" checked={tipo === t.id} onChange={() => setTipo(t.id)} />
                  <span>{t.nombre}</span>
                  {t.precioHora !== null && <span className="text-base font-normal opacity-75">{dinero(t.precioHora)} la hora</span>}
                </label>
              ))}
            </div>
          </fieldset>

          <div role="group" aria-labelledby="duracion" className="max-sm:flex max-sm:items-center max-sm:justify-between">
            <p id="duracion" className="font-semibold sm:mb-2">
              Cuánto tiempo
            </p>
            <div className="flex items-center gap-2">
              <button type="button" className="opcion w-12 text-2xl" aria-label="Una hora menos" disabled={minutos - 60 < minimo} onClick={() => setMinutos(minutos - 60)}>
                −
              </button>
              <output className="min-w-16 text-center text-xl font-semibold">{duracionMin(minutos)}</output>
              <button type="button" className="opcion w-12 text-2xl" aria-label="Una hora más" disabled={minutos + 60 > maximo} onClick={() => setMinutos(minutos + 60)}>
                +
              </button>
            </div>
          </div>
        </div>

        {dias === null ? (
          <p className="min-h-96 text-tenue">Cargando huecos…</p>
        ) : dias.length === 0 ? (
          !error && <p>No queda ningún hueco de {duracionMin(minutos)}. Prueba con menos tiempo.</p>
        ) : (
          <>
            <Semana
              dias={dias}
              horario={horario}
              zona={zona}
              minutos={minutos}
              fecha={fecha}
              inicio={inicio}
              elegir={(f) => {
                if (f !== fecha) setInicio(null);
                setFecha(f);
              }}
            />
            <div role="group" aria-labelledby="hora" className="grid grid-cols-1 gap-2">
              <p>
                <span id="hora" className="font-semibold">
                  A qué hora empiezas
                </span>{" "}
                <span className="text-tenue">{fecha && `el ${diaSemana(new Date(`${fecha}T12:00:00Z`), "UTC")} ${Number(fecha.slice(8))}`}</span>
              </p>
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-[repeat(auto-fill,minmax(4.75rem,1fr))]">
                {inicios.map((i) => (
                  <button key={i} type="button" className="opcion" aria-pressed={inicio === i} onClick={() => setInicio(i)}>
                    {hora(new Date(i), zona)}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        <div className="grid grid-cols-1 gap-4 sm:flex sm:flex-row-reverse sm:flex-wrap sm:items-end sm:justify-between">
          <div className="grid gap-2 sm:justify-items-end">
            <button type="button" className="boton w-full sm:w-fit" disabled={!inicio} onClick={() => ir("datos")}>
              Continuar
            </button>
            <p className="text-base text-tenue">{productor} tiene que confirmarte la hora.</p>
          </div>
          <div aria-live="polite" className="max-sm:order-first">
            {resumen}
          </div>
        </div>
        <Mensaje respuesta={error ? { error } : null} />
      </div>
    );
  }

  return (
    <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-2 lg:gap-16">
      <div className="grid content-start gap-4">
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
            <span className="font-semibold">Mensaje para {productor} (opcional)</span>
            <textarea
              className="campo"
              rows={3}
              maxLength={1000}
              value={datos.descripcion}
              onChange={(e) => setDatos({ ...datos, descripcion: e.target.value })}
            />
          </label>
          <div className="grid gap-3">
            <p className="max-w-[65ch] text-base">
              Al pedir la sesión aceptas las condiciones de cancelación y la{" "}
              <a className="enlace" href="/privacidad" target="_blank">
                información de privacidad
              </a>
              .
            </p>
            <Desplegable titulo="Ver las condiciones de cancelación">
              <p className="max-w-[65ch] text-base">{condiciones}</p>
            </Desplegable>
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
