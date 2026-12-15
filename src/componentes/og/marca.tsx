import { ImageResponse } from "next/og";
import { PAPEL, TINTA } from "./colores";
import { LETRAS } from "./letras";

/** «DP» en blanco sobre negro: el icono de la pestaña y el de la pantalla de inicio. */
export function iconoDP(lado: number) {
  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", alignItems: "center", justifyContent: "center", background: TINTA }}>
        <span style={{ fontFamily: "Estrecha", fontSize: lado * 0.62, color: PAPEL, lineHeight: 1, marginTop: lado * 0.04 }}>DP</span>
      </div>
    ),
    { width: lado, height: lado, fonts: LETRAS },
  );
}
