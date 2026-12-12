import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Barra } from "@/componentes/barra";
import { FichaReserva } from "@/componentes/ficha-reserva";
import { leerTokenReserva } from "@/servicios/claves";
import { crearContexto, leerAjustes } from "@/servicios/contexto";
import { accionDirecta } from "./acciones";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Responder a la solicitud", robots: { index: false } };

/** Abrirla nunca cambia nada: los filtros de correo visitan los enlaces. */
export default async function Responder({ params }: { params: Promise<{ token: string }> }) {
  const ctx = await crearContexto();
  const { token } = await params;
  const id = leerTokenReserva(ctx.secreto, token, "responder");
  if (!id) notFound();
  const { estudio } = await leerAjustes(ctx.db);
  return (
    <>
      <Barra estudio={estudio} />
      <main className="mx-auto max-w-3xl px-4 py-8 sm:py-12">
        <FichaReserva ctx={ctx} id={id} accion={(nombre) => accionDirecta.bind(null, token, nombre)} directo />
      </main>
    </>
  );
}
