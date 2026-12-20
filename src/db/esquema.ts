import { sql } from "drizzle-orm";
import {
  boolean, check, customType, foreignKey, index, integer, jsonb, pgTable, text, timestamp, unique, uniqueIndex, uuid,
} from "drizzle-orm/pg-core";
import type { Estado, Reglas } from "@/dominio/tipos";
import type { Causa, DestinoSenal } from "@/dominio/transiciones";

const fecha = (nombre: string) => timestamp(nombre, { withTimezone: true, mode: "date" });

const bytes = customType<{ data: Buffer; driverData: Uint8Array }>({
  dataType: () => "bytea",
  fromDriver: (v) => Buffer.from(v),
});

/** Una fila por estudio. Todo lo demás cuelga de ella: al borrarla, se borra. */
export const ajustes = pgTable(
  "ajustes",
  {
    id: integer("id").primaryKey().generatedByDefaultAsIdentity(),
    /** Su dirección en la web: dominio/slug. No cambia, porque estará en su bio. */
    slug: text("slug").notNull().unique(),
    /** Su cuenta de Google, con la que entra. El email puede cambiar; esto, no. */
    googleId: text("google_id").unique(),
    /** Permiso para su calendario, cifrado. */
    googlePermiso: text("google_permiso"),
    /** El calendario «Sesiones» que la web creó en su cuenta, y qué cuenta es. */
    calendarioId: text("calendario_id"),
    calendarioCuenta: text("calendario_cuenta"),
    creadoEn: fecha("creado_en").notNull().defaultNow(),
    ultimaEntradaEn: fecha("ultima_entrada_en"),
    /** Lo cierra quien administra la web: no se aceptan solicitudes nuevas. */
    suspendidoEn: fecha("suspendido_en"),
    /** Qué condiciones del servicio aceptó y cuándo. */
    condicionesServicio: text("condiciones_servicio"),
    condicionesServicioEn: fecha("condiciones_servicio_en"),
    estudio: text("estudio").notNull(),
    productor: text("productor").notNull(),
    emailProductor: text("email_productor").notNull(),
    instagram: text("instagram").notNull(),
    direccion: text("direccion").notNull(),
    /** Si no pide señales, no se habla de ellas en ningún sitio. */
    usaSenal: boolean("usa_senal").notNull().default(false),
    instruccionesSenal: text("instrucciones_senal").notNull(),
    /** Vacío, o igual que el texto de partida: se usan las condiciones automáticas. */
    condiciones: text("condiciones").notNull(),
    /** Cómo llegar, qué llevar… Va en el email de confirmación y en la página de la reserva. */
    notaConfirmacion: text("nota_confirmacion").notNull().default(""),
    /** Cómo llama a su pestaña de beats: en el enlace de la portada y de título. Vacío: el nombre de siempre. */
    enlaceTexto: text("enlace_texto").notNull().default(""),
    /** Ya no se usa: la portada lleva a la pestaña de beats. Se conserva por si hay que volver a la versión anterior. */
    enlaceUrl: text("enlace_url").notNull().default(""),
    /** Id de su carpeta pública de Google Drive con beats. Vacío: no hay pestaña de beats. */
    beatsCarpeta: text("beats_carpeta").notNull().default(""),
    /** Los beats de la carpeta se pueden descargar, diciendo quién. */
    beatsDescargas: boolean("beats_descargas").notNull().default(false),
    reglas: jsonb("reglas").$type<Reglas>().notNull(),
    /** Ya no se usa: los emails no se editan. Se conserva lo que hubiera. */
    textos: jsonb("textos").$type<Record<string, { asunto: string; cuerpo: string }>>().notNull().default({}),
  },
  (t) => [
    check("ajustes_slug", sql`${t.slug} ~ '^[a-z0-9][a-z0-9_-]{2,39}$'`),
    uniqueIndex("ajustes_email").on(sql`lower(${t.emailProductor})`),
  ],
);

const estudioId = () => integer("estudio_id").notNull().references(() => ajustes.id, { onDelete: "cascade" });

