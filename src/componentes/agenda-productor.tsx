"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, startTransition, use, useActionState, useEffect, useId, useRef, useState } from "react";
import { reloj, type DiaCal } from "@/dominio/semana";
import { Mensaje, type AccionFormulario, type Respuesta } from "./formulario";
import { Cabeceras, Columnas, Tira, useTira, type Escala } from "./rejilla";

/** Lo que llega del servidor para dibujar un bloque. Sin `reserva`, es un evento suyo: se ve, pero no se abre. */
export interface Bloque {
  id: string;
  reserva: boolean;
  fecha: string;
  desde: number;
  hasta: number;
  nivel: number;
  titulo: string;
  detalle: string;
  aspecto: "pendiente" | "firme" | "propio";
}

const Panel = createContext<{
  abierta: string | null;
  alternar: (id: string) => void;
  avisar: (texto: string) => void;
} | null>(null);

const suave = (): ScrollBehavior => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth");

/** Calendario y lista comparten qué reserva está abierta: se elige en cualquiera de los dos. */
export function AgendaProductor({
  dias, escala, bloques, aviso, pendientes, resto,
}: {
  dias: DiaCal[];
  escala: Escala;
  bloques: Bloque[];
  aviso: React.ReactNode;
  pendientes: React.ReactNode;
  resto: React.ReactNode;
}) {
  const [abierta, setAbierta] = useState<string | null>(null);
  const [hecho, setHecho] = useState("");
  const router = useRouter();

  // El panel se queda abierto en una pestaña: al volver, se pone al día.
  useEffect(() => {
    const alVolver = () => document.visibilityState === "visible" && router.refresh();
    document.addEventListener("visibilitychange", alVolver);
    return () => document.removeEventListener("visibilitychange", alVolver);
  }, [router]);

  const desdeCalendario = (id: string) => {
    setAbierta(id);
    setHecho("");
    requestAnimationFrame(() => {
      const ficha = document.getElementById(`reserva-${id}`);
      ficha?.closest("details")?.setAttribute("open", "");
      ficha?.scrollIntoView({ block: "nearest", behavior: suave() });
      ficha?.querySelector("button")?.focus({ preventScroll: true });
    });
  };

  return (
    <Panel
      value={{
        abierta,
        alternar: (id) => {
          setAbierta((a) => (a === id ? null : id));
          setHecho("");
        },
        avisar: setHecho,
      }}
    >
      <div className="agenda">
        <div className="agenda-pendientes">
          <div aria-live="polite" className="empty:sr-only">
            {hecho && <p className="agenda-hecho">{hecho}</p>}
          </div>
          {pendientes}
        </div>
        <div className="agenda-calendario">
          {aviso}
          <Semana dias={dias} escala={escala} bloques={bloques} abierta={abierta} abrir={desdeCalendario} />
        </div>
        <div className="agenda-resto">{resto}</div>
      </div>
    </Panel>
  );
}

