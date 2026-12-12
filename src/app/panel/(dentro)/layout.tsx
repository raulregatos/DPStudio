import type { Metadata } from "next";
import Link from "next/link";
import { Barra } from "@/componentes/barra";
import { crearContexto, leerAjustes } from "@/servicios/contexto";
import { accionSalir } from "./acciones";

export const metadata: Metadata = { title: "Panel del estudio", robots: { index: false } };

export default async function Marco({ children }: { children: React.ReactNode }) {
  const { estudio } = await leerAjustes((await crearContexto()).db);
  return (
    <>
      <Barra estudio={estudio} href="/panel">
        <nav className="flex grow items-center gap-6 text-tenue">
          <Link className="flex min-h-12 items-center hover:text-tinta" href="/panel">
            Agenda
          </Link>
          <Link className="flex min-h-12 items-center hover:text-tinta" href="/panel/ajustes">
            Ajustes
          </Link>
          <form action={accionSalir} className="ml-auto">
            <button className="min-h-12 hover:text-tinta">Salir</button>
          </form>
        </nav>
      </Barra>
      <main className="mx-auto max-w-3xl px-4 py-8 sm:py-12">{children}</main>
    </>
  );
}