/** La foto de su página. Aparte de los ajustes, que se leen a todas horas. */
export const portada = pgTable("portada", {
  estudioId: integer("id").primaryKey().references(() => ajustes.id, { onDelete: "cascade" }),
  tipo: text("tipo").$type<"image/jpeg" | "image/webp">().notNull(),
  datos: bytes("datos").notNull(),
  ancho: integer("ancho").notNull(),
  alto: integer("alto").notNull(),
  /** Cambia con la foto: así el navegador puede guardarla para siempre. */
  version: text("version").notNull(),
});

export const tiposSesion = pgTable(
  "tipos_sesion",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    estudioId: estudioId(),
    nombre: text("nombre").notNull(),
    /** Céntimos por hora; si cobra por bloque, cada hora de más. Nulo: no se muestra precio. */
    precioHora: integer("precio_hora"),
    /** Si cobra por bloque: las primeras horas, y lo que cuestan. Nulos: por hora. */
    horasIncluidas: integer("horas_incluidas"),
    precioBloque: integer("precio_bloque"),
    activo: boolean("activo").notNull().default(true),
    orden: integer("orden").notNull().default(0),
  },
  (t) => [index("tipos_sesion_estudio").on(t.estudioId), unique("tipos_sesion_estudio_id").on(t.estudioId, t.id)],
);

/** Lo que el cliente puede añadir a una sesión al pedirla, como mezcla y máster. Cada sesión tiene los suyos. */
export const extras = pgTable(
  "extras",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    estudioId: estudioId(),
    /** De qué sesión es. Nulo solo si lo guardó la versión anterior, que no lo sabía: no se enseña. */
    tipoSesionId: uuid("tipo_sesion_id"),
    nombre: text("nombre").notNull(),
    /** Céntimos. Nulo: a consultar. */
    precio: integer("precio"),
    activo: boolean("activo").notNull().default(true),
    orden: integer("orden").notNull().default(0),
  },
  (t) => [
    index("extras_estudio").on(t.estudioId),
    // Con el estudio en la clave, un extra no puede colgar de la sesión de otro.
    foreignKey({ name: "extras_tipo_del_estudio", columns: [t.estudioId, t.tipoSesionId], foreignColumns: [tiposSesion.estudioId, tiposSesion.id] }).onDelete("cascade"),
  ],
);

/** Cada estudio tiene los suyos: la misma persona en dos estudios son dos clientes que no se conocen. */
export const clientes = pgTable(
  "clientes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    estudioId: estudioId(),
    email: text("email").notNull(),
    nombre: text("nombre").notNull(),
    instagram: text("instagram").notNull(),
    creadoEn: fecha("creado_en").notNull(),
  },
  (t) => [unique("clientes_estudio_email").on(t.estudioId, t.email), unique("clientes_estudio_id").on(t.estudioId, t.id)],
);

