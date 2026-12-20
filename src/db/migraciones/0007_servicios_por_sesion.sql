ALTER TABLE "tipos_sesion" ADD CONSTRAINT "tipos_sesion_estudio_id" UNIQUE("estudio_id","id");--> statement-breakpoint
ALTER TABLE "extras" ADD COLUMN "tipo_sesion_id" uuid;--> statement-breakpoint
ALTER TABLE "extras" ADD CONSTRAINT "extras_tipo_del_estudio" FOREIGN KEY ("estudio_id","tipo_sesion_id") REFERENCES "public"."tipos_sesion"("estudio_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- Hasta ahora, los extras de un estudio valían para todas sus sesiones. Para que nadie pierda nada, cada sesión se queda
-- con todos: los que hay pasan a la primera y las demás reciben una copia. Cada productor quita después los que sobren.
UPDATE "extras" e SET "tipo_sesion_id" = (
	SELECT t."id" FROM "tipos_sesion" t WHERE t."estudio_id" = e."estudio_id" AND t."activo" ORDER BY t."orden", t."id" LIMIT 1
);--> statement-breakpoint
INSERT INTO "extras" ("estudio_id", "tipo_sesion_id", "nombre", "precio", "activo", "orden")
	SELECT e."estudio_id", t."id", e."nombre", e."precio", e."activo", e."orden"
	FROM "extras" e JOIN "tipos_sesion" t ON t."estudio_id" = e."estudio_id" AND t."activo" AND t."id" <> e."tipo_sesion_id";
