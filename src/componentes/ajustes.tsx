"use client";

import { startTransition, useActionState, useState } from "react";
import type { Horario } from "@/dominio/tipos";
import { Mensaje, type AccionFormulario, type Respuesta } from "./formulario";

/** Un solo formulario para todo. El botón de guardar aparece al tocar algo y se queda a la vista. */
export function FormularioAjustes({ accion, children }: { accion: AccionFormulario; children: React.ReactNode }) {
  const [cambios, setCambios] = useState(false);
  const [respuesta, enviar, pendiente] = useActionState(async (previa: Respuesta, d: FormData) => {
    const r = await accion(previa, d);
    if (!r?.error) setCambios(false);
    return r;
  }, null);
  return (
    <form
      className="ajustes"
      noValidate
      onInput={() => setCambios(true)}
      // Quitar una sesión o la foto también cuenta.
      onClick={(e) => (e.target as Element).closest("[data-cambia]") && setCambios(true)}
      action={enviar}
      onSubmit={(e) => {
        e.preventDefault();
        const datos = new FormData(e.currentTarget);
        startTransition(() => enviar(datos));
      }}
    >
      {children}
      <div className="ajustes-guardar" data-visible={cambios || respuesta ? "" : undefined}>
        <div aria-live="polite" className="font-medium">
          {!pendiente && respuesta?.error}
          {!pendiente && !cambios && respuesta?.hecho}
        </div>
        {(cambios || pendiente) && (
          <button className="boton" disabled={pendiente}>
            {pendiente ? "Guardando…" : "Guardar cambios"}
          </button>
        )}
      </div>
    </form>
  );
}

export interface Sesion {
  id: string;
  nombre: string;
  forma: "hora" | "bloque";
  /** Por hora, el precio de la hora; por bloque, el de cada hora de más. */
  precio: string;
  horas: string;
  bloque: string;
  /** Lo que se le puede añadir, como mezcla y máster. */
  extras: ExtraFila[];
}
export interface ExtraFila {
  id: string;
  nombre: string;
  precio: string;
}
const SESION_VACIA = { nombre: "", forma: "hora", precio: "", horas: "2", bloque: "", extras: [] } satisfies Omit<Sesion, "id">;

/**
 * Cada sesión cobra por hora o por bloque («las primeras 2 h por 50 €, y cada hora más 15 €»). Todas las filas mandan
 * todos sus campos, también los que no se ven: así el servidor los lee a la par.
 */
export function Sesiones({ iniciales }: { iniciales: Sesion[] }) {
  const [filas, setFilas] = useState(iniciales);
  const cambiar = (id: string, forma: Sesion["forma"]) => setFilas(filas.map((f) => (f.id === id ? { ...f, forma } : f)));
  return (
    <div className="grid gap-4">
      {/* Dice que esta página trae los extras de cada sesión: sin él, guardar no los toca. */}
      <input type="hidden" name="extras_por_sesion" value="1" />
      {filas.map((s) => {
        const bloque = s.forma === "bloque";
        return (
          <div key={s.id} className="sesion" role="group" aria-label={s.nombre || "Sesión nueva"}>
            <input type="hidden" name="sesion_id" value={s.id} />
            <div className="sesion-nombre">
              <input className="campo" name="sesion_nombre" aria-label="Nombre de la sesión" placeholder="Grabación" maxLength={60} defaultValue={s.nombre} />
              <button
                type="button"
                data-cambia
                className="boton-icono"
                aria-label={`Quitar ${s.nombre || "esta sesión"}`}
                onClick={() => setFilas(filas.filter((x) => x.id !== s.id))}
              >
                ×
              </button>
            </div>
            <div className="sesion-tarifa">
              <select
                className="campo w-auto"
                name="sesion_forma"
                aria-label="Cómo cobras"
                value={s.forma}
                onChange={(e) => cambiar(s.id, e.target.value as Sesion["forma"])}
              >
                <option value="hora">Por hora</option>
                <option value="bloque">Por bloque</option>
              </select>
              <div className="sesion-precios">
                <label className="grid gap-1" hidden={!bloque}>
                  <span className="text-sm text-tenue">Horas</span>
                  <input className="campo tabular-nums" name="sesion_horas" aria-label="Horas del bloque" inputMode="numeric" defaultValue={s.horas} />
                </label>
                <label className="grid gap-1" hidden={!bloque}>
                  <span className="text-sm text-tenue">Precio, €</span>
                  <input className="campo tabular-nums" name="sesion_bloque" aria-label="Precio del bloque en euros" inputMode="decimal" defaultValue={s.bloque} />
                </label>
                <label className="grid gap-1">
                  <span className="text-sm text-tenue">{bloque ? "Hora más, €" : "€ la hora"}</span>
                  <input
                    className="campo tabular-nums"
                    name="sesion_precio"
                    aria-label={bloque ? "Euros por cada hora de más" : "Euros por hora"}
                    inputMode="decimal"
                    defaultValue={s.precio}
                  />
                </label>
              </div>
            </div>
            <Extras sesion={s.id} iniciales={s.extras} />
          </div>
        );
      })}
      <button
        type="button"
        className="enlace min-h-11 w-fit"
        onClick={() => setFilas([...filas, { id: crypto.randomUUID(), ...SESION_VACIA }])}
      >
        {filas.length > 0 ? "Añadir otra sesión" : "Añadir una sesión"}
      </button>
    </div>
  );
}

