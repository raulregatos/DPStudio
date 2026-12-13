import type { Metadata } from "next";
import Link from "next/link";
import { Barra } from "@/componentes/barra";
import { CambiarTema } from "@/componentes/tema";
import { crearContexto, leerAjustes } from "@/servicios/contexto";
import { accionSalir } from "./acciones";

export const metadata: Metadata = { title: "Panel del estudio", robots: { index: false } };

export default async function Marco({ children }: { children: React.ReactNode }) {
  const { estudio } = await leerAjustes((await crearContexto()).db);
  return (
    <>
      <Barra
        estudio={estudio}
        href="/panel"
        izquierda={
          <>
            <Link href="/panel">Agenda</Link>
            <Link href="/panel/ajustes">Ajustes</Link>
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
