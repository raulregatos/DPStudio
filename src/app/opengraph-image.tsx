import { ImageResponse } from "next/og";
import { PAPEL, ROJO, TINTA } from "@/componentes/og/colores";
import { LETRAS } from "@/componentes/og/letras";
import { SERVICIO } from "@/dominio/servicio";

/** La imagen que sale al pegar el enlace de la web en un chat. Los estudios tienen la suya. */
export const alt = `${SERVICIO}: reservas para productores musicales`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Imagen() {
  return new ImageResponse(
    (
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "flex-end", width: "100%", height: "100%", padding: 64, background: TINTA }}>
        <span style={{ fontFamily: "Estrecha", fontSize: 230, lineHeight: 0.85, color: PAPEL, textTransform: "uppercase" }}>{SERVICIO}</span>
        <div style={{ display: "flex", alignItems: "center", marginTop: 40 }}>
          <span style={{ width: 56, height: 12, background: ROJO, marginRight: 24 }} />
          <span style={{ fontFamily: "Archivo", fontSize: 40, color: PAPEL }}>Reservas para productores musicales</span>
        </div>
      </div>
    ),
    { ...size, fonts: LETRAS },
  );
}
