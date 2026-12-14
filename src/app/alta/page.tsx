import type { Metadata } from "next";
import { Barra } from "@/componentes/barra";
import { DireccionDeEstudio } from "@/componentes/direccion-estudio";
import { Formulario } from "@/componentes/formulario";
import { SERVICIO } from "@/dominio/servicio";
import { altaEnCurso } from "@/servicios/altas";
import { crearBase } from "@/servicios/contexto";
import { leerAlta } from "@/servicios/sesion-web";
import { accionAlta } from "./acciones";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Abre tu estudio", robots: { index: false } };

export default async function Alta() {
  const base = await crearBase();
  const alta = await altaEnCurso(base, await leerAlta());
  return (
    <>
      <Barra estudio={SERVICIO} />
      <main className="pagina pagina-estrecha grid content-start gap-6">
        {alta ? (
          <>
            <h1>{alta.traspaso ? `Quédate con ${alta.traspaso}` : "Abre tu estudio"}</h1>
            <p>
              Entrarás con <strong className="break-all">{alta.email}</strong>, y ahí te llegarán los avisos.
            </p>
            <Formulario accion={accionAlta} boton={alta.traspaso ? "Quedarme con el estudio" : "Abrir mi estudio"} enviando="Un momento…">
              {!alta.traspaso && <DireccionDeEstudio dominio={new URL(base.urlBase).host} />}
              <label className="flex items-start gap-2">
                <input type="checkbox" name="acepto" className="mt-0.5 size-5 shrink-0" required />
                <span>
                  Acepto las{" "}
                  <a className="enlace" href="/condiciones" target="_blank">
                    condiciones
                  </a>
                  , que incluyen cómo se tratan los datos de mis clientes.
                </span>
              </label>
            </Formulario>
          </>
        ) : (
          <>
            <h1>Vuelve a abrir tu invitación</h1>
            <p>Ha pasado demasiado tiempo. Abre de nuevo el enlace que te enviaron y entra con Google.</p>
          </>
        )}
      </main>
    </>
  );
}
