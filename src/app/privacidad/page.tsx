import type { Metadata } from "next";
import Link from "next/link";
import { TextoServicio, Titular } from "@/componentes/texto-servicio";
import { SERVICIO } from "@/dominio/servicio";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: `Privacidad de ${SERVICIO}` };

/** La lee Google para verificar la aplicación: lo que dice de sus datos tiene que ser exacto. */
export default function Privacidad() {
  return (
    <TextoServicio titulo="Privacidad">
      <p>
        {SERVICIO} es una web con la que productores musicales reciben solicitudes de sesión. La lleva <Titular />.
      </p>

      <h2>Si eres productor</h2>
      <p>
        Guardamos tu email, los datos que pones de tu estudio y cuándo entraste por última vez. Sirven para que tu página
        funcione y para avisarte. Los usamos porque hacen falta para darte el servicio que aceptas en las{" "}
        <Link className="enlace" href="/condiciones">
          condiciones
        </Link>
        .
      </p>

      <h2>Qué vemos de tu cuenta de Google</h2>
      <ul>
        <li>
          <strong>Al entrar:</strong> tu email y el número que identifica tu cuenta. Nada más.
        </li>
        <li>
          <strong>Al conectar el calendario:</strong> a qué horas estás ocupado, para no ofrecerlas. Google no nos dice
          qué tienes, con quién ni dónde.
        </li>
        <li>
          <strong>El calendario «Sesiones»:</strong> lo creamos nosotros en tu cuenta y apuntamos ahí tus reservas. Es el
          único que podemos ver y cambiar.
        </li>
      </ul>
      <p>
        Las horas ocupadas se consultan cuando hacen falta y no se guardan. El permiso se guarda cifrado. Puedes quitarlo
        en Ajustes o en{" "}
        <a className="enlace" href="https://myaccount.google.com/connections" target="_blank" rel="noreferrer">
          tu cuenta de Google
        </a>
        .
      </p>
      <p>
        El uso que hace {SERVICIO} de la información recibida de las API de Google cumple la{" "}
        <a className="enlace" href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noreferrer">
          Política de Datos de Usuario de los Servicios de las API de Google
        </a>
        , incluidos los requisitos de uso limitado. No se vende, no se usa para publicidad ni para entrenar modelos de
        inteligencia artificial, y ninguna persona la lee salvo que tú lo pidas, por seguridad o por obligación legal.
      </p>

      <h2>Si eres cliente de un estudio</h2>
      <p>
        El responsable de tus datos es el estudio al que pides hora o del que descargas beats. Su página tiene su propia información de privacidad, y
        es a quien debes pedir una copia, un cambio o el borrado. Nosotros solo los guardamos por encargo suyo.
      </p>

      <h2>Quién más interviene</h2>
      <ul>
        <li>Cloudflare: está delante de la web y la protege de ataques. Ve la dirección de internet de quien entra.</li>
        <li>Render: la web. Servidores en Alemania.</li>
        <li>Supabase: la base de datos. Servidores en Alemania.</li>
        <li>Google: el calendario, la entrada, el envío de emails y los beats que cada estudio comparte desde Drive.</li>
        <li>GitHub: copias de seguridad cifradas, que se borran a los 30 días.</li>
      </ul>
      <p>Son empresas que pueden tratar datos fuera de Europa, con las garantías que exige la ley.</p>

      <h2>Cuánto tiempo</h2>
      <p>
        Los datos de los clientes se borran a los 12 meses de su última sesión o descarga. Los de tu estudio, cuando lo cierras desde
        Ajustes. En las copias de seguridad desaparecen como mucho 30 días después.
      </p>

      <h2>Tus derechos</h2>
      <p>
        Puedes ver, corregir, descargar y borrar tus datos desde Ajustes, o pedírselo a <Titular />. También puedes
        oponerte a un uso o pedir que se limite. Si crees que no se tratan bien, puedes reclamar ante la{" "}
        <a className="enlace" href="https://www.aepd.es" target="_blank" rel="noreferrer">
          Agencia Española de Protección de Datos
        </a>
        .
      </p>

      <h2>Para evitar abusos</h2>
      <p>
        Cuando alguien pide un código, recordamos durante una hora una huella de su dirección de internet, para que nadie
        pueda pedirlos sin parar. No se guarda en la base de datos. Lo hacemos por el interés de mantener la web en marcha
        para todos.
      </p>

      <h2>Cookies</h2>
      <p>
        Solo las necesarias: una para mantenerte dentro de tu panel, otras que duran minutos mientras entras con Google, una
        que recuerda 30 días quién eres si descargas beats y otra que recuerda si prefieres el modo oscuro. No hay publicidad ni analítica.
      </p>
    </TextoServicio>
  );
}
