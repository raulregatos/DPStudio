import { CambiarEmail, Foto, FormularioAjustes, HorarioSemanal, Senal, Sesiones } from "@/componentes/ajustes";
import { Desplegable, Formulario } from "@/componentes/formulario";
import { OPCIONES, type Regla } from "@/dominio/tipos";
import { leerPortada, leerTipos } from "@/servicios/ajustes";
import { direccionDeVuelta, estadoConexion, type EstadoConexion } from "@/servicios/conexion";
import { esBeta, esPrueba, leerAjustes } from "@/servicios/contexto";
import { faltaPorHacer, type Falta } from "@/servicios/puesta";
import { condicionesAutomaticas, condicionesPropias } from "@/servicios/reservas";
import { leerAvisoGoogle, paginaDelProductor } from "@/servicios/sesion-web";
import { accionAjustes, accionCodigoEmail, accionConectar, accionDesconectar, accionEmail } from "./acciones";

export const dynamic = "force-dynamic";

const euros = (c: number | null) => (c === null ? "" : (c / 100).toFixed(c % 100 ? 2 : 0).replace(".", ","));

export default async function Ajustes() {
  const ctx = await paginaDelProductor("/panel/ajustes");
  const a = await leerAjustes(ctx.db);
  const [tipos, foto, falta, conexion, avisoGoogle] = await Promise.all([
    leerTipos(ctx), leerPortada(ctx), faltaPorHacer(ctx, a), estadoConexion(ctx), leerAvisoGoogle(),
  ]);
  const regla = (campo: Regla, etiqueta: string, ayuda?: string) => (
    <Opcion campo={campo} etiqueta={etiqueta} valor={a.reglas[campo]} ayuda={ayuda} />
  );
  const respuestaInstagram = `¡Hola! Gracias por escribir 🎙️\nSi quieres sesión en el estudio, mira los huecos libres y haz tu solicitud aquí:\n${ctx.urlBase}\nTe confirmo yo personalmente. Si es por otra cosa, cuéntame por aquí y te leo en cuanto pueda.`;
  // Solo va arriba cuando hay que hacer algo con él. Mientras funciona, al final.
  const atento = conexion.tipo === "fallo" || (esBeta() && conexion.tipo === "prueba") || avisoGoogle !== undefined;
  const calendario = (
    <section id="calendario" className="panel grid grid-cols-1 gap-4">
      <h2>Google Calendar</h2>
      <Conexion estado={conexion} aviso={avisoGoogle} vuelta={direccionDeVuelta(ctx)} />
    </section>
  );

  return (
    <div className="grid grid-cols-1">
      <h1 className="mb-6">Ajustes</h1>
      {falta.length > 0 && <PuestaEnMarcha falta={falta} />}
      {atento && calendario}

      <FormularioAjustes accion={accionAjustes}>
        <section id="sesiones" className="panel grid grid-cols-1 gap-4">
          <h2>Sesiones y precios</h2>
          <Sesiones iniciales={tipos.map((s) => ({ id: s.id, nombre: s.nombre, precio: euros(s.precioHora) }))} />
          <p className="text-tenue">Si dejas el precio vacío, el cliente no lo ve.</p>
        </section>

        <section id="horario" className="panel grid grid-cols-1 gap-4">
          <h2>Cuándo abres</h2>
          <HorarioSemanal horario={a.reglas.horario} />
          <div className="grid gap-4 sm:grid-cols-3">
            {regla("duracionMinH", "Sesión mínima")}
            {regla("margenMin", "Descanso entre sesiones")}
            {regla("antelacionMinH", "Pueden pedirte hora hasta")}
          </div>
          <p className="max-w-[65ch] text-tenue">
            ¿Vacaciones o un día libre? Apúntalo en tu Google Calendar y márcalo como «Ocupado». Los eventos de todo el día
            se crean como «Disponible», y así no cierran nada.
          </p>
        </section>

        <section id="senal" className="panel grid grid-cols-1 gap-4">
          <h2>Cancelaciones y señal</h2>
          <div className="grid gap-4 sm:grid-cols-2">{regla("cancelacionGratisH", "Pueden cancelar sin problema hasta")}</div>
          <Senal activa={a.usaSenal}>
            <Area
              nombre="instrucciones"
              etiqueta="Cómo enviártela"
              valor={a.instruccionesSenal}
              filas={2}
              ayuda="Por ejemplo, tu número de Bizum. El cliente lo ve cuando se la pides. Tú decides a quién y cuánto."
            />
          </Senal>
        </section>

        <section id="pagina" className="panel grid grid-cols-1 gap-4">
          <h2>Tu página</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo nombre="estudio" etiqueta="Nombre del estudio" valor={a.estudio} />
            <Campo nombre="productor" etiqueta="Tu nombre" valor={a.productor} />
            <Campo nombre="instagram" etiqueta="Instagram" valor={a.instagram && `@${a.instagram}`} />
            <Campo nombre="direccion" etiqueta="Dirección" valor={a.direccion} ayuda="Solo la recibe quien tiene la sesión confirmada." />
          </div>
          <Area
            nombre="nota"
            etiqueta="Añade algo al email de confirmación (opcional)"
            valor={a.notaConfirmacion}
            filas={2}
            ayuda="Cómo llegar, qué llevar, dónde aparcar…"
          />
          <Foto key={foto?.version ?? "sin"} actual={foto && `/foto/${foto.version}`} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo nombre="enlace_texto" etiqueta="Enlace en la portada (opcional)" valor={a.enlaceTexto} ayuda="Lo que se lee, como «Catálogo de beats»." />
            <Campo nombre="enlace_url" etiqueta="Adónde lleva" valor={a.enlaceUrl} ayuda="Copia la dirección completa." />
          </div>
        </section>

        <div className="mas-opciones">
          <Desplegable titulo="Más opciones">
            <div className="grid gap-4 sm:grid-cols-3">
              {regla("duracionMaxH", "Sesión máxima")}
              {regla("antelacionMaxDias", "Calendario abierto durante")}
              {regla("plazoRespuestaH", "Tu plazo para responder", "Después, el hueco queda libre.")}
            </div>
            <Area
              nombre="condiciones"
              etiqueta="Tus propias condiciones (opcional)"
              valor={condicionesPropias(a)}
              filas={4}
              ayuda={`Si lo dejas vacío, el cliente lee: «${condicionesAutomaticas(a).replaceAll("{horas}", String(a.reglas.cancelacionGratisH))}»`}
            />
          </Desplegable>
        </div>
      </FormularioAjustes>

      <section className="panel panel-seguido grid grid-cols-1 gap-4">
        <h2>Tu cuenta</h2>
        <p className="max-w-[65ch]">
          Entras y recibes los avisos en <strong className="break-all">{a.emailProductor}</strong>.
        </p>
        <div>
          <Desplegable titulo="Cambiar el email">
            <CambiarEmail pedir={accionCodigoEmail} cambiar={accionEmail} />
          </Desplegable>
          <Desplegable titulo="Respuesta automática de Instagram">
            <p className="max-w-[65ch]">Copia este mensaje en la respuesta instantánea de tu cuenta profesional, desde Meta Business Suite.</p>
            {(esPrueba() || new URL(ctx.urlBase).hostname === "localhost") && (
              <p className="aviso">Todavía no lo copies: la web está en pruebas, solo para gente de confianza.</p>
            )}
            <p className="max-w-[65ch] border border-tinta p-4 whitespace-pre-line select-all">{respuestaInstagram}</p>
          </Desplegable>
        </div>
      </section>
      {!atento && calendario}
    </div>
  );
}

