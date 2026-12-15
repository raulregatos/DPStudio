import { ImageResponse } from "next/og";
import { notFound } from "next/navigation";
import { TarjetaEstudio } from "@/componentes/og/estudio";
import { LETRAS } from "@/componentes/og/letras";
import { fotoParaCompartir } from "@/servicios/ajustes";
import { leerAjustes } from "@/servicios/contexto";
import { estudioDeLaDireccion } from "@/servicios/pagina";

/** Lo que sale al pegar el enlace del estudio en un chat. Si su foto es de las antiguas en WebP, sale sin ella. */
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Foto y nombre del estudio, con el botón para reservar";

export default async function Imagen({ params }: { params: Promise<{ estudio: string }> }) {
  const ctx = await estudioDeLaDireccion((await params).estudio.toLowerCase());
  if (!ctx) notFound();
  const [a, foto] = await Promise.all([leerAjustes(ctx), fotoParaCompartir(ctx)]);
  return new ImageResponse(<TarjetaEstudio nombre={a.estudio} productor={a.productor || a.estudio} foto={foto} />, { ...size, fonts: LETRAS });
}