function Semana({
  dias, escala, bloques, abierta, abrir,
}: { dias: DiaCal[]; escala: Escala; bloques: Bloque[]; abierta: string | null; abrir: (id: string) => void }) {
  const tira = useRef<HTMLDivElement>(null);
  const zona = useRef<HTMLDivElement>(null);
  const { medida, enseñarDia, alDesplazar, fechas } = useTira(dias, escala, tira, zona);

  // Al abrir una reserva en la lista, el calendario enseña su día.
  const fecha = bloques.find((b) => b.id === abierta)?.fecha;
  useEffect(() => {
    if (fecha) enseñarDia(dias.findIndex((d) => d.fecha === fecha));
    // Solo al abrir otra: si él pasa de día, se queda donde está.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierta, medida === null]);

  const alto = escala.hasta - escala.desde;
  return (
    <div className="cal" style={{ "--filas": alto / 60 } as React.CSSProperties}>
      <div className="agenda-mandos">
        <ul className="agenda-leyenda" aria-hidden="true">
          <li><i className="tuya" />Confirmada</li>
          <li><i className="pendiente" />Pendiente</li>
          <li><i className="propio" />Tu calendario</li>
        </ul>
        {fechas}
      </div>
      <Tira ref={tira} dias={dias} escala={escala} aria-label="Calendario" onScroll={alDesplazar}>
        <div className="cal-cuerpo">
          <Cabeceras dias={dias} />
          <div ref={zona} className="cal-zona">
            <Columnas dias={dias} {...escala} />
            {bloques.map((b) => {
              const col = dias.findIndex((d) => d.fecha === b.fecha);
              const sitio = {
                left: `calc(var(--ancho) * ${col + b.nivel * 0.2} + 1px)`,
                width: `calc(var(--ancho) * ${1 - b.nivel * 0.2} - 1px)`,
                top: `${((b.desde - escala.desde) / alto) * 100}%`,
                height: `${((b.hasta - b.desde) / alto) * 100}%`,
              };
              const texto = (
                <>
                  <strong>{b.titulo}</strong>
                  <span>
                    {reloj(b.desde)} – {reloj(b.hasta)}
                  </span>
                  {b.detalle && <span>{b.detalle}</span>}
                </>
              );
              const comun = { className: "agenda-bloque", "data-aspecto": b.aspecto, style: sitio };
              return b.reserva ? (
                <button
                  key={`${b.id}${b.fecha}`}
                  type="button"
                  {...comun}
                  aria-label={`${b.titulo}, día ${Number(b.fecha.slice(8))}, de ${reloj(b.desde)} a ${reloj(b.hasta)}${b.aspecto === "pendiente" ? ", pendiente" : ""}. Ver detalles`}
                  aria-pressed={abierta === b.id}
                  onClick={() => abrir(b.id)}
                >
                  {texto}
                </button>
              ) : (
                <div key={`${b.id}${b.fecha}`} {...comun}>
                  {texto}
                </div>
              );
            })}
          </div>
        </div>
      </Tira>
    </div>
  );
}

/** Una línea de la lista. Al pulsarla se despliega lo demás, ya cargado. */
export function FilaReserva({
  id, resumen, accion, children,
}: { id: string; resumen: React.ReactNode; accion?: React.ReactNode; children: React.ReactNode }) {
  const { abierta, alternar } = use(Panel)!;
  const detalle = useId();
  const si = abierta === id;
  return (
    <li id={`reserva-${id}`} className="agenda-fila" data-abierta={si ? "" : undefined}>
      <button type="button" className="agenda-resumen" aria-expanded={si} aria-controls={detalle} onClick={() => alternar(id)}>
        {resumen}
        <span aria-hidden="true" className="agenda-mas">
          +
        </span>
      </button>
      {accion}
      <div id={detalle} hidden={!si} className="agenda-detalle">
        {children}
        <Link href={`/panel/reservas/${id}`} className="enlace inline-flex min-h-11 w-fit items-center">
          Ver todo lo que ha pasado
        </Link>
      </div>
    </li>
  );
}

/** Responde sin abrir la solicitud. Al aceptarla cambia de sitio, así que el resultado se dice arriba de la lista. */
export function RespuestaRapida({
  accion, boton, visto, hecho,
}: { accion: AccionFormulario; boton: string; visto: boolean; hecho: string }) {
  const { avisar } = use(Panel)!;
  const [respuesta, enviar, pendiente] = useActionState(async (_: Respuesta, d: FormData) => {
    const r = await accion(null, d);
    if (!r?.error) avisar(hecho);
    return r;
  }, null);
  return (
    <form
      className="agenda-accion"
      action={enviar}
      onSubmit={(e) => {
        e.preventDefault();
        const datos = new FormData(e.currentTarget);
        avisar("");
        startTransition(() => enviar(datos));
      }}
    >
      {visto && <input type="hidden" name="visto" value="1" />}
      <button className="boton" disabled={pendiente}>
        {pendiente ? "Un momento…" : boton}
      </button>
      <Mensaje respuesta={respuesta} />
    </form>
  );
}
