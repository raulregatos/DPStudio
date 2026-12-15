import { PAPEL, ROJO, TINTA } from "./colores";

/** Cuanto más largo el nombre, más pequeño: cada letra de esta fuente ocupa algo más de media altura. */
const tamano = (nombre: string) => Math.round(Math.min(190, Math.max(72, 1060 / (Math.max(nombre.length, 1) * 0.54))));

/**
 * Lo que sale al pegar el enlace del estudio en Instagram o WhatsApp: su foto, su nombre en grande y a qué se va.
 * Sin foto, el fondo es negro. Mide 1200×630.
 */
export function TarjetaEstudio({ nombre, productor, foto }: { nombre: string; productor: string; foto: string | null }) {
  return (
    <div style={{ display: "flex", position: "relative", width: "100%", height: "100%", background: TINTA }}>
      {foto && (
        // eslint-disable-next-line @next/next/no-img-element -- dentro de una imagen generada no hay otra forma
        <img src={foto} alt="" width={1200} height={630} style={{ position: "absolute", top: 0, left: 0, width: 1200, height: 630, objectFit: "cover", objectPosition: "bottom" }} />
      )}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "flex-end",
          position: "absolute",
          top: 0,
          left: 0,
          width: 1200,
          height: 630,
          padding: 56,
          // Oscurece abajo para que el nombre se lea sobre cualquier foto.
          ...(foto ? { backgroundImage: "linear-gradient(to bottom, rgba(0,0,0,0) 30%, rgba(0,0,0,0.78) 100%)" } : {}),
        }}
      >
        <span style={{ fontFamily: "Estrecha", fontSize: tamano(nombre), lineHeight: 0.88, color: PAPEL, textTransform: "uppercase" }}>{nombre}</span>
        <div style={{ display: "flex", alignItems: "center", marginTop: 32 }}>
          <span style={{ fontFamily: "Archivo", fontSize: 30, letterSpacing: 2, color: PAPEL, background: ROJO, padding: "14px 28px", textTransform: "uppercase" }}>
            Reservar sesión
          </span>
          <span style={{ fontFamily: "Archivo", fontSize: 30, color: PAPEL, marginLeft: 28 }}>Sesiones con {productor}</span>
        </div>
      </div>
    </div>
  );
}
