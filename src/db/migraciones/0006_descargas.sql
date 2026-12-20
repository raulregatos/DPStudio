CREATE TABLE "descargas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"estudio_id" integer NOT NULL,
	"cliente_id" uuid NOT NULL,
	"beat_id" text NOT NULL,
	"archivo" text NOT NULL,
	"condiciones" text NOT NULL,
	"en" timestamp with time zone NOT NULL,
	"avisada_en" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "sesiones_cliente" (
	"hash" text PRIMARY KEY NOT NULL,
	"estudio_id" integer NOT NULL,
	"cliente_id" uuid NOT NULL,
	"condiciones" text NOT NULL,
	"caduca_en" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ajustes" ADD COLUMN "beats_descargas" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "descargas" ADD CONSTRAINT "descargas_estudio_id_ajustes_id_fk" FOREIGN KEY ("estudio_id") REFERENCES "public"."ajustes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "descargas" ADD CONSTRAINT "descargas_cliente_del_estudio" FOREIGN KEY ("estudio_id","cliente_id") REFERENCES "public"."clientes"("estudio_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sesiones_cliente" ADD CONSTRAINT "sesiones_cliente_estudio_id_ajustes_id_fk" FOREIGN KEY ("estudio_id") REFERENCES "public"."ajustes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sesiones_cliente" ADD CONSTRAINT "sesiones_cliente_del_estudio" FOREIGN KEY ("estudio_id","cliente_id") REFERENCES "public"."clientes"("estudio_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "descargas_estudio_en" ON "descargas" USING btree ("estudio_id","en");--> statement-breakpoint
CREATE INDEX "descargas_cliente" ON "descargas" USING btree ("cliente_id","beat_id");--> statement-breakpoint
CREATE INDEX "sesiones_cliente_cliente" ON "sesiones_cliente" USING btree ("cliente_id");--> statement-breakpoint
ALTER TABLE "descargas" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "sesiones_cliente" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
-- La portada ya no lleva enlaces sueltos: quien enlazaba a su carpeta de Drive pasa a tener la pestaña de beats con ella.
UPDATE "ajustes" SET "beats_carpeta" = substring("enlace_url" from '^https://drive\.google\.com/(?:[^?#]*/)?folders/([A-Za-z0-9_-]{10,100})(?:[/?#]|$)')
	WHERE "beats_carpeta" = '' AND "enlace_url" ~ '^https://drive\.google\.com/([^?#]*/)?folders/[A-Za-z0-9_-]{10,100}([/?#]|$)';--> statement-breakpoint
-- Los productores que han pedido las descargas las tienen desde el primer día. Para los demás, nacen apagadas.
UPDATE "ajustes" SET "beats_descargas" = true WHERE "slug" IN ('mantotheplug', 'lamusicademayo', 'quehacesguille') AND "beats_carpeta" <> '';
