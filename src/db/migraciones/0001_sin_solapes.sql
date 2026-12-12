-- Última barrera contra las dobles reservas: dos bloqueos activos no pueden solaparse,
-- margen incluido, aunque dos personas envíen la solicitud a la vez.
-- La lista de estados debe coincidir con ESTADOS_QUE_BLOQUEAN (src/dominio/tipos.ts).
ALTER TABLE "reservas" ADD CONSTRAINT "reservas_sin_solapes"
  EXCLUDE USING gist (tstzrange("inicio", "fin_bloqueo", '[)') WITH &&)
  WHERE ("estado" IN ('solicitada', 'esperando_senal', 'confirmada'));
