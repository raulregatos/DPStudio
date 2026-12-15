"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Desplegable, Mensaje } from "@/componentes/formulario";
import { Cuando } from "@/componentes/cuando";
import { Calendario } from "@/componentes/calendario";
import { ElegirDia } from "@/componentes/elegir-dia";
import { Flecha } from "@/componentes/rejilla";
import { dinero, duracionMin, fechaLarga } from "@/dominio/formato";
import { enFrase, minimoDeSesion, precioSesion, precioTotal, sesionConExtras, tarifaCorta, type Tarifa } from "@/dominio/precios";
import { prepararDias, reloj, type DiaCal } from "@/dominio/semana";
import type { Horario } from "@/dominio/tipos";
import { enviarCodigo, enviarSolicitud } from "./acciones";

interface Props {
  /** Su dirección en la web. */
  slug: string;
  tipos: ({ id: string; nombre: string } & Tarifa)[];
  /** Lo que se puede añadir a la sesión, como mezcla y máster. */
  extras: { id: string; nombre: string; precio: number | null }[];
  /** Para escribirle por Instagram, si lo tiene. */
  contacto: string | null;
  productor: string;
  condiciones: string;
  /** Con menos horas que estas, una sesión confirmada ya no se puede cancelar. */
  cancelacionH: number;
  zona: string;
  horario: Horario;
  minimo: number;
  maximo: number;
  cabecera: React.ReactNode;
  foto: { version: string; ancho: number; alto: number } | null;
  /** Un enlace suyo, como el catálogo de beats. */
  enlace: { texto: string; url: string; propio: boolean } | null;
}
const PASOS = ["hueco", "datos", "codigo"] as const;
type Paso = (typeof PASOS)[number];
const pasoDe = (hash: string): Paso => PASOS.find((p) => hash === `#${p}`) ?? "hueco";
const VACIO = { nombre: "", instagram: "", email: "", descripcion: "" };

