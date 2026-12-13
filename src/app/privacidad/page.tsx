import type { Metadata } from "next";
import { Barra, IrAReservar } from "@/componentes/barra";
import { crearContexto, esBeta, esPrueba, leerAjustes } from "@/servicios/contexto";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Privacidad" };

export default async function Privacidad() {
  const a = await leerAjustes((await crearContexto()).db);
  return (
    <>
      <Barra estudio={a.estudio} izquierda={<IrAReservar />} />
      <main className="pagina grid content-start gap-5">
        <h1>Qué hacemos con tus datos</h1>
        <p className="aviso">
          {esPrueba()
            ? "Esto es una prueba con gente de confianza. Borraremos tus datos cuando termine."
            : "Borrador. Este texto necesita una revisión legal antes de usarse con clientes reales."}
        </p>
        <p>
          El responsable es {a.estudio}. Guardamos tu nombre, tu usuario de Instagram, tu email y lo que cuentes de tu
          proyecto para gestionar tu solicitud, avisarte y organizar la sesión.
        </p>
        <p>
          También guardamos si viniste a las sesiones o las cancelaste tarde. {a.productor} lo ve cuando haces otra
          solicitud.
        </p>
        {esBeta() && (
          <p>
            La web está en Render y los datos en Supabase, en servidores de Alemania. Los emails y el calendario pasan por
            Google.
          </p>
        )}
        <p>
          Lo borramos todo a los {a.reglas.conservacionMeses} meses de tu última sesión. Puedes pedir antes una copia, una
          corrección o el borrado escribiendo a {a.emailProductor}.
        </p>
      </main>
    </>
  );
}
