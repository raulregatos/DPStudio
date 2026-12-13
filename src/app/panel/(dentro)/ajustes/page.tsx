import { Desplegable, Formulario } from "@/componentes/formulario";
import { DIAS, leerTipos, NUMEROS } from "@/servicios/ajustes";
import { direccionDeVuelta, estadoConexion, type EstadoConexion } from "@/servicios/conexion";
import { esBeta, esPrueba, leerAjustes } from "@/servicios/contexto";
import { PLANTILLAS, type Plantilla } from "@/servicios/plantillas";
import { leerAvisoGoogle, paginaDelProductor } from "@/servicios/sesion-web";
import type { Horario } from "@/dominio/tipos";
import { accionConectar, accionDesconectar, accionEstudio, accionReglas, accionTexto, accionTipo } from "./acciones";

export const dynamic = "force-dynamic";

const HORAS = Array.from({ length: 49 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);
const euros = (c: number | null) => (c === null ? "" : (c / 100).toFixed(c % 100 ? 2 : 0).replace(".", ","));

export default async function Ajustes() {
  const ctx = await paginaDelProductor("/panel/ajustes");
  const a = await leerAjustes(ctx.db);
  const tipos = await leerTipos(ctx);
  const [conexion, avisoGoogle] = await Promise.all([estadoConexion(ctx), leerAvisoGoogle()]);
  const respuestaInstagram = `¡Hola! Gracias por escribir 🎙️\nSi quieres sesión en el estudio, mira los huecos libres y haz tu solicitud aquí:\n${ctx.urlBase}\nTe confirmo yo personalmente. Si es por otra cosa, cuéntame por aquí y te leo en cuanto pueda.`;
  return (
    <div className="grid grid-cols-1">
      <h1 className="mb-6">Ajustes</h1>

      <section className="panel grid grid-cols-1 gap-5">
        <h2>Google Calendar</h2>
        <Conexion estado={conexion} aviso={avisoGoogle} vuelta={direccionDeVuelta(ctx)} />
      </section>

      <section className="panel grid grid-cols-1 gap-5">
        <h2>Respuesta automática de Instagram</h2>
        <p className="max-w-[65ch]">
          Copia este mensaje en la respuesta instantánea de tu cuenta profesional, desde Meta Business Suite. Pon también
          el enlace en tu bio.
        </p>
        {(esPrueba() || new URL(ctx.urlBase).hostname === "localhost") && (
          <p className="aviso">
            Todavía no lo copies: la web está en pruebas, solo para gente de confianza.
          </p>
        )}
        <p className="max-w-[65ch] border border-tinta p-4 whitespace-pre-line select-all">{respuestaInstagram}</p>
      </section>

      <section className="panel grid grid-cols-1 gap-5">
        <h2>Tu estudio</h2>
        <Formulario accion={accionEstudio} boton="Guardar estudio">
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo nombre="estudio" etiqueta="Nombre del estudio" valor={a.estudio} />
            <Campo nombre="productor" etiqueta="Tu nombre" valor={a.productor} />
            <Campo nombre="email" etiqueta="Email" valor={a.emailProductor} tipo="email" ayuda="Aquí llegan los avisos y el enlace para entrar." />
            <Campo nombre="instagram" etiqueta="Instagram" valor={`@${a.instagram}`} ayuda="Para que el cliente pueda escribirte." />
          </div>
          <Campo nombre="direccion" etiqueta="Dirección" valor={a.direccion} />
          <Area nombre="instrucciones" etiqueta="Cómo enviar la señal" valor={a.instruccionesSenal} filas={2} />
          <Area
            nombre="condiciones"
            etiqueta="Condiciones de cancelación"
            valor={a.condiciones}
            filas={5}
            ayuda="{horas} se cambia por el plazo de cancelación con devolución."
          />
        </Formulario>
      </section>

      <section className="panel grid grid-cols-1 gap-5">
        <h2>Tipos de sesión</h2>
        {[...tipos, null].map((s) => (
          <div key={s?.id ?? `nuevo-${tipos.length}`} className="border-t border-tinta pt-4">
            <Formulario accion={accionTipo.bind(null, s?.id ?? null)} boton={s ? "Guardar" : "Añadir tipo de sesión"} clase="boton boton-claro">
              <div className="grid items-end gap-4 sm:grid-cols-[1fr_10rem_auto]">
                <Campo nombre="nombre" etiqueta={s ? "Nombre" : "Nombre del nuevo tipo"} valor={s?.nombre ?? ""} />
                <Campo nombre="precio" etiqueta="Euros por hora" valor={euros(s?.precioHora ?? null)} opcional />
                {s && (
                  <label className="flex min-h-12 items-center gap-2">
                    <input type="checkbox" name="activo" defaultChecked={s.activo} className="size-5" />
                    Se puede pedir
                  </label>
                )}
              </div>
            </Formulario>
          </div>
        ))}
        <p className="text-tenue">Si dejas el precio vacío, el cliente no lo verá.</p>
      </section>

      <section className="panel grid grid-cols-1 gap-5">
        <h2>Horario y plazos</h2>
        <p className="max-w-[65ch]">Las reservas que ya existen conservan el plazo que tengan en marcha y las condiciones de cancelación que aceptó el cliente.</p>
        <Formulario accion={accionReglas} boton="Guardar horario y plazos">
          <div className="grid gap-2">
            {DIAS.map((dia, i) => {
              const clave = String(i + 1) as keyof Horario;
              const f = a.reglas.horario[clave];
              return (
                <div key={dia} className="grid grid-cols-[1fr_auto_auto] items-center gap-2 sm:grid-cols-[10rem_auto_auto_1fr]">
                  <label className="flex min-h-11 items-center gap-2">
                    <input type="checkbox" name={`abre${clave}`} defaultChecked={f !== null} className="size-5" />
                    {dia}
                  </label>
                  <Hora nombre={`desde${clave}`} etiqueta={`${dia}, apertura`} valor={f?.desde ?? "11:00"} horas={HORAS.slice(0, -1)} />
                  <Hora nombre={`hasta${clave}`} etiqueta={`${dia}, cierre`} valor={f?.hasta ?? "21:00"} horas={HORAS.slice(1)} />
                </div>
              );
            })}
          </div>
          <div className="grid gap-x-8 gap-y-3 pt-3 sm:grid-cols-2">
            {NUMEROS.map(({ campo, etiqueta, unidad, min, max }) => (
              <label key={campo} className="grid gap-1">
                <span className="font-semibold">{etiqueta}</span>
                <span className="flex items-center gap-2">
                  <input
                    className="campo !w-24 tabular-nums"
                    type="number"
                    name={campo}
                    min={min}
                    max={max}
                    step={1}
                    required
                    defaultValue={a.reglas[campo]}
                  />
                  {unidad}
                </span>
              </label>
            ))}
          </div>
        </Formulario>
      </section>

      <section className="panel grid grid-cols-1 gap-5">
        <h2>Mensajes</h2>
        <p className="max-w-[65ch]">
          Los campos entre llaves, como {"{nombre}"}, se rellenan solos. Los botones se añaden al final del mensaje.
        </p>
        {(["cliente", "productor"] as const).map((para) => (
          <div key={para} className="grid grid-cols-1">
            <h3 className="mb-2 font-semibold">{para === "cliente" ? "Para el cliente" : "Para ti"}</h3>
            {(Object.keys(PLANTILLAS) as Plantilla[])
              .filter((p) => PLANTILLAS[p].para === para)
              .map((p) => {
                const texto = a.textos[p] ?? PLANTILLAS[p];
                return (
                  <Desplegable key={p} titulo={`${PLANTILLAS[p].titulo}${a.textos[p] ? " (cambiado)" : ""}`}>
                    <Formulario accion={accionTexto.bind(null, p)} boton="Guardar mensaje">
                      <Campo nombre="asunto" etiqueta="Asunto" valor={texto.asunto} />
                      <Area nombre="cuerpo" etiqueta="Mensaje" valor={texto.cuerpo} filas={7} />
                      {a.textos[p] && (
                        <label className="flex items-center gap-2">
                          <input type="checkbox" name="original" className="size-5" />
                          Volver al texto original
                        </label>
                      )}
                    </Formulario>
                  </Desplegable>
                );
              })}
          </div>
        ))}
      </section>
    </div>
  );
}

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

function Campo({
  nombre, etiqueta, valor, ayuda, tipo = "text", opcional = false,
}: { nombre: string; etiqueta: string; valor: string; ayuda?: string; tipo?: string; opcional?: boolean }) {
  return (
    <label className="grid content-start gap-1.5">
      <span className="font-semibold">{etiqueta}</span>
      <input key={valor} className="campo" type={tipo} name={nombre} defaultValue={valor} required={!opcional} />
      {ayuda && <span className="text-base text-tenue">{ayuda}</span>}
    </label>
  );
}

function Area({ nombre, etiqueta, valor, filas, ayuda }: { nombre: string; etiqueta: string; valor: string; filas: number; ayuda?: string }) {
  return (
    <label className="grid gap-1.5">
      <span className="font-semibold">{etiqueta}</span>
      <textarea key={valor} className="campo" name={nombre} rows={filas} defaultValue={valor} required />
      {ayuda && <span className="text-base text-tenue">{ayuda}</span>}
    </label>
  );
}

function Hora({ nombre, etiqueta, valor, horas }: { nombre: string; etiqueta: string; valor: string; horas: string[] }) {
  return (
    <select key={valor} className="campo !w-auto" name={nombre} aria-label={etiqueta} defaultValue={valor}>
      {horas.map((h) => (
        <option key={h}>{h}</option>
      ))}
    </select>
  );
}
