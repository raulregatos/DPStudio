import type { Metadata } from "next";
import Link from "next/link";
import { accionGoogle } from "@/app/entrar/acciones";
import { Barra } from "@/componentes/barra";
import { BotonGoogle } from "@/componentes/boton-google";
import { SoloNavegador } from "@/componentes/solo-navegador";
import { Desplegable, Formulario } from "@/componentes/formulario";
import { SERVICIO } from "@/dominio/servicio";
import { leerCredenciales } from "@/integraciones/google";
import { rutaSegura } from "@/servicios/acceso";
import { leerAvisoEntrada } from "@/servicios/sesion-web";
import { accionEntrar, accionPedirEnlace } from "./acciones";

export const metadata: Metadata = { title: "Entrar", robots: { index: false } };

type Busqueda = Promise<Record<string, string | string[] | undefined>>;

export default async function Entrar({ searchParams }: { searchParams: Busqueda }) {
  const { token, siguiente } = await searchParams;
  const destino = rutaSegura(typeof siguiente === "string" ? siguiente : null);
  const aviso = await leerAvisoEntrada();
  const porEmail = (
    <>
      <p>Te enviamos un enlace al email de tu estudio. No necesitas contraseña.</p>
      <Formulario accion={accionPedirEnlace.bind(null, destino)} boton="Recibir enlace" enviando="Enviando…" clase="boton boton-claro">
        <label className="grid gap-1.5">
          <span className="font-semibold">Email del estudio</span>
          <input className="campo" type="email" name="email" autoComplete="email" required />
        </label>
      </Formulario>
    </>
  );
  return (
    <>
      <Barra estudio={SERVICIO} />
      <main className="pagina pagina-estrecha grid content-start gap-6">
        <h1>Entra en tu panel</h1>
        {typeof token === "string" ? (
          <>
            {/* Hace falta pulsar: los filtros de correo que visitan enlaces no deben gastarlo. */}
            <Formulario accion={accionEntrar.bind(null, token, destino)} boton="Entrar" enviando="Entrando…" />
            <Link className="enlace" href="/panel/entrar" prefetch={false}>
              Pedir otro enlace
            </Link>
          </>
        ) : leerCredenciales() ? (
          <>
            {aviso && <p className="aviso">{aviso}</p>}
            <SoloNavegador><BotonGoogle accion={accionGoogle.bind(null, destino)} /></SoloNavegador>
            <div>
              <Desplegable titulo="Entrar con un enlace por email">{porEmail}</Desplegable>
            </div>
          </>
        ) : (
          porEmail
        )}
      </main>
    </>
  );
}