/** Desaparece al completarla. Cada línea lleva a su sitio. */
const PuestaEnMarcha = ({ falta }: { falta: Falta[] }) => (
  <section className="panel grid grid-cols-1 gap-2">
    <h2>Puesta en marcha</h2>
    <p>{falta.length === 1 ? "Falta una cosa" : `Faltan ${falta.length} cosas`} para que te puedan pedir hora:</p>
    <ul>
      {falta.map((f) => (
        <li key={f.texto}>
          <a href={`#${f.donde}`} className="enlace inline-flex min-h-11 items-center">
            {f.texto}
          </a>
        </li>
      ))}
    </ul>
  </section>
);

function Conexion({ estado: e, aviso, vuelta }: { estado: EstadoConexion; aviso?: string; vuelta: string }) {
  const desconectar = (
    <Desplegable titulo="Desconectar">
      <p className="max-w-[65ch]">
        La herramienta dejará de ver tu agenda{esBeta() ? " y nadie podrá pedir sesiones hasta que conectes otra" : " y volverá al calendario de prueba"}.
        Los eventos que ya están en Google se quedan ahí.
      </p>
      <Formulario accion={accionDesconectar} boton="Desconectar Google Calendar" clase="boton boton-rec" />
    </Desplegable>
  );
  switch (e.tipo) {
    case "conectado":
      return (
        <>
          <p className="aviso aviso-firme">
            Conectado a <strong className="break-all">{e.nombre}</strong>. Lo que apuntes ahí como «Ocupado» quita huecos,
            y las sesiones aparecen solas.
          </p>
          {desconectar}
        </>
      );
    case "fallo":
      return (
        <>
          <p className="aviso">
            {aviso ?? e.mensaje} Mientras tanto, el cliente no puede pedir sesiones.
          </p>
          <Formulario accion={accionConectar} boton="Volver a conectar" enviando="Abriendo Google…" />
          {desconectar}
        </>
      );
    case "prueba":
      return (
        <>
          <p className="max-w-[65ch]">
            {esBeta() ? "Todavía nadie puede pedir sesiones." : "Ahora se usa un calendario de prueba."} Conecta el tuyo para
            que tus eventos quiten huecos y las sesiones aparezcan en él. Se usa el calendario principal de la cuenta que
            elijas.
          </p>
          {e.reservasActivas > 0 && (
            <p className="aviso">
              {e.reservasActivas === 1 ? "Hay 1 reserva activa, que se apuntará" : `Hay ${e.reservasActivas} reservas activas, que se apuntarán`}{" "}
              en tu calendario de verdad. Si son de prueba, vacía antes los datos.
            </p>
          )}
          {aviso && <p className="aviso">{aviso}</p>}
          <Formulario accion={accionConectar} boton="Conectar Google Calendar" enviando="Abriendo Google…" />
        </>
      );
    case "sin_credenciales":
      return (
        <p className="max-w-[65ch]">
          Ahora se usa un calendario de prueba. Para conectar el de verdad, sigue los pasos de{" "}
          <code>docs/conectar-google-calendar.md</code>. La dirección de vuelta que te pedirá Google es{" "}
          <code className="break-all select-all">{vuelta}</code>.
        </p>
      );
  }
}

