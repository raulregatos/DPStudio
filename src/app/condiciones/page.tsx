import type { Metadata } from "next";
import Link from "next/link";
import { TextoServicio, Titular } from "@/componentes/texto-servicio";
import { SERVICIO } from "@/dominio/servicio";
import { VERSION_CONDICIONES } from "@/servicios/altas";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: `Condiciones de ${SERVICIO}` };

/**
 * Sin abogado: se contrasta con Facilita RGPD de la AEPD (docs/resumen-legal.md).
 * Al cambiar el texto, cambia VERSION_CONDICIONES.
 */
export default function Condiciones() {
  return (
    <TextoServicio titulo="Condiciones">
      <p className="text-tenue">Versión del {new Date(VERSION_CONDICIONES).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" })}.</p>
      <p>
        {SERVICIO} es una web con la que productores musicales reciben solicitudes de sesión. La lleva <Titular />. Estas
        condiciones son para los productores que abren un estudio.
      </p>

      <h2>Qué incluye</h2>
      <p>
        Una página para que tus artistas te pidan hora, un panel para responder, los avisos por email y la conexión con tu
        Google Calendar. <strong>Está en pruebas, se entra con invitación y es gratis.</strong> Puede fallar, cambiar o
        cerrarse. Si se cierra o pasa a costar dinero, te avisaremos por email al menos 30 días antes y podrás descargar
        tus datos.
      </p>

      <h2>Qué te toca a ti</h2>
      <ul>
        <li>Que los datos de tu estudio y tus precios sean ciertos, y que el nombre y la foto sean tuyos o puedas usarlos.</li>
        <li>El trato con tus artistas: las sesiones, los cobros, las señales y las devoluciones son cosa tuya.</li>
        <li>No usar la web para enviar publicidad, engañar ni molestar a nadie.</li>
      </ul>

      <h2>Qué no podemos garantizar</h2>
      <p>
        Que esté siempre disponible ni que todos los emails lleguen. Comprueba tu panel si esperas una solicitud. No
        respondemos de sesiones perdidas por un fallo de la web, salvo lo que la ley no permite excluir.
      </p>

      <h2>Si algo va mal</h2>
      <p>
        Podemos suspender un estudio que incumpla esto. Seguirías viendo tu panel y tus sesiones, pero no te llegarían
        solicitudes nuevas. Tú puedes cerrar el tuyo cuando quieras desde Ajustes.
      </p>

      <h2 id="datos">Los datos de tus clientes</h2>
      <p>
        Tú eres el responsable de los datos de tus artistas y nosotros los tratamos por encargo tuyo. Esta parte es el
        contrato que pide el artículo 28 del Reglamento General de Protección de Datos.
      </p>
      <ul>
        <li>
          <strong>Para qué:</strong> solo para recibir, responder y recordar solicitudes de sesión y, si permites descargar
          tus beats, para que sepas quién los descarga. Siguiendo lo que haces en tu panel, que son tus instrucciones. Para
          nada más. Mientras tengas el estudio abierto.
        </li>
        <li>
          <strong>Qué datos:</strong> nombre, usuario de Instagram, email, lo que cuenten de su proyecto, el historial de
          sus sesiones contigo y, si lo permites, qué beats tuyos han descargado, cuándo y qué condiciones aceptaron.
        </li>
        <li>
          <strong>Quién los ve:</strong> tú. Nosotros, solo si hace falta para arreglar un fallo o porque lo pidas, y con el
          deber de no contarlo. Nunca otro estudio.
        </li>
        <li>
          <strong>Cómo se protegen:</strong> conexión cifrada, permisos de Google cifrados, copias cifradas y acceso
          separado por estudio.
        </li>
        <li>
          <strong>Quién más interviene:</strong> Cloudflare, Render, Supabase, Google y GitHub, para lo que explica la{" "}
          <Link className="enlace" href="/privacidad">
            página de privacidad
          </Link>
          . Algunos pueden tratar datos fuera de Europa, con las garantías que exige la ley. Si cambia alguno, te avisaremos
          por email antes y podrás cerrar el estudio si no te parece bien.
        </li>
        <li>
          <strong>Si hay un problema de seguridad</strong> que afecte a tus clientes, te lo diremos en cuanto lo sepamos, con
          lo que necesites para informar.
        </li>
        <li>
          <strong>Si un cliente pide sus datos o que los borres,</strong> te ayudaremos a hacerlo. También con cualquier
          comprobación que tengas que hacer sobre cómo los tratamos.
        </li>
        <li>
          <strong>Al cerrar,</strong> puedes descargarlos y se borran. En las copias de seguridad desaparecen como mucho 30
          días después.
        </li>
      </ul>
      <p>Te toca informar a tus artistas. Tu página ya lleva un texto de privacidad con los datos de tu estudio: revísalo.</p>

      <h2>Cambios y ley</h2>
      <p>
        Si cambian estas condiciones, te avisaremos por email antes. Se aplica la ley española.
      </p>
    </TextoServicio>
  );
}
