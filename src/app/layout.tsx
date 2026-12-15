import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import { cookies } from "next/headers";
import { COLOR_BARRA, COOKIE_TEMA, type Tema } from "@/dominio/tema";
import { direccionWeb } from "@/servicios/direccion-web";
import "./globals.css";

// Una sola familia: estrecha y gruesa para el nombre, normal para lo demás.
const letra = Archivo({ axes: ["wdth"], variable: "--font-archivo", subsets: ["latin"] });

// Dinámico: la dirección de la web se lee al servir, no al compilar.
export const generateMetadata = async (): Promise<Metadata> => ({
  // Para que las imágenes al compartir lleven la dirección completa.
  metadataBase: new URL(direccionWeb()),
  title: "Pide hora en el estudio",
  description: "Elige un hueco libre y envía tu solicitud.",
  // Demuestra a Google que la web es nuestra. El código lo da Search Console; sin él, no se pone nada.
  verification: { google: process.env.GOOGLE_VERIFICACION || undefined },
});

/** Claro, salvo que en este navegador se haya elegido oscuro. El modo del dispositivo no cuenta. */
const tema = async (): Promise<Tema> => ((await cookies()).get(COOKIE_TEMA)?.value === "oscuro" ? "oscuro" : "claro");

export const generateViewport = async (): Promise<Viewport> => ({ themeColor: COLOR_BARRA[await tema()] });

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" data-tema={await tema()} className={`${letra.variable} antialiased`}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