/** Lo que se puede añadir a una sesión al pedirla. Cada fila dice de cuál es. */
function Extras({ sesion, iniciales }: { sesion: string; iniciales: ExtraFila[] }) {
  const [filas, setFilas] = useState(iniciales);
  return (
    <div className="sesion-extras">
      {filas.length > 0 && (
        <div className="sesiones-fila text-sm text-tenue" aria-hidden="true">
          <span>Se puede añadir</span>
          <span>Precio, €</span>
        </div>
      )}
      {filas.map((e) => (
        <div key={e.id} className="sesiones-fila">
          <input type="hidden" name="extra_id" value={e.id} />
          <input type="hidden" name="extra_sesion" value={sesion} />
          <input className="campo" name="extra_nombre" aria-label="Nombre del servicio" placeholder="Mezcla y máster" maxLength={60} defaultValue={e.nombre} />
          <input className="campo tabular-nums" name="extra_precio" aria-label="Precio del servicio en euros" inputMode="decimal" defaultValue={e.precio} />
          <button
            type="button"
            data-cambia
            className="boton-icono"
            aria-label={`Quitar ${e.nombre || "este servicio"}`}
            onClick={() => setFilas(filas.filter((x) => x.id !== e.id))}
          >
            ×
          </button>
        </div>
      ))}
      <button
        type="button"
        className="enlace min-h-11 w-fit"
        onClick={() => setFilas([...filas, { id: crypto.randomUUID(), nombre: "", precio: "" }])}
      >
        {filas.length > 0 ? "Añadir otro servicio" : "Añadir un servicio"}
      </button>
    </div>
  );
}

const DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
const HORAS = Array.from({ length: 49 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);

/** Los días que abre y un horario para todos. Las horas por día solo salen si las pide. */
export function HorarioSemanal({ horario }: { horario: Horario }) {
  const franjas = (["1", "2", "3", "4", "5", "6", "7"] as const).map((c) => horario[c]);
  const primera = franjas.find((f) => f !== null) ?? { desde: "11:00", hasta: "21:00" };
  const [abre, setAbre] = useState(franjas.map((f) => f !== null));
  const [distintas, setDistintas] = useState(franjas.some((f) => f && (f.desde !== primera.desde || f.hasta !== primera.hasta)));
  return (
    <div className="grid gap-4">
      <fieldset>
        <legend className="sr-only">Días que abres</legend>
        <div className="dias">
          {DIAS.map((dia, i) => (
            <label key={dia}>
              <input
                type="checkbox"
                className="sr-only"
                name={`abre${i + 1}`}
                aria-label={dia}
                checked={abre[i]}
                onChange={(e) => setAbre(abre.map((a, j) => (j === i ? e.target.checked : a)))}
              />
              <span aria-hidden="true">{dia.slice(0, 3)}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {distintas ? (
        <div className="grid gap-2">
          {DIAS.map(
            (dia, i) =>
              abre[i] && (
                <div key={dia} className="grid grid-cols-[6rem_1fr] items-center gap-2">
                  <span>{dia}</span>
                  <Franja nombre={String(i + 1)} etiqueta={dia} valor={franjas[i] ?? primera} />
                </div>
              ),
          )}
        </div>
      ) : (
        <Franja nombre="" etiqueta="Horario" valor={primera} />
      )}
      <label className="flex min-h-11 w-fit items-center gap-2">
        <input type="checkbox" name="distintas" className="size-5" checked={distintas} onChange={(e) => setDistintas(e.target.checked)} />
        Horas distintas según el día
      </label>
    </div>
  );
}

function Franja({ nombre, etiqueta, valor }: { nombre: string; etiqueta: string; valor: { desde: string; hasta: string } }) {
  const hora = (campo: "desde" | "hasta", horas: string[], texto: string) => (
    <select className="campo !w-auto" name={`${campo}${nombre}`} aria-label={`${etiqueta}, ${texto}`} defaultValue={valor[campo]}>
      {horas.map((h) => (
        <option key={h}>{h}</option>
      ))}
    </select>
  );
  return (
    <div className="flex items-center gap-2">
      {hora("desde", HORAS.slice(0, -1), "apertura")} a {hora("hasta", HORAS.slice(1), "cierre")}
    </div>
  );
}

/** Al decir que no, sus campos desaparecen. */
export function Senal({ activa, children }: { activa: boolean; children: React.ReactNode }) {
  const [si, setSi] = useState(activa);
  return (
    <>
      <label className="flex min-h-11 w-fit items-center gap-2">
        <input type="checkbox" name="usa_senal" className="size-5" checked={si} onChange={(e) => setSi(e.target.checked)} />
        A veces pido una señal para confirmar
      </label>
      {si && children}
    </>
  );
}

type Paso = (d: FormData) => Promise<Respuesta>;
/** En dos pasos: el email nuevo no vale hasta escribir el código que le llega. */
export function CambiarEmail({ pedir, cambiar }: { pedir: Paso; cambiar: Paso }) {
  const [email, setEmail] = useState("");
  const [enviado, setEnviado] = useState(false);
  const [respuesta, enviar, pendiente] = useActionState(async (_: Respuesta, d: FormData) => {
    const r = await (enviado ? cambiar : pedir)(d);
    if (!r?.error) {
      setEnviado(!enviado);
      if (enviado) setEmail("");
    }
    return r;
  }, null);
  return (
    <form
      className="grid gap-4"
      action={enviar}
      onSubmit={(e) => {
        e.preventDefault();
        const datos = new FormData(e.currentTarget);
        startTransition(() => enviar(datos));
      }}
    >
      <label className="grid gap-1.5">
        <span className="font-semibold">Email nuevo</span>
        <input className="campo" type="email" name="email" required readOnly={enviado} value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      {enviado && (
        <label className="grid gap-1.5">
          <span className="font-semibold">Código que ha llegado a ese email</span>
          <input
            className="campo max-w-48 text-2xl tracking-[0.2em] tabular-nums"
            name="codigo"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            required
          />
        </label>
      )}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <button className="boton boton-claro w-full sm:w-fit" disabled={pendiente}>
          {pendiente ? "Un momento…" : enviado ? "Cambiar el email" : "Enviar código"}
        </button>
        {enviado && (
          <button type="button" className="enlace min-h-11" onClick={() => setEnviado(false)}>
            Corregir el email
          </button>
        )}
      </div>
      <Mensaje respuesta={respuesta} />
    </form>
  );
}
