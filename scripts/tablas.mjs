// En qué orden vuelve cada tabla al restaurar una copia: una va después de las que necesita.
// Toda tabla nueva tiene que estar aquí, o «pnpm restaurar» rechaza las copias que la traen.
// Lo comprueba tests/servicios/copias.test.ts.
export const ORDEN = [
  "ajustes",
  "portada",
  "tipos_sesion",
  "extras",
  "clientes",
  "sesiones_cliente",
  "descargas",
  "reservas",
  "historial_reserva",
  "correos",
  "codigos_acceso",
  "sesiones_productor",
  "invitaciones",
  "calendario_simulado",
  "entorno",
];
