import type { Metadata } from "next";
import { leerPortada, leerTipos } from "@/servicios/ajustes";
import { crearContexto, esPrueba, leerAjustes } from "@/servicios/contexto";
import { condicionesVigentes } from "@/servicios/reservas";
import { Barra } from "@/componentes/barra";
import { CambiarTema } from "@/componentes/tema";
import { enlaceChat, enlacePerfil } from "@/servicios/avisos";
import { Solicitud } from "./solicitud";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { db } = await crearContexto();
  const { estudio } = await leerAjustes(db);
  return { title: `Reservar en ${estudio}` };
}

export default async function Inicio() {
  const ctx = await crearContexto();
  const a = await leerAjustes(ctx.db);
  const [tipos, foto] = await Promise.all([leerTipos(ctx), leerPortada(ctx)]);
  return (
    <>
      <Solicitud
        cabecera={
          <Barra estudio={a.estudio} inicio izquierda={<a href="#reservar">Reservar</a>}>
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
        tipos={tipos.map(({ id, nombre, precioHora }) => ({ id, nombre, precioHora }))}
        productor={a.productor || a.estudio}
        foto={foto}
        enlace={a.enlaceUrl ? { texto: a.enlaceTexto, url: a.enlaceUrl } : null}
        condiciones={condicionesVigentes(a)}
        zona={a.reglas.zona}
        horario={a.reglas.horario}
        minimo={a.reglas.duracionMinH * 60}
        maximo={a.reglas.duracionMaxH * 60}
      />
      <footer className="pie">
        <p className="flex min-h-11 items-center">© {a.estudio}{esPrueba() && ". Versión de prueba"}</p>
        <p className="flex flex-wrap gap-x-6">
          {a.instagram && (
            <a href={enlaceChat(a.instagram)} target="_blank" rel="noreferrer">
              Contacto por Instagram
            </a>
          )}
          <a href="/privacidad">Privacidad</a>
          <span className="sm:hidden">
            <CambiarTema />
          </span>
        </p>
      </footer>
    </>
  );
}