export const reservas = pgTable(
  "reservas",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    estudioId: estudioId(),
    clienteId: uuid("cliente_id").notNull(),
    tipoSesionId: uuid("tipo_sesion_id").references(() => tiposSesion.id, { onDelete: "set null" }),
    tipoNombre: text("tipo_nombre").notNull(),
    /** Los precios del momento en que se pidió: si el productor los cambia, esta reserva no. */
    precioHora: integer("precio_hora"),
    horasIncluidas: integer("horas_incluidas"),
    precioBloque: integer("precio_bloque"),
    extras: jsonb("extras").$type<{ nombre: string; precio: number | null }[]>().notNull().default([]),
    descripcion: text("descripcion").notNull(),
    /** Ya no se pide. Se conserva para las reservas que lo tienen. */
    referenciaUrl: text("referencia_url"),
    condicionesAceptadas: text("condiciones_aceptadas").notNull(),
    cancelacionGratisH: integer("cancelacion_gratis_h").notNull(),
    estado: text("estado").$type<Estado>().notNull(),
    inicio: fecha("inicio").notNull(),
    fin: fecha("fin").notNull(),
    /** Fin más el margen entre sesiones: lo que de verdad ocupa en la agenda. */
    finBloqueo: fecha("fin_bloqueo").notNull(),
    plazoDesde: fecha("plazo_desde").notNull(),
    venceEn: fecha("vence_en"),
    propuestaPendiente: boolean("propuesta_pendiente").notNull().default(false),
    propuestaSenal: integer("propuesta_senal"),
    senalImporte: integer("senal_importe"),
    senalDeclaradaEn: fecha("senal_declarada_en"),
    senalRecibidaEn: fecha("senal_recibida_en"),
    senalDestino: text("senal_destino").$type<DestinoSenal>(),
    confirmadaEn: fecha("confirmada_en"),
    asistenciaEn: fecha("asistencia_en"),
    recordatorioEn: fecha("recordatorio_en"),
    sinRespuestaEn: fecha("sin_respuesta_en"),
    avisoMitadEn: fecha("aviso_mitad_en"),
    avisoSimpleEn: fecha("aviso_simple_en"),
    canceladaPor: text("cancelada_por").$type<"cliente" | "productor">(),
    tardia: boolean("tardia").notNull().default(false),
    motivo: text("motivo"),
    causa: text("causa").$type<Causa>(),
    /** Sube con cada cambio: da una clave única a los avisos. */
    version: integer("version").notNull().default(1),
    calendarioPendiente: boolean("calendario_pendiente").notNull().default(true),
    desajuste: text("desajuste").$type<"borrado" | "movido">(),
    creadaEn: fecha("creada_en").notNull(),
  },
  (t) => [
    check("reservas_orden", sql`${t.inicio} < ${t.fin} and ${t.fin} <= ${t.finBloqueo}`),
    // El cliente tiene que ser del mismo estudio: lo impide la base de datos, no solo el código.
    foreignKey({ name: "reservas_cliente_del_estudio", columns: [t.estudioId, t.clienteId], foreignColumns: [clientes.estudioId, clientes.id] }).onDelete("cascade"),
    index("reservas_estudio_estado_inicio").on(t.estudioId, t.estado, t.inicio),
    index("reservas_cliente").on(t.clienteId),
  ],
);

export const historialReserva = pgTable(
  "historial_reserva",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reservaId: uuid("reserva_id").notNull().references(() => reservas.id, { onDelete: "cascade" }),
    accion: text("accion").notNull(),
    estado: text("estado").$type<Estado>().notNull(),
    en: fecha("en").notNull(),
  },
  (t) => [index("historial_reserva_id").on(t.reservaId, t.en)],
);

export const correos = pgTable(
  "correos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Nulo: es del servicio, no de un estudio. */
    estudioId: integer("estudio_id").references(() => ajustes.id, { onDelete: "cascade" }),
    /** Evita enviar dos veces el mismo aviso. */
    clave: text("clave").notNull().unique(),
    reservaId: uuid("reserva_id").references(() => reservas.id, { onDelete: "cascade" }),
    para: text("para").notNull(),
    asunto: text("asunto").notNull(),
    cuerpo: text("cuerpo").notNull(),
    botones: jsonb("botones").$type<{ texto: string; url: string }[]>().notNull().default([]),
    creadoEn: fecha("creado_en").notNull(),
    enviadoEn: fecha("enviado_en"),
  },
  (t) => [index("correos_pendientes").on(t.enviadoEn)],
);

export const codigosAcceso = pgTable(
  "codigos_acceso",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Nulo: entra quien administra la web, que puede no tener estudio. */
    estudioId: integer("estudio_id").references(() => ajustes.id, { onDelete: "cascade" }),
    uso: text("uso").$type<"cliente" | "descarga" | "productor">().notNull(),
    email: text("email").notNull(),
    hash: text("hash").notNull(),
    creadoEn: fecha("creado_en").notNull(),
    caducaEn: fecha("caduca_en").notNull(),
    intentos: integer("intentos").notNull().default(0),
    usadoEn: fecha("usado_en"),
  },
  (t) => [index("codigos_email").on(t.estudioId, t.uso, t.email, t.creadoEn)],
);

