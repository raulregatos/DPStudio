"use client";

import { useState, useSyncExternalStore } from "react";

const nunca = () => () => {};

export function CopiarDireccion() {
  const direccion = useSyncExternalStore(nunca, () => location.href, () => "");
  const [hecho, setHecho] = useState<boolean | null>(null);
  return (
    <>
      <button
        type="button"
        className="boton w-full sm:w-fit"
        onClick={() =>
          // Algunas aplicaciones no dejan copiar: queda la dirección a la vista.
          Promise.resolve()
            .then(() => navigator.clipboard.writeText(direccion))
            .then(() => setHecho(true), () => setHecho(false))
        }
      >
        Copiar la dirección
      </button>
      <p aria-live="polite" className="empty:hidden">
        {hecho === true && "Copiada. Pégala en Safari o Chrome."}
        {hecho === false && "No se ha podido copiar. Mantén pulsada la dirección de abajo para copiarla."}
      </p>
      <p className="border border-linea p-4 break-all select-all">{direccion}</p>
    </>
  );
}
