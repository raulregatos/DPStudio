import { notFound } from "next/navigation";
import { FichaReserva } from "@/componentes/ficha-reserva";
import { esUuid } from "@/servicios/claves";
import { paginaDelProductor } from "@/servicios/sesion-web";
import { accionProductor } from "../../acciones";

export const dynamic = "force-dynamic";

export default async function PaginaFicha({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!esUuid(id)) notFound();
  const ctx = await paginaDelProductor(`/panel/reservas/${id}`);
  return <FichaReserva ctx={ctx} id={id} accion={(nombre) => accionProductor.bind(null, id, nombre)} />;
}
