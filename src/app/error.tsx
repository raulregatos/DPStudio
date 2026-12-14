"use client";

export default function Fallo({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto grid max-w-2xl gap-5 px-4 py-14">
      <h1>La página no se ha podido cargar</h1>
      <p>No se ha guardado ni perdido nada. Vuelve a intentarlo en un momento.</p>
      <p>Si sigue igual y querías pedir hora, escribe al estudio por Instagram.</p>
      <button className="boton w-fit" onClick={reset}>
        Volver a intentarlo
      </button>
    </main>
  );
}
