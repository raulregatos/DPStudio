import type { Metadata } from "next";
import { asc, eq } from "drizzle-orm";
import { tiposSesion } from "@/db/esquema";
import { crearContexto, esPrueba, leerAjustes } from "@/servicios/contexto";
import { condicionesVigentes } from "@/servicios/reservas";
import { Barra } from "@/componentes/barra";
import { enlaceChat, enlacePerfil } from "@/servicios/avisos";
import { Solicitud } from "./solicitud";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { db } = await crearContexto();
  const { estudio } = await leerAjustes(db);
  return { title: `Reservar en ${estudio}` };
}

export default async function Inicio() {
  const { db } = await crearContexto();
  const a = await leerAjustes(db);
  const tipos = await db.select().from(tiposSesion).where(eq(tiposSesion.activo, true)).orderBy(asc(tiposSesion.orden));
  return (
    <>
      <Solicitud
        cabecera={
          <Barra estudio={a.estudio} inicio izquierda={<a href="#reservar">Reservar</a>}>
            <a href={enlacePerfil(a.instagram)} target="_blank" rel="noreferrer">
              Instagram
            </a>
          </Barra>
        }
        tipos={tipos.map(({ id, nombre, precioHora }) => ({ id, nombre, precioHora }))}
        productor={a.productor}
        condiciones={condicionesVigentes(a)}
        zona={a.reglas.zona}
        horario={a.reglas.horario}
        minimo={a.reglas.duracionMinH * 60}
        maximo={a.reglas.duracionMaxH * 60}
      />
      <footer className="pie">
        <p className="flex min-h-11 items-center">© {a.estudio}{esPrueba() && ". Versión de prueba"}</p>
        <p className="flex flex-wrap gap-x-6">
          <a href={enlaceChat(a.instagram)} target="_blank" rel="noreferrer">
            Contacto por Instagram
          </a>
          <a href="/privacidad">Privacidad</a>
        </p>
      </footer>
    </>
  );
}
