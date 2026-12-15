import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Barra } from "@/componentes/barra";
import { Reproductor } from "@/componentes/reproductor";
import { CambiarTema } from "@/componentes/tema";
import { enlaceChat, enlacePerfil } from "@/servicios/avisos";
import { beatsDelEstudio, plantillaDirecta, tieneBeats } from "@/servicios/beats";
import { paginaDelEstudio } from "@/servicios/pagina";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ estudio: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { a } = await paginaDelEstudio(params, "/beats");
  return { title: `Beats de ${a.estudio}` };
}

/** Sus beats, para escucharlos sin salir de su página. Salen de su carpeta de Google Drive. */
export default async function Beats({ params }: Props) {
  const { ctx, a } = await paginaDelEstudio(params, "/beats");
  if (!tieneBeats(a)) notFound();
  const beats = await beatsDelEstudio(ctx, a);
  const quien = a.productor || a.estudio;
  return (
    <>
      <Barra estudio={a.estudio} href={`/${a.slug}`} izquierda={<a href={`/${a.slug}#reservar`}>Reservar</a>}>
        <span className="max-sm:hidden">
          <CambiarTema corto />
        </span>
        {a.instagram && (
          <a href={enlacePerfil(a.instagram)} target="_blank" rel="noreferrer">
            Instagram
          </a>
        )}
      </Barra>
      <main className="beats">
        <div className="beats-cabeza">
          <h1>Beats de {quien}</h1>
          <p>
            {beats && beats.length > 0 && <strong>{beats.length === 1 ? "1 beat" : `${beats.length} beats`}</strong>} para escuchar aquí
            mismo. Si quieres grabar sobre uno, reserva una sesión.
          </p>
          <a className="boton w-full sm:w-fit" href={`/${a.slug}#reservar`}>
            Reservar una sesión
          </a>
        </div>
        {beats === null ? (
          <p className="fila text-tenue">Ahora mismo no se pueden cargar los beats. Vuelve a intentarlo en un rato.</p>
        ) : beats.length === 0 ? (
          <p className="fila text-tenue">Todavía no hay beats.</p>
        ) : (
          <Reproductor beats={beats} estudio={a.estudio} directo={plantillaDirecta()} puente={`/${a.slug}/beats/audio/{id}`} />
        )}
      </main>
      <footer className="pie">
        <p className="flex min-h-11 items-center">© {a.estudio}</p>
        <p className="flex flex-wrap gap-x-6">
          {a.instagram && (
            <a href={enlaceChat(a.instagram)} target="_blank" rel="noreferrer">
              Contacto por Instagram
            </a>
          )}
          <a href={`/${a.slug}/privacidad`}>Privacidad</a>
          <span className="sm:hidden">
            <CambiarTema />
          </span>
        </p>
      </footer>
    </>
  );
}
