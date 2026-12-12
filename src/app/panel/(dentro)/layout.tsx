import type { Metadata } from "next";
import Link from "next/link";
import { accionSalir } from "./acciones";

export const metadata: Metadata = { title: "Panel del estudio", robots: { index: false } };

export default function Marco({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="border-b border-linea bg-pista">
        <nav className="mx-auto flex max-w-3xl items-center gap-6 px-4">
          <Link className="flex min-h-12 items-center font-semibold" href="/panel">
            Agenda
          </Link>
          <Link className="flex min-h-12 items-center font-semibold" href="/panel/ajustes">
            Ajustes
          </Link>
          <form action={accionSalir} className="ml-auto">
            <button className="min-h-12">Salir</button>
          </form>
        </nav>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-8 sm:py-10">{children}</main>
    </>
  );
}
