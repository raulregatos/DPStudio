import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { accionSalir } from "@/app/panel/(dentro)/acciones";
import { Barra } from "@/componentes/barra";
import { Desplegable, Formulario } from "@/componentes/formulario";
import { Invitar, Traspasar } from "@/componentes/invitar";
import { CambiarTema } from "@/componentes/tema";
import { fechaCorta, fechaHora } from "@/dominio/formato";
import { SERVICIO } from "@/dominio/servicio";
import { invitacionesPendientes, listarEstudios } from "@/servicios/altas";
import { correosAtascados, enviadosHoy, TOPE_CODIGOS } from "@/servicios/avisos";
import { paginaDeAdmin, sesionActual } from "@/servicios/sesion-web";
import { accionAnular, accionInvitar, accionSuspender, accionTraspasar } from "./acciones";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Estudios", robots: { index: false } };

const cuantas = (n: number, una: string, varias: string) => `${n} ${n === 1 ? una : varias}`;
const ZONA = "Europe/Madrid";

/** Solo para quien lleva la web. De los clientes de cada estudio no enseña nada. */
export default async function Admin() {
  const base = await paginaDeAdmin();
  if (!base) notFound();
  const [estudios, invitaciones, emails, atascados, sesion] = await Promise.all([
    listarEstudios(base), invitacionesPendientes(base), enviadosHoy(base), correosAtascados(base), sesionActual(),
  ]);
  return (
    <>
      <Barra estudio={SERVICIO} izquierda={sesion?.estudio ? <Link href="/panel" prefetch={false}>Mi panel</Link> : undefined}>
        <CambiarTema corto />
        <form action={accionSalir}>
          <button>Salir</button>
        </form>
      </Barra>
      <main className="pagina">
        <h1 className="mb-6">
          {estudios.length === 1 ? "1 estudio" : `${estudios.length} estudios`}
        </h1>
        <section className="panel grid grid-cols-1 gap-2">
          <h2>Emails de las últimas 24 horas</h2>
          <p>
            <strong>{emails}</strong> de 500. A partir de {TOPE_CODIGOS}, nadie puede pedir hora hasta que baje.
          </p>
          {atascados.length > 0 && (
            <p className="aviso">
              Hay emails que llevan más de una hora sin salir:{" "}
              {atascados.map((x) => `${estudios.find((e) => e.id === x.estudio)?.estudio ?? SERVICIO} (${x.n})`).join(", ")}. Se
              siguen intentando durante un día.
            </p>
          )}
        </section>

        <section className="panel grid grid-cols-1 gap-4">
          <h2>Invitar a un productor</h2>
          <Invitar accion={accionInvitar} />
          {invitaciones.length > 0 && (
            <div>
              <h3 className="font-semibold">Sin usar</h3>
              <ul>
                {invitaciones.map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center justify-between gap-x-6">
                    <span>
                      {i.nota}, hasta el {fechaCorta(i.caducaEn, ZONA)}
                    </span>
                    <Formulario accion={accionAnular.bind(null, i.id)} boton="Anular" clase="enlace min-h-11" />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        {estudios.map((e) => (
          <section key={e.id} className="panel grid grid-cols-1 gap-3">
            <h2>{e.estudio}</h2>
            <p className="break-words">
              <a className="enlace" href={`/${e.slug}`}>
                /{e.slug}
              </a>
              <br />
              {e.email}
            </p>
            <p className="text-tenue">
              En 30 días, {cuantas(e.solicitudes, "solicitud", "solicitudes")}
              {e.solicitudes > 0 &&
                `: ${cuantas(e.confirmadas, "confirmada", "confirmadas")}, ${cuantas(e.sinRespuesta, "caducada sin respuesta", "caducadas sin respuesta")} y ${cuantas(e.ausencias, "ausencia", "ausencias")}`}
              .{" "}
              {e.conCalendario ? "Calendario conectado." : "Sin calendario."}{" "}
              {e.ultimaEntradaEn ? `Entró el ${fechaHora(e.ultimaEntradaEn, ZONA)}.` : "No ha entrado nunca."}
            </p>
            {e.suspendidoEn && <p className="font-medium">Suspendido desde el {fechaCorta(e.suspendidoEn, ZONA)}: no recibe solicitudes nuevas.</p>}
            <Formulario
              accion={accionSuspender.bind(null, e.id, !e.suspendidoEn)}
              boton={e.suspendidoEn ? "Volver a abrir" : "Suspender"}
              clase="boton boton-claro"
            />
            <div>
              <Desplegable titulo="Traspasar a otra persona">
                <Traspasar accion={accionTraspasar.bind(null, e.id)} />
              </Desplegable>
            </div>
          </section>
        ))}
      </main>
    </>
  );
}
