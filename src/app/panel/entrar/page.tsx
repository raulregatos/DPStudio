import type { Metadata } from "next";
import { Barra, IrAReservar } from "@/componentes/barra";
import { Formulario } from "@/componentes/formulario";
import { rutaSegura } from "@/servicios/acceso";
import { crearContexto, leerAjustes } from "@/servicios/contexto";
import { accionEntrar, accionPedirEnlace } from "./acciones";

export const metadata: Metadata = { title: "Entrar", robots: { index: false } };

type Busqueda = Promise<Record<string, string | string[] | undefined>>;

export default async function Entrar({ searchParams }: { searchParams: Busqueda }) {
  const { token, siguiente } = await searchParams;
  const destino = rutaSegura(typeof siguiente === "string" ? siguiente : null);
  const { estudio } = await leerAjustes((await crearContexto()).db);
  return (
    <>
      <Barra estudio={estudio} izquierda={<IrAReservar />} />
      <main className="pagina pagina-estrecha grid content-start gap-6">
        {typeof token === "string" ? (
          <>
            <h1>Entra en tu panel</h1>
            {/* Hace falta pulsar: los filtros de correo que visitan enlaces no deben gastarlo. */}
            <Formulario accion={accionEntrar.bind(null, token, destino)} boton="Entrar" enviando="Entrando…" />
            <a className="enlace" href="/panel/entrar">
              Pedir otro enlace
            </a>
          </>
        ) : (
          <>
            <h1>Entra en tu panel</h1>
            <p>Te enviamos un enlace por email. No necesitas contraseña.</p>
            <Formulario accion={accionPedirEnlace.bind(null, destino)} boton="Recibir enlace" enviando="Enviando…">
              <label className="grid gap-1.5">
                <span className="font-semibold">Email del estudio</span>
                <input className="campo" type="email" name="email" autoComplete="email" required />
              </label>
            </Formulario>
          </>
        )}
      </main>
    </>
  );
}
