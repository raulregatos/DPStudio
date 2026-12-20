import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { Barra } from "@/componentes/barra";
import { Reproductor } from "@/componentes/reproductor";
import { CambiarTema } from "@/componentes/tema";
import { tagDeEnlace } from "@/dominio/beats";
import { navegadorInterno } from "@/dominio/navegador";
import { enlaceChat, enlacePerfil } from "@/servicios/avisos";
import { beatsDelEstudio, plantillaDirecta, tieneBeats } from "@/servicios/beats";
import { condicionesDeDescarga, permiteDescargas, quienDescarga } from "@/servicios/descargas";
import { paginaDelEstudio } from "@/servicios/pagina";
import { leerIdentidad } from "@/servicios/sesion-web";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ estudio: string }>; searchParams: Promise<{ tag?: string | string[] }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { a } = await paginaDelEstudio(params, "/beats");
  return { title: a.enlaceTexto ? `${a.enlaceTexto} · ${a.estudio}` : `Beats de ${a.estudio}` };
}

/** Sus beats, para escucharlos y descargarlos sin salir de su página. Salen de su carpeta de Google Drive. */
export default async function Beats({ params, searchParams }: Props) {
  const { ctx, a } = await paginaDelEstudio(params, "/beats");
  if (!tieneBeats(a)) notFound();
  const { tag } = await searchParams;
  const beats = await beatsDelEstudio(ctx, a);
  const quien = a.productor || a.estudio;
  const descargas = permiteDescargas(a)
    ? {
        slug: a.slug,
        productor: quien,
        condiciones: condicionesDeDescarga(a),
        como: (await quienDescarga(ctx, await leerIdentidad()))?.instagram ?? null,
        interno: navegadorInterno((await headers()).get("user-agent") ?? ""),
      }
    : null;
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
          <h1>{a.enlaceTexto || `Beats de ${quien}`}</h1>
          <a className="boton w-full sm:w-fit" href={`/${a.slug}#reservar`}>
            Reservar una sesión
          </a>
        </div>
        {beats === null ? (
          <p className="fila text-tenue">Ahora mismo no se pueden cargar los beats. Vuelve a intentarlo en un rato.</p>
        ) : beats.length === 0 ? (
          <p className="fila text-tenue">Todavía no hay beats.</p>
        ) : (
          <Reproductor
            beats={beats}
            estudio={a.estudio}
            tagInicial={tagDeEnlace(Array.isArray(tag) ? tag[0] : tag)}
            directo={plantillaDirecta()}
            puente={`/${a.slug}/beats/audio/{id}`}
            descargas={descargas}
          />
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
