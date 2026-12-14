"use client";

import { startTransition, useActionState, useRef } from "react";
import type { Invitada } from "@/app/admin/acciones";
import { Mensaje } from "./formulario";

export function Invitar({ accion }: { accion: (previa: Invitada, datos: FormData) => Promise<Invitada> }) {
  const formulario = useRef<HTMLFormElement>(null);
  const [respuesta, enviar, pendiente] = useActionState(async (previa: Invitada, datos: FormData) => {
    const r = await accion(previa, datos);
    if (r?.enlace) formulario.current?.reset();
    return r;
  }, null);
  return (
    <div className="grid gap-4">
      <form
        ref={formulario}
        className="grid gap-4"
        action={enviar}
        onSubmit={(e) => {
          e.preventDefault();
          const datos = new FormData(e.currentTarget);
          startTransition(() => enviar(datos));
        }}
      >
        <label className="grid gap-1.5">
          <span className="font-semibold">Para quién es</span>
          <input className="campo" name="nota" maxLength={100} required />
          <span className="text-base text-tenue">Solo lo ves tú.</span>
        </label>
        <button className="boton w-full sm:w-fit" disabled={pendiente}>
          {pendiente ? "Creando…" : "Crear invitación"}
        </button>
      </form>
      <Mensaje respuesta={respuesta?.error ? respuesta : null} />
      {respuesta?.enlace && (
        <div className="grid gap-2" role="status">
          <p>
            Envía este enlace a <strong>{respuesta.nota}</strong>. Vale una vez y no se vuelve a enseñar.
          </p>
          <p className="border border-linea p-4 break-all select-all">{respuesta.enlace}</p>
        </div>
      )}
    </div>
  );
}

/** Para dejar un estudio en manos de otra persona. No cambia nada hasta que ella lo acepta. */
export function Traspasar({ accion }: { accion: () => Promise<Invitada> }) {
  const [respuesta, crear, pendiente] = useActionState(accion, null);
  return (
    <form action={crear} className="grid gap-4">
      <p className="max-w-[65ch]">
        Crea un enlace para quien se lo queda. Al abrirlo y entrar con su Google, el estudio pasa a su cuenta con la
        página, los ajustes y las reservas. <strong>La cuenta de ahora deja de entrar</strong>, y tendrá que conectar su
        calendario para volver a recibir solicitudes.
      </p>
      <button className="boton boton-claro w-full sm:w-fit" disabled={pendiente}>
        {pendiente ? "Creando…" : "Crear enlace de traspaso"}
      </button>
      <Mensaje respuesta={respuesta?.error ? respuesta : null} />
      {respuesta?.enlace && (
        <div className="grid gap-2" role="status">
          <p>Envíaselo solo a esa persona: quien lo abra se queda con el estudio. Vale una vez y no se vuelve a enseñar.</p>
          <p className="border border-linea p-4 break-all select-all">{respuesta.enlace}</p>
        </div>
      )}
    </form>
  );
}
