import type { Metadata } from "next";
import Link from "next/link";
import { DateTime } from "luxon";
import { accionGoogle } from "@/app/entrar/acciones";
import { Barra } from "@/componentes/barra";
import { BotonGoogle } from "@/componentes/boton-google";
import { SoloNavegador } from "@/componentes/solo-navegador";
import { Muestra } from "@/componentes/muestra";
import { CambiarTema } from "@/componentes/tema";
import { SERVICIO } from "@/dominio/servicio";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: `${SERVICIO}: reservas para productores musicales`,
  description: "Una página donde tus artistas ven tus huecos y te piden hora de estudio. Tú decides a quién aceptas.",
  openGraph: { siteName: SERVICIO, locale: "es_ES", type: "website", url: "/" },
  twitter: { card: "summary_large_image" },
};

/** Cinco días de trabajo seguidos, desde el próximo lunes. */
const semana = () => {
  const lunes = DateTime.now().setZone("Europe/Madrid").startOf("week").plus({ weeks: 1 });
  return Array.from({ length: 5 }, (_, i) => lunes.plus({ days: i }).toISODate()!);
};

/** Para productores. Google la lee para verificar la aplicación: tiene que contar qué hace y para qué pide el calendario. */
export default function Inicio() {
  return (
    <>
      <Barra estudio={SERVICIO}>
        <span className="max-sm:hidden">
          <CambiarTema corto />
        </span>
        <Link href="/panel" prefetch={false}>Entrar</Link>
      </Barra>
      <main>
        <div className="servicio">
          <div className="servicio-texto">
            <h1>Reservas para productores musicales</h1>
            <p>
              Tus artistas ven tus huecos y te piden hora desde un enlace. Tú aceptas o no, y la sesión se apunta en tu
              Google Calendar.
            </p>
            <SoloNavegador><BotonGoogle accion={accionGoogle.bind(null, "/panel")} /></SoloNavegador>
            <p className="text-tenue">Beta cerrada: para abrir un estudio hace falta una invitación.</p>
          </div>
          <Muestra fechas={semana()} />
        </div>

        <ol className="servicio-pasos">
          <li>
            <h2>Pones tu enlace en Instagram</h2>
            <p>Quien te escribe para grabar ve qué horas tienes libres, sin registrarse y sin preguntarte.</p>
          </li>
          <li>
            <h2>Te llega la solicitud</h2>
            <p>Con su Instagram, lo que quiere hacer y si ya ha venido antes. La aceptas, propones otra hora o la rechazas.</p>
          </li>
          <li>
            <h2>Se encarga de lo demás</h2>
            <p>Le confirma por email, le recuerda la sesión y te guarda la hora para que nadie más la pida.</p>
          </li>
        </ol>

        <section className="servicio-google">
          <h2>Qué usa de tu cuenta de Google</h2>
          <ul>
            <li>
              <strong>Tu email,</strong> para saber quién eres al entrar.
            </li>
            <li>
              <strong>A qué horas estás ocupado,</strong> para no ofrecerlas. No puede ver qué tienes, con quién ni dónde.
            </li>
            <li>
              <strong>Un calendario nuevo, «Sesiones»,</strong> que crea para apuntar tus reservas. Es el único que puede
              cambiar.
            </li>
          </ul>
          <p>
            Lo quitas cuando quieras.{" "}
            <Link className="enlace" href="/privacidad">
              Todo sobre la privacidad
            </Link>
          </p>
        </section>
      </main>
      <footer className="pie">
        <p className="flex min-h-11 items-center">{SERVICIO}</p>
        <p className="flex flex-wrap gap-x-6">
          <Link href="/privacidad">Privacidad</Link>
          <Link href="/condiciones">Condiciones</Link>
          <span className="sm:hidden">
            <CambiarTema />
          </span>
        </p>
      </footer>
    </>
  );
}
