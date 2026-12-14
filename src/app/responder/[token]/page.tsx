import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Barra } from "@/componentes/barra";
import { FichaReserva } from "@/componentes/ficha-reserva";
import { leerAjustes } from "@/servicios/contexto";
import { abrirEnlace } from "@/servicios/enlaces";
import { accionDirecta } from "./acciones";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Responder a la solicitud", robots: { index: false } };

/** Abrirla nunca cambia nada: los filtros de correo visitan los enlaces. */
export default async function Responder({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const enlace = await abrirEnlace(token, "responder");
  if (!enlace) notFound();
  const { ctx, id } = enlace;
  const { estudio, slug } = await leerAjustes(ctx);
  return (
    <>
      <Barra estudio={estudio} href={`/${slug}`} />
      <main className="pagina">
        <FichaReserva ctx={ctx} id={id} accion={(nombre) => accionDirecta.bind(null, token, nombre)} directo />
      </main>
    </>
  );
}
