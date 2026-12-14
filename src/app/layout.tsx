import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import { cookies } from "next/headers";
import { COLOR_BARRA, COOKIE_TEMA, type Tema } from "@/dominio/tema";
import "./globals.css";

// Una sola familia: estrecha y gruesa para el nombre, normal para lo demás.
const letra = Archivo({ axes: ["wdth"], variable: "--font-archivo", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Pide hora en el estudio",
  description: "Elige un hueco libre y envía tu solicitud.",
  // Demuestra a Google que la web es nuestra. El código lo da Search Console; sin él, no se pone nada.
  verification: { google: process.env.GOOGLE_VERIFICACION || undefined },
};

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