export function Solicitud({ slug, tipos, extras, contacto, productor, condiciones, cancelacionH, zona, horario, minimo, maximo, cabecera, foto, enlace }: Props) {
  const router = useRouter();
  const [paso, setPaso] = useState<Paso>("hueco");
  const [tipo, setTipo] = useState(tipos[0]?.id ?? "");
  // Una sesión por bloque dura al menos el bloque.
  const [minutos, setMinutos] = useState(tipos[0] ? minimoDeSesion(tipos[0], minimo) : minimo);
  const [anadidos, setAnadidos] = useState<string[]>([]);
  /** Los huecos y la duración para la que se calcularon van juntos: el bloque cambia de tamaño cuando se sabe si cabe. */
  const [agenda, setAgenda] = useState<{ dias: DiaCal[]; minutos: number; ahora: number } | null>(null);
  const [fecha, setFecha] = useState<string | null>(null);
  const [inicio, setInicio] = useState<string | null>(null);
  const [datos, setDatos] = useState(VACIO);
  const [codigo, setCodigo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState("");
  const [recarga, setRecarga] = useState(0);
  const [enviando, empezar] = useTransition();
  const titulo = useRef<HTMLHeadingElement>(null);
  const inicioRef = useRef(inicio);
  const pasoRef = useRef(paso);
  useEffect(() => {
    inicioRef.current = inicio;
  }, [inicio]);

  // Cada paso tiene su dirección (#datos, #codigo) para que el botón atrás del móvil vuelva al anterior sin perder nada.
  // Se usa la almohadilla y no pushState: tras pulsar un enlace como #reservar, Next recarga la página al volver atrás.
  useEffect(() => {
    if (pasoDe(location.hash) !== "hueco") history.replaceState(history.state, "", location.pathname + location.search);
    const alNavegar = () => {
      const p = inicioRef.current ? pasoDe(location.hash) : "hueco";
      if (p === pasoRef.current) return;
      pasoRef.current = p;
      setPaso(p);
      setError(null);
    };
    window.addEventListener("popstate", alNavegar);
    return () => window.removeEventListener("popstate", alNavegar);
  }, []);

  const antes = useRef(paso);
  useEffect(() => {
    if (antes.current === paso) return;
    antes.current = paso;
    titulo.current?.focus({ preventScroll: true });
    if (paso === "hueco") document.getElementById("reservar")?.scrollIntoView({ block: "start", behavior: "instant" });
    else window.scrollTo({ top: 0, behavior: "instant" });
  }, [paso]);

  useEffect(() => {
    const control = new AbortController();
    fetch(`/${slug}/huecos?minutos=${minutos}`, { signal: control.signal, cache: "no-store" })
      .then(async (r) => {
        const cuerpo = await r.json();
        if (!r.ok) throw new Error(cuerpo.error);
        const dias = prepararDias(cuerpo.dias, horario, zona);
        setAgenda({ dias, minutos, ahora: Date.parse(cuerpo.ahora) });
        // Conserva lo elegido solo si sigue libre con la duración nueva.
        setFecha((f) => (dias.some((d) => d.fecha === f) ? f : (dias[0]?.fecha ?? null)));
        const sigue = dias.some((d) => d.inicios.some((i) => i.iso === inicioRef.current));
        if (inicioRef.current && !sigue) {
          setInicio(null);
          setAviso(`A esa hora no caben ${duracionMin(minutos)}. Elige otro hueco.`);
        }
      })
      .catch((e: Error) => {
        if (control.signal.aborted) return;
        setAgenda({ dias: [], minutos, ahora: 0 });
        setError(e.message || "No se han podido cargar los huecos. Revisa tu conexión y recarga la página.");
      });
    return () => control.abort();
  }, [slug, minutos, recarga, horario, zona]);

  const ir = (p: Paso) => {
    const saltos = PASOS.indexOf(p) - PASOS.indexOf(pasoRef.current);
    pasoRef.current = p;
    setPaso(p);
    setError(null);
    if (saltos > 0) location.hash = p;
    else history.go(saltos);
  };

  const elegido = tipos.find((t) => t.id === tipo);
  const ini = inicio ? new Date(inicio) : null;
  const fin = ini ? new Date(ini.getTime() + minutos * 60_000) : null;
  const dias = agenda?.dias ?? [];
  const dia = dias.find((d) => d.fecha === fecha);
  const primero = dias[0]?.inicios[0];
  // Las horas en las que cabe la sesión van de media en media: las flechas pasan a la de al lado y saltan lo ocupado.
  const horas = dia?.inicios ?? [];
  const puesto = horas.findIndex((i) => i.iso === inicio);
  const largo = (f: string) => fechaLarga(new Date(`${f}T12:00:00Z`), "UTC");
  const minimoTipo = elegido ? minimoDeSesion(elegido, minimo) : minimo;
  const sesion = elegido ? precioSesion(elegido, minutos) : null;
  const precio = sesion === null ? null : dinero(sesion);
  const conExtras = extras.filter((e) => anadidos.includes(e.id));
  const total = elegido ? precioTotal(elegido, minutos, conExtras) : null;
  const aConsultar = conExtras.some((e) => e.precio === null);
  const elegirTipo = (t: Props["tipos"][number]) => {
    setTipo(t.id);
    setMinutos((m) => Math.max(m, minimoDeSesion(t, minimo)));
  };
  const elegir = (f: string, iso: string | null) => {
    setFecha(f);
    setInicio(iso);
    setAviso("");
  };
  const elegirDia = (f: string) => {
    // Si el día nuevo tiene libre la misma hora, se queda.
    const antes = dia?.inicios.find((i) => i.iso === inicio)?.min;
    elegir(f, dias.find((d) => d.fecha === f)?.inicios.find((i) => i.min === antes)?.iso ?? null);
  };

  const pedirCodigo = (despues?: () => void) =>
    empezar(async () => {
      setError(null);
      const r = await enviarCodigo(slug, datos);
      if (r.error) setError(r.error);
      else {
        setCodigo("");
        (despues ?? (() => ir("codigo")))();
      }
    });

  const enviar = () =>
    empezar(async () => {
      setError(null);
      const r = await enviarSolicitud(slug, { ...datos, tipoSesionId: tipo, inicio, minutos, codigo, extras: anadidos });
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

  const mandos = (
    <>
      <fieldset className="tipos">
        <legend className="sr-only">Qué quieres hacer</legend>
        {tipos.map((t) => (
          <label key={t.id}>
            <input type="radio" name="tipo" className="sr-only" checked={tipo === t.id} onChange={() => elegirTipo(t)} />
            <span>{t.nombre}</span>
            {tarifaCorta(t) && <small>{tarifaCorta(t)}</small>}
          </label>
        ))}
      </fieldset>
      <div role="group" aria-label="Cuánto tiempo" className="duracion">
        <button type="button" className="boton-icono" aria-label="Una hora menos" disabled={minutos - 60 < minimoTipo} onClick={() => setMinutos(minutos - 60)}>
          −
        </button>
        <output>
          {minutos / 60} {minutos === 60 ? "hora" : "horas"}
        </output>
        <button type="button" className="boton-icono" aria-label="Una hora más" disabled={minutos + 60 > maximo} onClick={() => setMinutos(minutos + 60)}>
          +
        </button>
      </div>
    </>
  );

  if (tipos.length === 0)
    return (
      <>
        {cabecera}
        <main className="pagina">
          <p>{productor} no acepta solicitudes en este momento.</p>
        </main>
      </>
    );

  if (paso === "hueco") {
    return (
      <>
        <div className="franja">
          {primero ? (
            <button
              type="button"
              onClick={() => {
                elegir(dias[0].fecha, primero.iso);
                // Después de que el calendario haya colocado el bloque, que también mueve la página.
                requestAnimationFrame(() => document.getElementById("reservar")?.scrollIntoView({ block: "start" }));
              }}
            >
              Próximo hueco libre: <strong>
                {largo(dias[0].fecha).split(" de ")[0]}
                <span className="max-sm:hidden"> de {largo(dias[0].fecha).split(" de ")[1]}</span>, {reloj(primero.min)}
              </strong>
            </button>
          ) : (
            agenda && !error && "Ahora mismo no quedan huecos"
          )}
        </div>
        {cabecera}
        <main>
          <div className="portada">
            {foto && (
              // eslint-disable-next-line @next/next/no-img-element -- se sube ya reducida
              <img src={`/foto/${foto.version}`} alt={`Estudio de ${productor}`} width={foto.ancho} height={foto.alto} fetchPriority="high" className="portada-foto" />
            )}
            <div className="portada-texto">
              <p className="portada-con">Sesiones con {productor}</p>
              <a className="portada-reservar" href="#reservar">
                Reservar<span className="max-sm:hidden">&nbsp;&gt;</span>
              </a>
            </div>
            {enlace && (
              <a className="portada-beats" href={enlace.url} {...(!enlace.propio && { target: "_blank", rel: "noreferrer" })}>
                {enlace.texto} &gt;
              </a>
            )}
          </div>

          <section id="reservar" aria-labelledby="titulo-reserva">
            <h2 id="titulo-reserva" ref={titulo} tabIndex={-1} className="sr-only">
              Elige tu sesión
            </h2>
            {agenda === null ? (
              <p className="fila min-h-[36rem] text-tenue">Cargando la agenda…</p>
            ) : (
              <>
                {dias.length > 0 ? (
                  <Calendario
                    dias={dias}
                    minutos={agenda.minutos}
                    titulo={elegido?.nombre ?? ""}
                    fecha={fecha}
                    inicio={inicio}
                    elegir={elegir}
                    avisar={setAviso}
                  >
                    {mandos}
                  </Calendario>
                ) : (
                  <>
                    <div className="cal-mandos">{mandos}</div>
                    {!error && <p className="fila">No queda ningún hueco de {duracionMin(minutos)}. Prueba con menos tiempo.</p>}
                  </>
                )}
                {extras.length > 0 && contacto && (
                  <p className="fila text-tenue">
                    {extras.length === 1 ? `¿Solo quieres ${enFrase(extras[0].nombre)}?` : "¿Solo quieres un extra, sin sesión?"}{" "}
                    <a className="enlace" href={contacto} target="_blank" rel="noreferrer">
                      Escribe a {productor} por Instagram
                    </a>
                    .
                  </p>
                )}
                {dias.length > 0 && (
                  <ul className="fila leyenda" aria-hidden="true">
                    <li><i />Libre</li>
                    <li><i className="ocupado" />Ocupado</li>
                    <li><i className="cerrado" />No disponible</li>
                    <li><i className="tuya" />Tu sesión</li>
                  </ul>
                )}
                {error && (
                  <div className="fila">
                    <Mensaje respuesta={{ error }} />
                  </div>
                )}
              </>
            )}
          </section>

          {dias.length > 0 && (
            <section className="resumen" aria-label="Tu sesión" data-fijo={inicio || aviso ? "" : undefined}>
              <p aria-live="polite" className="resumen-aviso">
                {aviso}
              </p>
              <ElegirDia dias={dias} minutos={agenda!.minutos} fecha={fecha ?? dias[0].fecha} elegir={elegirDia} avisar={setAviso} />
              <div role="group" aria-label="Cambiar la hora" className="resumen-hora">
                <button type="button" className="boton-icono" aria-label="Empezar antes" disabled={puesto <= 0} onClick={() => elegir(fecha!, horas[puesto - 1].iso)}>
                  <Flecha trazo="M13 4 7 10l6 6" />
                </button>
                <p>
                  <span>Hora</span>
                  <output aria-label="Hora">
                    {puesto < 0 ? "Elige hora" : `${reloj(horas[puesto].min)} a ${reloj(horas[puesto].min + agenda!.minutos)}`}
                  </output>
                </p>
                <button
                  type="button"
                  className="boton-icono"
                  aria-label="Empezar después"
                  disabled={puesto >= horas.length - 1}
                  onClick={() => elegir(fecha!, horas[puesto + 1].iso)}
                >
                  <Flecha trazo="m7 4 6 6-6 6" />
                </button>
              </div>
              <p>
                <span>{precio ? "Precio orientativo" : "Sesión"}</span>
                <strong>{precio ?? elegido?.nombre}</strong>
              </p>
              <button type="button" className="boton" disabled={!inicio} onClick={() => ir("datos")}>
                Continuar
              </button>
            </section>
          )}
        </main>
      </>
    );
  }

  return (
    <>
      {cabecera}
      <main className="dos-columnas">
        <div className="sesion-elegida">
          {ini && fin && <Cuando inicio={ini} fin={fin} zona={zona} />}
          <p>
            {sesionConExtras(elegido?.nombre ?? "", conExtras)}
            {total !== null && <>, unos {dinero(total)}{aConsultar && " más lo que esté a consultar"}</>}
          </p>
          <button type="button" className="enlace" onClick={() => ir("hueco")}>
            Cambiar<span className="max-[51.99rem]:sr-only"> el hueco</span>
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
          <p>{productor} tiene que confirmarte la hora. Te avisará por email.</p>
          {extras.length > 0 && (
            <fieldset className="grid gap-2">
              <legend className="mb-1.5 font-semibold">Añadir a tu sesión</legend>
              {extras.map((e) => (
                <label key={e.id} className="flex min-h-11 items-center gap-3">
                  <input
                    type="checkbox"
                    className="size-5 accent-[var(--color-rojo)]"
                    checked={anadidos.includes(e.id)}
                    onChange={(ev) => setAnadidos(ev.target.checked ? [...anadidos, e.id] : anadidos.filter((x) => x !== e.id))}
                  />
                  <span>
                    {e.nombre} <span className="text-tenue">· {e.precio === null ? "a consultar" : dinero(e.precio)}</span>
                  </span>
                </label>
              ))}
            </fieldset>
          )}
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
            {ini && agenda && ini.getTime() - agenda.ahora < cancelacionH * 3_600_000 && (
              <p className="aviso">
                Es dentro de poco. Si {productor} te la confirma, ya no podrás cancelarla desde la web.
              </p>
            )}
            <p className="max-w-[65ch] text-base">
              Al pedir la sesión aceptas las condiciones de cancelación y la{" "}
              <a className="enlace" href={`/${slug}/privacidad`} target="_blank">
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
            <button type="button" className="enlace max-sm:block max-sm:min-h-11" onClick={() => ir("datos")}>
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
      </main>
    </>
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
