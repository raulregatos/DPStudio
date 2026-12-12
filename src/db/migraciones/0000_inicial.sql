CREATE TABLE "ajustes" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"estudio" text NOT NULL,
	"productor" text NOT NULL,
	"email_productor" text NOT NULL,
	"instagram" text NOT NULL,
	"direccion" text NOT NULL,
	"instrucciones_senal" text NOT NULL,
	"condiciones" text NOT NULL,
	"reglas" jsonb NOT NULL,
	"textos" jsonb DEFAULT '{}'::jsonb NOT NULL,
	CONSTRAINT "ajustes_una_fila" CHECK ("ajustes"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE "calendario_simulado" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"titulo" text NOT NULL,
	"inicio" timestamp with time zone NOT NULL,
	"fin" timestamp with time zone NOT NULL,
	"reserva_id" uuid,
	"firme" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "clientes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"nombre" text NOT NULL,
	"instagram" text NOT NULL,
	"creado_en" timestamp with time zone NOT NULL,
	CONSTRAINT "clientes_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "codigos_acceso" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"uso" text NOT NULL,
	"email" text NOT NULL,
	"hash" text NOT NULL,
	"creado_en" timestamp with time zone NOT NULL,
	"caduca_en" timestamp with time zone NOT NULL,
	"intentos" integer DEFAULT 0 NOT NULL,
	"usado_en" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "correos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clave" text NOT NULL,
	"reserva_id" uuid,
	"para" text NOT NULL,
	"asunto" text NOT NULL,
	"cuerpo" text NOT NULL,
	"botones" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"creado_en" timestamp with time zone NOT NULL,
	"enviado_en" timestamp with time zone,
	CONSTRAINT "correos_clave_unique" UNIQUE("clave")
);
--> statement-breakpoint
CREATE TABLE "entorno" (
	"clave" text PRIMARY KEY NOT NULL,
	"valor" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "historial_reserva" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reserva_id" uuid NOT NULL,
	"accion" text NOT NULL,
	"estado" text NOT NULL,
	"en" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reservas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"cliente_id" uuid NOT NULL,
	"tipo_sesion_id" uuid,
	"tipo_nombre" text NOT NULL,
	"precio_hora" integer,
	"descripcion" text NOT NULL,
	"referencia_url" text,
	"condiciones_aceptadas" text NOT NULL,
	"cancelacion_gratis_h" integer NOT NULL,
	"estado" text NOT NULL,
	"inicio" timestamp with time zone NOT NULL,
	"fin" timestamp with time zone NOT NULL,
	"fin_bloqueo" timestamp with time zone NOT NULL,
	"plazo_desde" timestamp with time zone NOT NULL,
	"vence_en" timestamp with time zone,
	"propuesta_pendiente" boolean DEFAULT false NOT NULL,
	"propuesta_senal" integer,
	"senal_importe" integer,
	"senal_declarada_en" timestamp with time zone,
	"senal_recibida_en" timestamp with time zone,
	"senal_destino" text,
	"confirmada_en" timestamp with time zone,
	"asistencia_en" timestamp with time zone,
	"recordatorio_en" timestamp with time zone,
	"sin_respuesta_en" timestamp with time zone,
	"aviso_mitad_en" timestamp with time zone,
	"aviso_simple_en" timestamp with time zone,
	"cancelada_por" text,
	"tardia" boolean DEFAULT false NOT NULL,
	"motivo" text,
	"causa" text,
	"version" integer DEFAULT 1 NOT NULL,
	"calendario_pendiente" boolean DEFAULT true NOT NULL,
	"desajuste" text,
	"creada_en" timestamp with time zone NOT NULL,
	CONSTRAINT "reservas_orden" CHECK ("reservas"."inicio" < "reservas"."fin" and "reservas"."fin" <= "reservas"."fin_bloqueo")
);
--> statement-breakpoint
CREATE TABLE "sesiones_productor" (
	"hash" text PRIMARY KEY NOT NULL,
	"caduca_en" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tipos_sesion" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nombre" text NOT NULL,
	"precio_hora" integer,
	"activo" boolean DEFAULT true NOT NULL,
	"orden" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "correos" ADD CONSTRAINT "correos_reserva_id_reservas_id_fk" FOREIGN KEY ("reserva_id") REFERENCES "public"."reservas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "historial_reserva" ADD CONSTRAINT "historial_reserva_reserva_id_reservas_id_fk" FOREIGN KEY ("reserva_id") REFERENCES "public"."reservas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservas" ADD CONSTRAINT "reservas_cliente_id_clientes_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clientes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservas" ADD CONSTRAINT "reservas_tipo_sesion_id_tipos_sesion_id_fk" FOREIGN KEY ("tipo_sesion_id") REFERENCES "public"."tipos_sesion"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "codigos_email" ON "codigos_acceso" USING btree ("uso","email","creado_en");--> statement-breakpoint
CREATE INDEX "correos_pendientes" ON "correos" USING btree ("enviado_en");--> statement-breakpoint
CREATE INDEX "historial_reserva_id" ON "historial_reserva" USING btree ("reserva_id","en");--> statement-breakpoint
CREATE INDEX "reservas_estado_inicio" ON "reservas" USING btree ("estado","inicio");--> statement-breakpoint
CREATE INDEX "reservas_cliente" ON "reservas" USING btree ("cliente_id");