import Link from "next/link";
import { clipDe, PistaReserva } from "@/componentes/pista-reserva";
import { fechaCorta, fechaHora, hora } from "@/dominio/formato";
import type { Estado, Reglas } from "@/dominio/tipos";
import { pideAsistencia } from "@/dominio/transiciones";
import { leerAjustes } from "@/servicios/contexto";
import { caducarVencidas, listarPanel, type Ficha } from "@/servicios/reservas";
import { paginaDelProductor } from "@/servicios/sesion-web";

export const dynamic = "force-dynamic";

const CERRADA: Partial<Record<Estado, string>> = {
  realizada: "Realizada",
  no_presentado: "No se presentó",
  rechazada: "Rechazada",
  caducada: "Caducada",
  cancelada: "Cancelada",
};

const esperaRespuesta = ({ reserva: r }: Ficha) =>
  (r.estado === "solicitada" && !r.propuestaPendiente) || (r.estado === "esperando_senal" && r.senalDeclaradaEn !== null);

export default async function Agenda() {
  const ctx = await paginaDelProductor("/panel");
  await caducarVencidas(ctx);
  const { reglas, estudio } = await leerAjustes(ctx.db);
  const { activas, cerradas } = await listarPanel(ctx);
  const z = reglas.zona;
  const porResponder = activas
    .filter(esperaRespuesta)
    .sort((a, b) => (a.reserva.venceEn?.getTime() ?? 0) - (b.reserva.venceEn?.getTime() ?? 0));
  const delCliente = activas.filter((f) => f.reserva.estado !== "confirmada" && !esperaRespuesta(f));
  const confirmadas = activas.filter((f) => f.reserva.estado === "confirmada");
  const limite = (f: Ficha) => (f.reserva.venceEn ? `antes del ${fechaHora(f.reserva.venceEn, z)}` : "");

  return (
    <div className="grid gap-10">
      <h1>
        {porResponder.length === 0
          ? "Nada por responder"
          : porResponder.length === 1
            ? "Una solicitud espera tu respuesta"
            : `${porResponder.length} solicitudes esperan tu respuesta`}
      </h1>

      {porResponder.length > 0 && (
        <Lista fichas={porResponder} reglas={reglas} grande nota={(f) =>
          f.reserva.senalDeclaradaEn ? `Dice que ha pagado. Compruébalo ${limite(f)}` : `Responde ${limite(f)}`
        } />
      )}

      {delCliente.length > 0 && (
        <section className="grid gap-3">
          <h2>Esperando al cliente</h2>
          <Lista fichas={delCliente} reglas={reglas} nota={(f) =>
            f.reserva.propuestaPendiente ? `Tiene que aceptar la otra hora ${limite(f)}` : `Tiene que enviar la señal ${limite(f)}`
          } />
        </section>
      )}

      <section className="grid gap-3">
        <h2>Próximas sesiones</h2>
        {confirmadas.length === 0 ? (
          <p className="max-w-[60ch]">
            Aún no hay ninguna. Pon el enlace de {estudio} en tu bio de Instagram y en la respuesta automática para que
            lleguen solicitudes.
          </p>
        ) : (
          <Lista fichas={confirmadas} reglas={reglas} nota={({ reserva: r }) =>
            r.desajuste
              ? "El evento del calendario ha cambiado. Revísala"
              : r.asistenciaEn
                ? "Ha confirmado que viene"
                : pideAsistencia(r)
                  ? "Aún no ha contestado al recordatorio"
                  : ""
          } />
        )}
      </section>

      {cerradas.length > 0 && (
        <section className="grid gap-3">
          <h2>Últimos 30 días</h2>
          <Lista fichas={cerradas} reglas={reglas} nota={({ reserva: r }) => CERRADA[r.estado] ?? ""} />
        </section>
      )}
    </div>
  );
}

function Lista({
  fichas,
  reglas,
  nota,
  grande = false,
}: {
  fichas: Ficha[];
  reglas: Reglas;
  nota: (f: Ficha) => string;
  grande?: boolean;
}) {
  const z = reglas.zona;
  return (
    <ul className={grande ? "grid gap-5" : "divide-y divide-linea border-y border-linea"}>
      {fichas.map((f) => {
        const { reserva: r, cliente: c } = f;
        const cuando = `${fechaCorta(r.inicio, z)}, ${hora(r.inicio, z)}-${hora(r.fin, z)}`;
        return (
          <li key={r.id}>
            <Link
              href={`/panel/reservas/${r.id}`}
              className={grande ? "panel grid grid-cols-1 gap-3 hover:border-borde" : "grid gap-x-6 py-3.5 hover:bg-pista sm:grid-cols-[13rem_1fr]"}
            >
              {grande ? (
                <>
                  <span className="text-xl font-semibold tracking-tight">{c.nombre}, {r.tipoNombre.toLowerCase()}</span>
                  <span>{cuando}</span>
                  <PistaReserva reserva={r} reglas={reglas} alto="bajo" />
                  <span className="font-medium">{nota(f)}</span>
                </>
              ) : (
                <>
                  <span className="flex items-center gap-2 tabular-nums">
                    <Muestra aspecto={clipDe(r).aspecto} />
                    {cuando}
                  </span>
                  <span>
                    <strong className="font-semibold">{c.nombre}</strong>, {r.tipoNombre.toLowerCase()}
                    {nota(f) && <span className="block text-tenue">{nota(f)}</span>}
                  </span>
                </>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

const COLOR = { pendiente: "fill-clip", firme: "fill-firme", cerrado: "fill-borde" };
const Muestra = ({ aspecto }: { aspecto: "pendiente" | "firme" | "cerrado" }) => (
  <svg aria-hidden="true" viewBox="0 0 13 16" className="h-4 w-auto shrink-0">
    {[7, 16, 10, 5].map((h, i) => (
      <rect key={i} x={i * 3.5} y={8 - h / 2} width="2" height={h} rx="1" className={COLOR[aspecto]} />
    ))}
  </svg>
);
