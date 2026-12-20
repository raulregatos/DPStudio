import type { Metadata } from "next";
import { leerExtras, leerPortada, leerTipos } from "@/servicios/ajustes";
import { esPrototipo } from "@/servicios/contexto";
import { paginaDelEstudio } from "@/servicios/pagina";
import { condicionesVigentes } from "@/servicios/reservas";
import { Barra } from "@/componentes/barra";
import { CambiarTema } from "@/componentes/tema";
import { enlaceChat, enlacePerfil } from "@/servicios/avisos";
import { tieneBeats } from "@/servicios/beats";
import { Solicitud } from "./solicitud";

export const dynamic = "force-dynamic";

import { SERVICIO } from "@/dominio/servicio";

type Props = { params: Promise<{ estudio: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { a } = await paginaDelEstudio(params);
  const title = `Reservar en ${a.estudio}`;
  const description = `Elige un hueco libre y pide hora en ${a.estudio}.`;
  // La imagen sale de opengraph-image.tsx, a su lado.
  return {
    title,
    description,
    alternates: { canonical: `/${a.slug}` },
    openGraph: { title, description, url: `/${a.slug}`, siteName: SERVICIO, locale: "es_ES", type: "website" },
    twitter: { card: "summary_large_image", title, description },
  };
}

/** La página del estudio para sus clientes: la que va en su bio. */
export default async function PaginaDelEstudio({ params }: Props) {
  const { ctx, a } = await paginaDelEstudio(params);
  const [tipos, extras, foto] = await Promise.all([leerTipos(ctx), leerExtras(ctx), leerPortada(ctx)]);
  const beats = tieneBeats(a) ? `/${a.slug}/beats` : null;
  const izquierda = (
    <>
      <a href="#reservar">Reservar</a>
      {/* En el móvil no cabe: la portada ya lleva a la pestaña. */}
      {beats && (
        <a href={beats} className="max-sm:hidden">
          Beats
        </a>
      )}
    </>
  );
  return (
    <>
      <Solicitud
        slug={a.slug}
        cabecera={
          <Barra estudio={a.estudio} href={`/${a.slug}`} inicio izquierda={izquierda}>
            {/* En el móvil no cabe arriba: va en el pie. */}
            <span className="max-sm:hidden">
              <CambiarTema corto />
            </span>
            {a.instagram && (
              <a href={enlacePerfil(a.instagram)} target="_blank" rel="noreferrer">
                Instagram
              </a>
            )}
          </Barra>
        }
        tipos={tipos.map(({ id, nombre, precioHora, horasIncluidas, precioBloque }) => ({
          id, nombre, precioHora, horasIncluidas, precioBloque,
          extras: extras.filter((e) => e.tipoSesionId === id).map((e) => ({ id: e.id, nombre: e.nombre, precio: e.precio })),
        }))}
        contacto={a.instagram ? enlaceChat(a.instagram) : null}
        productor={a.productor || a.estudio}
        foto={foto}
        beats={beats ? { url: beats, texto: a.enlaceTexto || "Escuchar beats" } : null}
        condiciones={condicionesVigentes(a)}
        cancelacionH={a.reglas.cancelacionGratisH}
        zona={a.reglas.zona}
        horario={a.reglas.horario}
        minimo={a.reglas.duracionMinH * 60}
        maximo={a.reglas.duracionMaxH * 60}
      />
      <footer className="pie">
        <p className="flex min-h-11 items-center">© {a.estudio}{esPrototipo() && ". Versión de prueba"}</p>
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
