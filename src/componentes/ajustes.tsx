"use client";

import { startTransition, useActionState, useId, useRef, useState } from "react";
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

interface Sesion {
  id: string;
  nombre: string;
  precio: string;
}
/** Cada fila nueva nace ya con su id: guardar dos veces no la duplica. */
export function Sesiones({ iniciales }: { iniciales: Sesion[] }) {
  const [filas, setFilas] = useState(iniciales);
  return (
    <div className="grid gap-3">
      {filas.length > 0 && (
        <div className="sesiones-fila text-tenue" aria-hidden="true">
          <span>Nombre</span>
          <span>€ por hora</span>
        </div>
      )}
      {filas.map((s) => (
        <div key={s.id} className="sesiones-fila" role="group" aria-label={s.nombre || "Sesión nueva"}>
          <input type="hidden" name="sesion_id" value={s.id} />
          <input className="campo" name="sesion_nombre" aria-label="Nombre de la sesión" maxLength={60} defaultValue={s.nombre} />
          <input className="campo tabular-nums" name="sesion_precio" aria-label="Euros por hora" inputMode="decimal" defaultValue={s.precio} />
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
      ))}
      <button
        type="button"
        className="enlace min-h-11 w-fit"
        onClick={() => setFilas([...filas, { id: crypto.randomUUID(), nombre: "", precio: "" }])}
      >
        {filas.length > 0 ? "Añadir otra sesión" : "Añadir una sesión"}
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

const LADO = 1600;
const PESO = 850_000;

/** Reduce la foto en el propio móvil: se sube poco y la página del cliente carga rápido. */
async function reducir(archivo: File): Promise<{ foto: Blob; ancho: number; alto: number }> {
  const original = await createImageBitmap(archivo);
  for (let lado = LADO, calidad = 0.82; lado > 400; lado *= 0.8, calidad = 0.72) {
    const escala = Math.min(1, lado / Math.max(original.width, original.height));
    const lienzo = document.createElement("canvas");
    lienzo.width = Math.round(original.width * escala);
    lienzo.height = Math.round(original.height * escala);
    const c = lienzo.getContext("2d")!;
    c.fillStyle = "#fff"; // JPEG no tiene transparencia.
    c.fillRect(0, 0, lienzo.width, lienzo.height);
    c.drawImage(original, 0, 0, lienzo.width, lienzo.height);
    const foto = await new Promise<Blob | null>((ok) => lienzo.toBlob(ok, "image/jpeg", calidad));
    if (foto && foto.size <= PESO) return { foto, ancho: lienzo.width, alto: lienzo.height };
  }
  throw new Error("No se ha podido reducir.");
}

export function Foto({ actual }: { actual: string | null }) {
  const [vista, setVista] = useState(actual);
  const [medida, setMedida] = useState<{ ancho: number; alto: number } | null>(null);
  const [error, setError] = useState("");
  const reducida = useRef<HTMLInputElement>(null);
  const id = useId();

  const elegir = async (archivo: File | undefined) => {
    if (!archivo) return;
    setError("");
    try {
      const { foto, ancho, alto } = await reducir(archivo);
      const d = new DataTransfer();
      d.items.add(new File([foto], "foto.jpg", { type: "image/jpeg" }));
      reducida.current!.files = d.files;
      setMedida({ ancho, alto });
      setVista(URL.createObjectURL(foto));
    } catch {
      setError("No se ha podido abrir esa foto. Prueba con otra en JPG o PNG.");
    }
  };
  const quitar = () => {
    reducida.current!.value = "";
    setVista(null);
    setMedida(null);
  };

  return (
    <div className="grid justify-items-start gap-2">
      <span className="font-semibold">Foto de portada (opcional)</span>
      {vista && (
        // eslint-disable-next-line @next/next/no-img-element -- ya viene reducida, o es la que se acaba de elegir
        <img src={vista} alt="La foto que ven tus clientes" className="h-40 max-w-full object-cover" />
      )}
      <input ref={reducida} type="file" name="foto" className="hidden" tabIndex={-1} aria-hidden="true" />
      <input type="hidden" name="foto_ancho" value={medida?.ancho ?? ""} />
      <input type="hidden" name="foto_alto" value={medida?.alto ?? ""} />
      {!vista && <input type="hidden" name="sin_foto" value="1" />}
      <div className="flex flex-wrap gap-x-6">
        <label htmlFor={id} className="enlace flex min-h-11 cursor-pointer items-center has-focus-visible:outline-2">
          {vista ? "Cambiar la foto" : "Elegir una foto"}
          <input id={id} type="file" accept="image/*" className="sr-only" onChange={(e) => elegir(e.target.files?.[0])} />
        </label>
        {vista && (
          <button type="button" data-cambia className="enlace min-h-11" onClick={quitar}>
            Quitar la foto
          </button>
        )}
      </div>
      <div aria-live="polite">{error && <p className="aviso">{error}</p>}</div>
    </div>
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
