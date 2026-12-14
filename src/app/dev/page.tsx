import { and, desc, eq, gt } from "drizzle-orm";
import { DateTime } from "luxon";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Barra, IrAReservar } from "@/componentes/barra";
import { Formulario } from "@/componentes/formulario";
import { calendarioSimulado, correos, entorno } from "@/db/esquema";
import { fechaCorta, fechaHora, hora } from "@/dominio/formato";
import { claveCaido } from "@/integraciones/calendario";
import { delEstudio, emailAdmin, esLocal, estudioDePruebas, leerAjustes } from "@/servicios/contexto";
import {
  accionAdelantar, accionAnotar, accionBorrarEvento, accionConexion, accionMoverEvento, accionVaciar,
} from "./acciones";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Pruebas", robots: { index: false } };

export default async function Pruebas() {
  if (!esLocal()) notFound();
  const ctx = await estudioDePruebas();
  const a = await leerAjustes(ctx);
  const z = a.reglas.zona;
  const mensajes = await ctx.db.select().from(correos).orderBy(desc(correos.creadoEn)).limit(60);
  const eventos = await ctx.db
    .select()
    .from(calendarioSimulado)
    .where(and(delEstudio(ctx, calendarioSimulado), gt(calendarioSimulado.fin, ctx.ahora)))
    .orderBy(calendarioSimulado.inicio);
  const [caido] = await ctx.db.select().from(entorno).where(eq(entorno.clave, claveCaido(ctx.estudio)));
  const manana = DateTime.fromJSDate(ctx.ahora, { zone: z }).plus({ days: 2 }).toISODate()!;

  return (
    <>
      <Barra estudio={a.estudio} href={`/${a.slug}`} izquierda={<IrAReservar slug={a.slug} />} />
      <main className="pagina pagina-ancha grid grid-cols-1 content-start gap-10">
        <div>
          <h1>Banco de pruebas</h1>
          <p className="mt-3 max-w-[65ch]">
            Solo existe en tu equipo. Los emails no se envían: se quedan en este buzón.
            {!ctx.google && " El calendario también es de prueba."}
          </p>
          <p className="mt-3 flex flex-wrap gap-x-6">
            <a className="enlace py-2" href={`/${a.slug}`}>Página del cliente</a>
            <Link className="enlace py-2" href="/panel" prefetch={false}>Panel del productor</Link>
            <Link className="enlace py-2" href="/admin" prefetch={false}>Estudios e invitaciones</Link>
          </p>
        </div>

        <section className="grid gap-4">
          <h2>Reloj</h2>
          <p>
            Ahora es <strong>{fechaHora(ctx.ahora, z)}</strong>.
          </p>
          <div className="flex flex-wrap items-start gap-3">
            {[[1, "Adelantar 1 hora"], [12, "Adelantar 12 horas"], [24, "Adelantar 1 día"], [72, "Adelantar 3 días"]].map(([h, texto]) => (
              <Formulario key={h} accion={accionAdelantar.bind(null, h as number)} boton={texto as string} clase="boton boton-claro" />
            ))}
          </div>
        </section>

        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-2">
          <section className="grid grid-cols-1 gap-4">
            <h2>Buzón</h2>
            {mensajes.length === 0 && <p>Vacío. Haz una solicitud desde la página del cliente.</p>}
            {mensajes.map((m) => (
              <article key={m.id} className="grid gap-2 border-t border-linea pt-4" data-para={m.para}>
                <p className="text-base text-tenue">
                  Para {m.para === a.emailProductor ? "el productor" : m.para === emailAdmin() ? "quien administra" : m.para}, {fechaHora(m.creadoEn, z)}
                </p>
                <h3 className="font-semibold">{m.asunto}</h3>
                <p className="whitespace-pre-line break-words">{m.cuerpo}</p>
                {m.botones.length > 0 && (
                  <p className="flex flex-wrap gap-3">
                    {m.botones.map((b) => (
                      <a key={b.url} className="boton" href={b.url} target="_blank" rel="noreferrer">
                        {b.texto}
                      </a>
                    ))}
                  </p>
                )}
              </article>
            ))}
          </section>

          <section className="grid grid-cols-1 gap-4">
            <h2>Calendario</h2>
            {ctx.google ? (
              <p className="aviso">
                Está conectado Google Calendar de verdad: las sesiones que pidas aquí aparecerán en él. Cambia los eventos
                desde Google.
              </p>
            ) : (
              <>
                {caido && <p className="font-medium underline">Desconectado: el cliente no puede pedir sesiones.</p>}
                <ul className="divide-y divide-linea border-y border-linea">
                  {eventos.length === 0 && <li className="py-3 text-tenue">No hay ningún evento.</li>}
                  {eventos.map((e) => (
                    <li key={e.id} className="grid gap-2 py-3">
                      <span>
                        <strong>{e.titulo}</strong>
                        <br />
                        {fechaCorta(e.inicio, z)}, {hora(e.inicio, z)}-{hora(e.fin, z)}
                      </span>
                      <div className="flex flex-wrap gap-3">
                        <Formulario accion={accionMoverEvento.bind(null, e.id)} boton="Mover una hora" clase="enlace min-h-11 text-left" />
                        <Formulario accion={accionBorrarEvento.bind(null, e.id)} boton="Borrar" clase="enlace min-h-11 text-left" />
                      </div>
                    </li>
                  ))}
                </ul>
                <Formulario accion={accionAnotar} boton="Apuntar evento" clase="boton boton-claro">
                  <div className="grid grid-cols-2 gap-3">
                    <label className="col-span-2 grid gap-1">
                      Título
                      <input className="campo" name="titulo" defaultValue="Dentista" />
                    </label>
                    <label className="col-span-2 grid gap-1">
                      Día
                      <input className="campo" type="date" name="fecha" defaultValue={manana} required />
                    </label>
                    <label className="grid gap-1">
                      Hora
                      <input className="campo" type="time" name="hora" defaultValue="16:00" required />
                    </label>
                    <label className="grid gap-1">
                      Horas
                      <input className="campo" type="number" name="horas" defaultValue={2} min={1} max={24} required />
                    </label>
                  </div>
                </Formulario>
                <Formulario
                  accion={accionConexion.bind(null, !caido)}
                  boton={caido ? "Volver a conectar" : "Simular una desconexión"}
                  clase="boton boton-claro"
                />
              </>
            )}
          </section>
        </div>

        <section className="grid gap-3">
          <h2>Empezar de cero</h2>
          <p>Borra las reservas, los mensajes y el calendario de prueba. Los ajustes se conservan.</p>
          <Formulario accion={accionVaciar} boton="Vaciar los datos de prueba" clase="boton boton-rec" />
        </section>
      </main>
    </>
  );
}
