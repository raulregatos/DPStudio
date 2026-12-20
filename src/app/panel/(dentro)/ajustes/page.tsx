import Link from "next/link";
import { CambiarEmail, Extras, FormularioAjustes, HorarioSemanal, Senal, Sesiones } from "@/componentes/ajustes";
import { Foto } from "@/componentes/foto-portada";
import { Desplegable, Formulario } from "@/componentes/formulario";
import { OPCIONES, type Regla } from "@/dominio/tipos";
import { leerExtras, leerPortada, leerTipos } from "@/servicios/ajustes";
import { enlacePagina } from "@/servicios/avisos";
import { direccionDeVuelta, estadoConexion, type EstadoConexion } from "@/servicios/conexion";
import { esBeta, esPrototipo, leerAjustes } from "@/servicios/contexto";
import { faltaPorHacer, type Falta } from "@/servicios/puesta";
import { condicionesAutomaticas, condicionesPropias, conHoras } from "@/servicios/reservas";
import { leerAvisoEntrada, leerAvisoGoogle, paginaDelProductor } from "@/servicios/sesion-web";
import { accionUnirGoogle } from "@/app/entrar/acciones";
import { BotonGoogle } from "@/componentes/boton-google";
import { SoloNavegador } from "@/componentes/solo-navegador";
import { Titular } from "@/componentes/texto-servicio";
import { ORDEN_DE_TAGS } from "@/dominio/beats";
import { SERVICIO } from "@/dominio/servicio";
import { leerCredenciales } from "@/integraciones/google";
import { claveDrive } from "@/integraciones/drive";
import { beatsDelEstudio, enlaceDeCarpeta, type BeatVisible } from "@/servicios/beats";
import { accionAjustes, accionCerrar, accionCodigoEmail, accionConectar, accionDesconectar, accionEmail } from "./acciones";

export const dynamic = "force-dynamic";

const euros = (c: number | null) => (c === null ? "" : (c / 100).toFixed(c % 100 ? 2 : 0).replace(".", ","));

