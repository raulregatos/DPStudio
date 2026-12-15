CREATE TABLE "extras" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"estudio_id" integer NOT NULL,
	"nombre" text NOT NULL,
	"precio" integer,
	"activo" boolean DEFAULT true NOT NULL,
	"orden" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "reservas" ADD COLUMN "horas_incluidas" integer;--> statement-breakpoint
ALTER TABLE "reservas" ADD COLUMN "precio_bloque" integer;--> statement-breakpoint
ALTER TABLE "reservas" ADD COLUMN "extras" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "tipos_sesion" ADD COLUMN "horas_incluidas" integer;--> statement-breakpoint
ALTER TABLE "tipos_sesion" ADD COLUMN "precio_bloque" integer;--> statement-breakpoint
ALTER TABLE "extras" ADD CONSTRAINT "extras_estudio_id_ajustes_id_fk" FOREIGN KEY ("estudio_id") REFERENCES "public"."ajustes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "extras_estudio" ON "extras" USING btree ("estudio_id");--> statement-breakpoint
-- Como todas: sin reglas, por la Data API de Supabase no se lee nada (ver 0003).
ALTER TABLE "extras" ENABLE ROW LEVEL SECURITY;