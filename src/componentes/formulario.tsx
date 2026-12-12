"use client";

import { startTransition, useActionState } from "react";

export type Respuesta = { error?: string; hecho?: string } | null;
export type AccionFormulario = (previa: Respuesta, datos: FormData) => Promise<Respuesta>;

/** Formulario que muestra el error o el resultado junto al botón y evita el doble envío. */
export function Formulario({
  accion,
  boton,
  enviando = "Un momento…",
  clase = "boton",
  children,
}: {
  accion: AccionFormulario;
  boton: string;
  enviando?: string;
  clase?: string;
  children?: React.ReactNode;
}) {
  const [respuesta, enviar, pendiente] = useActionState(accion, null);
  return (
    <form
      action={enviar}
      // React vacía el formulario al terminar: enviándolo así, un error no borra lo escrito.
      onSubmit={(e) => {
        e.preventDefault();
        const datos = new FormData(e.currentTarget);
        startTransition(() => enviar(datos));
      }}
      className="grid gap-4"
    >
      {children}
      <button className={`${clase} w-full sm:w-fit`} disabled={pendiente}>
        {pendiente ? enviando : boton}
      </button>
      <Mensaje respuesta={respuesta} />
    </form>
  );
}

export function Mensaje({ respuesta }: { respuesta: Respuesta }) {
  return (
    <div aria-live="polite" className="empty:-mt-4">
      {respuesta?.error && <p className="border-l-4 border-rec pl-3 font-medium text-rec">{respuesta.error}</p>}
      {respuesta?.hecho && <p className="border-l-4 border-firme pl-3 font-medium text-firme">{respuesta.hecho}</p>}
    </div>
  );
}

/** Acción que pide confirmación: primero explica qué pasará. */
export function Desplegable({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <details className="group border-t border-linea">
      <summary className="flex min-h-12 items-center justify-between gap-3 py-2 font-semibold">
        {titulo}
        <span aria-hidden="true" className="text-xl leading-none group-open:rotate-45">
          +
        </span>
      </summary>
      <div className="grid gap-4 pb-5">{children}</div>
    </details>
  );
}
