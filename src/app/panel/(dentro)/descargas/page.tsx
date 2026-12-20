import type { Metadata } from "next";
import Link from "next/link";
import { fechaCorta, hora } from "@/dominio/formato";
import { enlaceChat } from "@/servicios/avisos";
import { leerAjustes } from "@/servicios/contexto";
import { leerDescargas, MAX_EN_PANEL } from "@/servicios/descargas";
import { paginaDelProductor } from "@/servicios/sesion-web";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Descargas" };

/** Quién ha descargado sus beats, de lo más reciente a lo más antiguo. */
export default async function Descargas() {
  const ctx = await paginaDelProductor("/panel/descargas");
  const [a, lista] = await Promise.all([leerAjustes(ctx), leerDescargas(ctx)]);
  const z = a.reglas.zona;
  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <h1>Descargas de tus beats</h1>
        {!a.beatsDescargas ? (
          <p>
            Ahora nadie puede descargarlos. Actívalo en{" "}
            <Link href="/panel/ajustes#pagina" className="enlace">
              Ajustes
            </Link>
            .
          </p>
        ) : (
          <p className="text-tenue">Los días que haya descargas nuevas te llega un resumen por email a las 20:00.</p>
        )}
      </div>
      {lista.length === 0 ? (
        <p>Todavía no hay ninguna. Aparecerán aquí con el nombre de quien descargue cada beat.</p>
      ) : (
        <ul className="descargas">
          {lista.map((d) => (
            <li key={d.id}>
              <p className="descargas-beat">
                <strong className="font-semibold">{d.titulo}</strong>
                <span className="text-tenue">
                  {fechaCorta(d.en, z)}, {hora(d.en, z)}
                </span>
              </p>
              <p className="descargas-quien">
                <a className="enlace" href={enlaceChat(d.instagram)} target="_blank" rel="noreferrer">
                  @{d.instagram}
                </a>
                <span>{d.nombre}</span>
                <span className="break-all text-tenue">{d.email}</span>
              </p>
            </li>
          ))}
        </ul>
      )}
      {lista.length === MAX_EN_PANEL && (
        <p className="text-tenue">Se ven las {MAX_EN_PANEL} últimas. Están todas en Ajustes, al descargar tus datos.</p>
      )}
    </div>
  );
}
