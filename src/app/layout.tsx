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
};

/** Lo que eligió en este navegador. Sin elegir, manda el dispositivo. */
async function temaElegido(): Promise<Tema | undefined> {
  const tema = (await cookies()).get(COOKIE_TEMA)?.value;
  return tema === "claro" || tema === "oscuro" ? tema : undefined;
}

export async function generateViewport(): Promise<Viewport> {
  const tema = await temaElegido();
  return {
    themeColor: tema
      ? COLOR_BARRA[tema]
      : [
          { media: "(prefers-color-scheme: light)", color: COLOR_BARRA.claro },
          { media: "(prefers-color-scheme: dark)", color: COLOR_BARRA.oscuro },
        ],
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" data-tema={await temaElegido()} className={`${letra.variable} antialiased`}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
