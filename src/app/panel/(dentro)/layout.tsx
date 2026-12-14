import type { Metadata } from "next";
import Link from "next/link";
import { Barra } from "@/componentes/barra";
import { CambiarTema } from "@/componentes/tema";
import { SERVICIO } from "@/dominio/servicio";
import { crearBase, estudioPorId, leerAjustes } from "@/servicios/contexto";
import { sesionActual } from "@/servicios/sesion-web";
import { accionSalir } from "./acciones";

export const metadata: Metadata = { title: "Panel del estudio", robots: { index: false } };

export default async function Marco({ children }: { children: React.ReactNode }) {
  // Sin sesión, la propia página lleva a la entrada.
  const sesion = await sesionActual();
  const ctx = sesion?.estudio ? await estudioPorId(await crearBase(), sesion.estudio) : null;
  const estudio = ctx ? (await leerAjustes(ctx)).estudio : SERVICIO;
  return (
    <>
      <Barra
        estudio={estudio}
        href="/panel"
        izquierda={
          <>
            <Link href="/panel">Agenda</Link>
            <Link href="/panel/ajustes">Ajustes</Link>
            {sesion?.admin && <Link href="/admin">Estudios</Link>}
          </>
        }
      >
        <CambiarTema corto />
        <form action={accionSalir}>
          <button>Salir</button>
        </form>
      </Barra>
      <main className="pagina">{children}</main>
    </>
  );
}