/** Un artista que ya ha dicho quién es para descargar beats de ese estudio. Solo se guarda la huella de su clave. */
export const sesionesCliente = pgTable(
  "sesiones_cliente",
  {
    hash: text("hash").primaryKey(),
    estudioId: estudioId(),
    clienteId: uuid("cliente_id").notNull(),
    /** Lo que aceptó al identificarse. Cada descarga se lleva una copia. */
    condiciones: text("condiciones").notNull(),
    caducaEn: fecha("caduca_en").notNull(),
  },
  (t) => [
    foreignKey({ name: "sesiones_cliente_del_estudio", columns: [t.estudioId, t.clienteId], foreignColumns: [clientes.estudioId, clientes.id] }).onDelete("cascade"),
    index("sesiones_cliente_cliente").on(t.clienteId),
  ],
);

/** Quién ha pedido descargar cada beat, y cuándo. El beat está en Drive: si se borra de allí, esto se queda. */
export const descargas = pgTable(
  "descargas",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    estudioId: estudioId(),
    clienteId: uuid("cliente_id").notNull(),
    beatId: text("beat_id").notNull(),
    /** Cómo se llamaba el archivo en ese momento. */
    archivo: text("archivo").notNull(),
    condiciones: text("condiciones").notNull(),
    en: fecha("en").notNull(),
    /** Cuándo entró en el resumen diario del productor. */
    avisadaEn: fecha("avisada_en"),
  },
  (t) => [
    foreignKey({ name: "descargas_cliente_del_estudio", columns: [t.estudioId, t.clienteId], foreignColumns: [clientes.estudioId, clientes.id] }).onDelete("cascade"),
    index("descargas_estudio_en").on(t.estudioId, t.en),
    index("descargas_cliente").on(t.clienteId, t.beatId),
  ],
);

export const sesionesProductor = pgTable("sesiones_productor", {
  hash: text("hash").primaryKey(),
  /** De quién es el panel que abre. Nulo: solo administra la web. */
  estudioId: integer("estudio_id").references(() => ajustes.id, { onDelete: "cascade" }),
  /** Con qué email administra la web, si lo hace. Al cambiar EMAIL_ADMIN, las sesiones del anterior dejan de valer. */
  admin: text("admin"),
  caducaEn: fecha("caduca_en").notNull(),
});

/** Un enlace de un solo uso para abrir un estudio. */
export const invitaciones = pgTable("invitaciones", {
  id: uuid("id").primaryKey().defaultRandom(),
  hash: text("hash").notNull().unique(),
  /** Para quién es. Solo lo ve quien administra. */
  nota: text("nota").notNull(),
  creadaEn: fecha("creada_en").notNull(),
  caducaEn: fecha("caduca_en").notNull(),
  /** Con qué cuenta de Google la ha abierto, mientras elige su dirección. */
  googleId: text("google_id"),
  email: text("email"),
  altaHash: text("alta_hash").unique(),
  usadaEn: fecha("usada_en"),
  estudioId: integer("estudio_id").references(() => ajustes.id, { onDelete: "set null" }),
});

/** Sustituye a Google Calendar mientras la herramienta funciona en local. */
export const calendarioSimulado = pgTable("calendario_simulado", {
  /** Los eventos de una reserva usan el id de la reserva: guardar dos veces no duplica. */
  id: uuid("id").primaryKey().defaultRandom(),
  estudioId: estudioId(),
  titulo: text("titulo").notNull(),
  inicio: fecha("inicio").notNull(),
  fin: fecha("fin").notNull(),
  reservaId: uuid("reserva_id"),
  firme: boolean("firme").notNull().default(true),
});

/** Valores internos: clave de los enlaces, reloj de pruebas y avisos de conexión. */
export const entorno = pgTable("entorno", { clave: text("clave").primaryKey(), valor: text("valor").notNull() });