function Opcion({ campo, etiqueta, valor, ayuda }: { campo: Regla; etiqueta: string; valor: number; ayuda?: string }) {
  const lista: (readonly [number, string])[] = [...OPCIONES[campo]];
  // Un valor de antes que ya no está en la lista se conserva hasta que elija otro.
  if (!lista.some(([v]) => v === valor)) {
    lista.push([valor, `${valor} ${campo === "margenMin" ? "minutos" : campo === "antelacionMaxDias" ? "días" : "horas"}`]);
    lista.sort(([x], [y]) => x - y);
  }
  return (
    <label className="grid content-start gap-1.5">
      <span className="font-semibold">{etiqueta}</span>
      <select key={valor} className="campo" name={campo} defaultValue={valor}>
        {lista.map(([v, texto]) => (
          <option key={v} value={v}>
            {texto}
          </option>
        ))}
      </select>
      {ayuda && <span className="text-base text-tenue">{ayuda}</span>}
    </label>
  );
}

function Campo({ nombre, etiqueta, valor, ayuda }: { nombre: string; etiqueta: string; valor: string; ayuda?: string }) {
  return (
    <label className="grid content-start gap-1.5">
      <span className="font-semibold">{etiqueta}</span>
      <input key={valor} className="campo" name={nombre} defaultValue={valor} />
      {ayuda && <span className="text-base text-tenue">{ayuda}</span>}
    </label>
  );
}

function Area({ nombre, etiqueta, valor, filas, ayuda }: { nombre: string; etiqueta: string; valor: string; filas: number; ayuda?: string }) {
  return (
    <label className="grid gap-1.5">
      <span className="font-semibold">{etiqueta}</span>
      <textarea key={valor} className="campo" name={nombre} rows={filas} defaultValue={valor} />
      {ayuda && <span className="text-base text-tenue">{ayuda}</span>}
    </label>
  );
}
