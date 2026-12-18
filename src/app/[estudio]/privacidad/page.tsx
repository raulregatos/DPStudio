import type { Metadata } from "next";
import Link from "next/link";
import { Barra, IrAReservar } from "@/componentes/barra";
import { SERVICIO } from "@/dominio/servicio";
import { esBeta, esPrototipo } from "@/servicios/contexto";
import { paginaDelEstudio } from "@/servicios/pagina";
import { tieneBeats } from "@/servicios/beats";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Privacidad" };

/** Para los clientes de un estudio. La del servicio, para productores, está en /privacidad. */
export default async function PrivacidadDelEstudio({ params }: { params: Promise<{ estudio: string }> }) {
  const { a } = await paginaDelEstudio(params, "/privacidad");
  return (
    <>
      <Barra estudio={a.estudio} href={`/${a.slug}`} izquierda={<IrAReservar slug={a.slug} />} />
      <main className="pagina grid content-start gap-5">
        <h1>Qué hacemos con tus datos</h1>
        {esPrototipo() && <p className="aviso">Esto es una prueba con gente de confianza.</p>}
        <p>
          El responsable es {a.estudio}. Guarda tu nombre, tu usuario de Instagram, tu email y lo que cuentes de tu
          proyecto para gestionar tu solicitud, avisarte y organizar la sesión. Lo hace porque tú se lo pides al enviar
          la solicitud.
        </p>
        <p>
          También guarda si viniste a las sesiones o las cancelaste tarde, por su interés en organizar bien su agenda.{" "}
          {a.productor || a.estudio} lo ve cuando haces otra solicitud. Otros estudios que usan esta web no ven nada de
          esto. Puedes oponerte a que lo guarde.
        </p>
        <p>Si tienes menos de 14 años, la solicitud la tiene que enviar tu madre, padre o tutor.</p>
        <p>
          {a.estudio} usa {SERVICIO} para recibir las solicitudes.
          {esBeta() &&
            " La web está en Render y los datos en Supabase, en servidores de Alemania. Cloudflare protege la web, y los emails y el calendario pasan por Google."}
          {tieneBeats(a) && " Los beats se escuchan desde Google Drive."}{" "}
          <Link className="enlace" href="/privacidad">
            Más sobre {SERVICIO}
          </Link>
        </p>
        <p>
          Se borra todo a los {a.reglas.conservacionMeses} meses de tu última sesión. Puedes pedir antes una copia, una
          corrección o el borrado, oponerte a un uso o pedir que se limite, escribiendo a{" "}
          <span className="break-all">{a.emailProductor}</span>. Si crees que no se tratan bien tus datos, puedes reclamar
          ante la{" "}
          <a className="enlace" href="https://www.aepd.es" target="_blank" rel="noreferrer">
            Agencia Española de Protección de Datos
          </a>
          .
        </p>
      </main>
    </>
  );
}
