import type { Metadata } from "next";
import Link from "next/link";
import { accionGoogleConInvitacion } from "@/app/entrar/acciones";
import { Barra } from "@/componentes/barra";
import { BotonGoogle } from "@/componentes/boton-google";
import { SoloNavegador } from "@/componentes/solo-navegador";
import { SERVICIO } from "@/dominio/servicio";
import { invitacionVigente } from "@/servicios/altas";
import { crearBase } from "@/servicios/contexto";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: `Invitación a ${SERVICIO}`, robots: { index: false } };

/** Abrirla no gasta la invitación: los filtros de correo visitan los enlaces. */
export default async function Invitacion({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invitacion = await invitacionVigente(await crearBase(), token);
  return (
    <>
      <Barra estudio={SERVICIO} />
      <main className="pagina pagina-estrecha grid content-start gap-6">
        {invitacion?.traspaso ? (
          <>
            <h1>Quédate con {invitacion.traspaso}</h1>
            <p>El estudio ya está montado: su página, sus ajustes y sus reservas pasan a ser tuyos.</p>
            <p>Entra con la cuenta de Google en la que llevas tu agenda. Después conectarás tu calendario.</p>
            <SoloNavegador><BotonGoogle accion={accionGoogleConInvitacion.bind(null, token)} /></SoloNavegador>
          </>
        ) : invitacion ? (
          <>
            <h1>Abre tu estudio en {SERVICIO}</h1>
            <p>
              Tendrás una página donde tus artistas ven tus huecos y te piden hora. Tú decides a quién aceptas, y las
              sesiones se apuntan en tu Google Calendar.
            </p>
            <p>Entra con la cuenta de Google en la que llevas tu agenda. Ahora solo nos dice tu email.</p>
            <SoloNavegador><BotonGoogle accion={accionGoogleConInvitacion.bind(null, token)} /></SoloNavegador>
          </>
        ) : (
          <>
            <h1>Esta invitación ya no vale</h1>
            <p>Se ha usado o ha caducado. Pide otra a quien te la envió.</p>
            <p>
              Si ya abriste tu estudio,{" "}
              <Link className="enlace" href="/panel/entrar" prefetch={false}>
                entra en tu panel
              </Link>
              .
            </p>
          </>
        )}
      </main>
    </>
  );
}