export default async function Ajustes() {
  const ctx = await paginaDelProductor("/panel/ajustes");
  const a = await leerAjustes(ctx);
  const [tipos, extras, foto, falta, conexion, avisoGoogle, avisoEntrada] = await Promise.all([
    leerTipos(ctx), leerExtras(ctx), leerPortada(ctx), faltaPorHacer(ctx, a), estadoConexion(ctx), leerAvisoGoogle(), leerAvisoEntrada(),
  ]);
  const beats = a.beatsCarpeta ? await beatsDelEstudio(ctx, a) : [];
  const regla = (campo: Regla, etiqueta: string, ayuda?: string) => (
    <Opcion campo={campo} etiqueta={etiqueta} valor={a.reglas[campo]} ayuda={ayuda} />
  );
  const pagina = enlacePagina(ctx, a);
  const respuestaInstagram = `¡Hola! Gracias por escribir 🎙️\nSi quieres sesión en el estudio, mira los huecos libres y haz tu solicitud aquí:\n${pagina}\nTe confirmo yo personalmente. Si es por otra cosa, cuéntame por aquí y te leo en cuanto pueda.`;
  // Solo va arriba cuando hay que hacer algo con él. Mientras funciona, al final.
  const atento = conexion.tipo === "fallo" || conexion.tipo === "renovar" || (esBeta() && conexion.tipo === "prueba") || avisoGoogle !== undefined;
  const calendario = (
    <section id="calendario" className="panel grid grid-cols-1 gap-4">
      <h2>Google Calendar</h2>
      <Conexion estado={conexion} aviso={avisoGoogle} vuelta={direccionDeVuelta(ctx)} />
    </section>
  );

  return (
    <div className="grid grid-cols-1">
      <h1 className="mb-6">Ajustes</h1>
      {a.suspendidoEn && <p className="aviso mb-6">Tu estudio está suspendido y no recibe solicitudes nuevas. Escribe a quien te invitó.</p>}
      {falta.length > 0 ? (
        <PuestaEnMarcha falta={falta} />
      ) : (
        <section className="panel grid grid-cols-1 gap-2">
          <h2>Tu página</h2>
          <p className="break-all">
            <a className="enlace" href={`/${a.slug}`} target="_blank">
              {pagina.replace(/^https?:\/\//, "")}
            </a>
          </p>
          <p className="text-tenue">Es el enlace para tus artistas: el que va en tu bio de Instagram.</p>
        </section>
      )}
      {atento && calendario}

      <FormularioAjustes accion={accionAjustes}>
        <section id="sesiones" className="panel grid grid-cols-1 gap-4">
          <h2>Sesiones y precios</h2>
          <Sesiones
            iniciales={tipos.map((s) => ({
              id: s.id,
              nombre: s.nombre,
              forma: s.horasIncluidas === null ? "hora" : "bloque",
              precio: euros(s.precioHora),
              horas: String(s.horasIncluidas ?? 2),
              bloque: euros(s.precioBloque),
            }))}
          />
          <p className="max-w-[65ch] text-tenue">
            Por bloque: las primeras horas por un precio, y cada hora más se suma. El cliente pide al menos esas horas. Si dejas el precio vacío, el cliente no lo ve.
          </p>
        </section>

        <section id="extras" className="panel grid grid-cols-1 gap-4">
          <h2>Extras al reservar</h2>
          <p className="max-w-[65ch] text-tenue">
            Lo que tus artistas pueden añadir a su sesión al pedirla, como mezcla y máster. Si dejas el precio vacío, sale como
            «a consultar».
          </p>
          <Extras iniciales={extras.map((e) => ({ id: e.id, nombre: e.nombre, precio: euros(e.precio) }))} />
        </section>

        <section id="horario" className="panel grid grid-cols-1 gap-4">
          <h2>Cuándo abres</h2>
          <HorarioSemanal horario={a.reglas.horario} />
          <div className="grid gap-4 sm:grid-cols-3">
            {regla("duracionMinH", "Sesión mínima")}
            {regla("margenMin", "Descanso entre sesiones")}
            {regla("antelacionMinH", "Pueden pedirte hora hasta", "Con poca antelación tendrás menos tiempo para responder: la mitad del que falte.")}
          </div>
          <p className="max-w-[65ch] text-tenue">
            ¿Vacaciones o un día libre? Apúntalo en tu Google Calendar y márcalo como «Ocupado». Los eventos de todo el día
            se crean como «Disponible», y así no cierran nada.
          </p>
        </section>

        <section id="senal" className="panel grid grid-cols-1 gap-4">
          <h2>Cancelaciones y señal</h2>
          <div className="grid gap-4 sm:grid-cols-2">{regla("cancelacionGratisH", "Pueden cancelar hasta", "Después ya no pueden desde la web. Tú puedes cancelar siempre.")}</div>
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
          <h2>Qué se ve en tu página</h2>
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
          {claveDrive() && (
            <Campo
              nombre="beats_carpeta"
              etiqueta="Carpeta de beats en Google Drive (opcional)"
              valor={enlaceDeCarpeta(a.beatsCarpeta)}
              ayuda={
                !a.beatsCarpeta ? (
                  "Compártela en Drive con «Cualquier persona con el enlace» y pega aquí ese enlace. Tus clientes escucharán los audios en tu página."
                ) : beats === null ? (
                  "Ahora mismo Google no responde. Tus clientes verán los beats en cuanto vuelva."
                ) : (
                  <>
                    {beats.length === 1 ? "Se ve 1 audio" : `Se ven ${beats.length} audios`} en{" "}
                    <a className="enlace" href={`/${a.slug}/beats`} target="_blank" rel="noreferrer">
                      tu pestaña de beats
                    </a>
                    . Lo que subas o borres en la carpeta aparece en unos 10 minutos.
                  </>
                )
              }
            />
          )}
          {claveDrive() && (
            <Campo
              nombre="enlace_texto"
              etiqueta="Nombre de la pestaña de beats (opcional)"
              valor={a.enlaceTexto}
              ayuda="Sale en el enlace de tu portada y de título en la pestaña. Si lo dejas vacío, el enlace dice «Escuchar beats»."
            />
          )}
          {claveDrive() && (
            <div className="grid gap-1.5">
              <input type="hidden" name="beats_descargas_enviado" value="1" />
              <label className="flex min-h-11 w-fit items-center gap-2 font-semibold">
                <input key={String(a.beatsDescargas)} type="checkbox" name="beats_descargas" className="size-5" defaultChecked={a.beatsDescargas} />
                Permitir descargas
              </label>
              <p className="max-w-[65ch] text-tenue">
                Cada artista confirma su email antes de descargar, y tú ves quién ha sido en{" "}
                <Link className="enlace" href="/panel/descargas">
                  Descargas
                </Link>
                . Vale para toda la carpeta: si un beat no se debe descargar, sácalo de ella. Como la carpeta es pública, quien
                tenga su enlace de Drive puede bajarlos de allí sin que quede apuntado.
              </p>
            </div>
          )}
          {beats && beats.length > 0 && <LecturaDeBeats beats={beats} />}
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
              ayuda={`Si lo dejas vacío, el cliente lee: «${conHoras(condicionesAutomaticas(a), a.reglas.cancelacionGratisH)}»`}
            />
          </Desplegable>
        </div>
      </FormularioAjustes>

      <section id="cuenta" className="panel panel-seguido grid grid-cols-1 gap-4">
        <h2>Tu cuenta</h2>
        {avisoEntrada && <p className="aviso">{avisoEntrada}</p>}
        <p className="max-w-[65ch]">
          Recibes los avisos en <strong className="break-all">{a.emailProductor}</strong>.
          {a.googleId ? " Entras con tu cuenta de Google." : " Entras con un enlace que te llega ahí."}
        </p>
        {!a.googleId && leerCredenciales() && (
          <div className="grid gap-3">
            <p className="max-w-[65ch]">Para no esperar al email, entra también con Google:</p>
            <SoloNavegador><BotonGoogle accion={accionUnirGoogle} /></SoloNavegador>
          </div>
        )}
        <div>
          <Desplegable titulo="Cambiar el email">
            <CambiarEmail pedir={accionCodigoEmail} cambiar={accionEmail} />
          </Desplegable>
          <Desplegable titulo="Respuesta automática de Instagram">
            <p className="max-w-[65ch]">Copia este mensaje en la respuesta instantánea de tu cuenta profesional, desde Meta Business Suite.</p>
            {(esPrototipo() || new URL(ctx.urlBase).hostname === "localhost") && (
              <p className="aviso">Todavía no lo copies: la web está en pruebas, solo para gente de confianza.</p>
            )}
            <p className="max-w-[65ch] border border-linea p-4 whitespace-pre-line select-all">{respuestaInstagram}</p>
          </Desplegable>
          <Desplegable titulo="Descargar mis datos o cerrar el estudio">
            <p className="max-w-[65ch]">El archivo lleva tus ajustes, tus clientes y todas tus reservas.</p>
            <a className="boton boton-claro w-full sm:w-fit" href="/panel/datos" download>
              Descargar mis datos
            </a>
            <p className="max-w-[65ch] pt-3">
              Al cerrar el estudio se borra todo: tu página, tus clientes y tus reservas. <strong>No se puede deshacer.</strong>{" "}
              El calendario «Sesiones» se queda en tu cuenta de Google.
            </p>
            <Formulario accion={accionCerrar} boton="Cerrar el estudio y borrarlo todo" enviando="Borrando…" clase="boton boton-rec">
              <label className="grid gap-1.5">
                <span className="font-semibold">Para confirmarlo, escribe «{a.slug}»</span>
                <input className="campo" name="confirmo" autoCapitalize="none" autoComplete="off" spellCheck={false} required />
              </label>
            </Formulario>
          </Desplegable>
        </div>
      </section>
      {!atento && calendario}
      <section className="panel grid grid-cols-1 gap-2">
        <h2>¿Algo no va?</h2>
        <p className="max-w-[65ch]">
          Escribe a <Titular asunto={`${SERVICIO}: algo no va en ${a.estudio}`} />. Di qué estabas haciendo y, si puedes, añade una captura.
        </p>
        <p className="max-w-[65ch] text-tenue">Si la web no abre, tus sesiones confirmadas siguen en tu Google Calendar.</p>
      </section>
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

/** Google avisa de que la aplicación no está verificada. Sin explicarlo, lo normal es echarse atrás. */
const Conectar = ({ boton }: { boton: string }) => (
  <SoloNavegador>
    <div className="grid gap-3">
      <p className="font-semibold">Qué verás en Google</p>
      <ol className="grid max-w-[65ch] list-decimal gap-2 pl-5">
        <li>Elige la cuenta en la que llevas tu agenda. Solo cuenta su calendario principal: lo que apuntes en otro no quita huecos.</li>
        <li>
          Saldrá el aviso «Google no ha verificado esta aplicación». Es normal: todavía está en pruebas. Pulsa{" "}
          <strong>Configuración avanzada</strong> y después el enlace que empieza por <strong>Ir a</strong>.
        </li>
        <li>Deja marcadas las dos casillas del calendario y continúa.</li>
      </ol>
    </div>
    <Formulario accion={accionConectar} boton={boton} enviando="Abriendo Google…" />
  </SoloNavegador>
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
            Conectado a <strong className="break-all">{e.cuenta}</strong>. Lo que apuntes ahí como «Ocupado» quita huecos, sin
            que la web sepa qué es. Las reservas se apuntan solas en el calendario «{e.calendario}».
          </p>
          {desconectar}
        </>
      );
    case "renovar":
      return (
        <>
          <p className="max-w-[65ch]">
            Hay que conectarlo otra vez. Ahora la web pide menos permisos: solo ve cuándo estás ocupado, no con qué. Las
            reservas pasan a un calendario propio, «Sesiones», que aparece junto a los tuyos. <strong>Hasta entonces, nadie puede pedirte hora.</strong>
          </p>
          {aviso && <p className="aviso">{aviso}</p>}
          <Conectar boton="Conectar Google Calendar" />
        </>
      );
    case "fallo":
      return (
        <>
          <p className="aviso">
            {aviso ?? e.mensaje} Mientras tanto, el cliente no puede pedir sesiones.
          </p>
          <Conectar boton="Volver a conectar" />
          {desconectar}
        </>
      );
    case "prueba":
      return (
        <>
          <p className="max-w-[65ch]">
            {esBeta() ? "Todavía nadie puede pedir sesiones." : "Ahora se usa un calendario de prueba."} Conecta el tuyo para
            que tus eventos quiten huecos. La web solo ve cuándo estás ocupado, no con qué, y apunta las reservas en un
            calendario nuevo, «Sesiones», que aparece junto a los tuyos.
          </p>
          {e.reservasActivas > 0 && (
            <p className="aviso">
              {e.reservasActivas === 1 ? "Hay 1 reserva activa, que se apuntará" : `Hay ${e.reservasActivas} reservas activas, que se apuntarán`}{" "}
              en tu calendario de verdad. Si son de prueba, vacía antes los datos.
            </p>
          )}
          {aviso && <p className="aviso">{aviso}</p>}
          <Conectar boton="Conectar Google Calendar" />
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

function Campo({ nombre, etiqueta, valor, ayuda }: { nombre: string; etiqueta: string; valor: string; ayuda?: React.ReactNode }) {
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

/** Lo que la web lee del nombre de cada archivo, para que el productor vea qué renombrar. */
function LecturaDeBeats({ beats }: { beats: BeatVisible[] }) {
  const sinTag = beats.filter((b) => b.tag === null).length;
  const sinTempo = beats.filter((b) => b.bpm === null).length;
  return (
    <Desplegable titulo="Cómo se leen tus beats">
      <p className="max-w-[65ch]">
        La web saca el título, el tempo, el tono y el tag del nombre del archivo.{" "}
        {sinTag + sinTempo === 0
          ? "Ahora mismo los lee todos bien."
          : `${sinTag === 1 ? "1 beat no tiene tag" : `${sinTag} beats no tienen tag`} y ${sinTempo === 1 ? "1 no tiene tempo" : `${sinTempo} no tienen tempo`} (en rojo).`}{" "}
        Para que lo lea, pon en el nombre una de estas palabras: {ORDEN_DE_TAGS.join(", ")}. Y el tempo
        como número, por ejemplo «Trap 140 Am».
      </p>
      <ul className="grid">
        {beats.map((b) => (
          <li key={b.id} className="grid gap-0.5 border-b border-linea py-2 text-sm">
            <span className="break-all text-tenue">{b.archivo}</span>
            <span>
              <strong>{b.titulo}</strong> · <span className={b.bpm === null ? "text-rojo-letra" : undefined}>{b.bpm === null ? "sin tempo" : `${b.bpm} BPM`}</span>
              {b.tono && ` · ${b.tono}`} · <span className={b.tag === null ? "text-tenue" : undefined}>{b.tag ?? "sin tag"}</span>
            </span>
          </li>
        ))}
      </ul>
    </Desplegable>
  );
}
