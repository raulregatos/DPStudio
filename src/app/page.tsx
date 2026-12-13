import { asc, eq } from "drizzle-orm";
import { tiposSesion } from "@/db/esquema";
import { crearContexto, leerAjustes } from "@/servicios/contexto";
import { condicionesVigentes } from "@/servicios/reservas";
import { Solicitud } from "./solicitud";

export const dynamic = "force-dynamic";

export default async function Inicio() {
  const { db } = await crearContexto();
  const a = await leerAjustes(db);
  const tipos = await db.select().from(tiposSesion).where(eq(tiposSesion.activo, true)).orderBy(asc(tiposSesion.orden));
  return (
      <main className="mx-auto max-w-5xl px-4 pt-5 pb-12 sm:pt-8">
        <h1>Pide hora en {a.estudio}</h1>
        <Solicitud
          tipos={tipos.map(({ id, nombre, precioHora }) => ({ id, nombre, precioHora }))}
          productor={a.productor}
          condiciones={condicionesVigentes(a)}
          zona={a.reglas.zona}
          horario={a.reglas.horario}
          minimo={a.reglas.duracionMinH * 60}
          maximo={a.reglas.duracionMaxH * 60}
        />
      </main>
  );
}
