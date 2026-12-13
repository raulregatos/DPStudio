"use client";

import { COLOR_BARRA, COOKIE_TEMA } from "@/dominio/tema";

/** Cambia entre claro y oscuro y lo recuerda en este navegador. Hasta entonces manda el dispositivo. */
export function CambiarTema({ corto = false }: { corto?: boolean }) {
  const cambiar = () => {
    const raiz = document.documentElement;
    const oscuro = raiz.dataset.tema ? raiz.dataset.tema === "oscuro" : matchMedia("(prefers-color-scheme: dark)").matches;
    const tema = oscuro ? "claro" : "oscuro";
    raiz.dataset.tema = tema;
    // Con cookie, y no guardado solo en el navegador, la página ya llega del color elegido y no parpadea.
    document.cookie = `${COOKIE_TEMA}=${tema}; path=/; max-age=31536000; samesite=lax`;
    for (const m of document.querySelectorAll('meta[name="theme-color"]')) m.setAttribute("content", COLOR_BARRA[tema]);
  };
  return (
    <button type="button" onClick={cambiar}>
      <span className="tema-oscuro">{corto ? "Oscuro" : "Modo oscuro"}</span>
      <span className="tema-claro">{corto ? "Claro" : "Modo claro"}</span>
    </button>
  );
}
