import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import "./globals.css";

// La anchura variable da los rótulos anchos de los títulos sin cargar otra familia.
const archivo = Archivo({ variable: "--font-archivo", subsets: ["latin"], axes: ["wdth"] });

export const metadata: Metadata = {
  title: "Pide hora en el estudio",
  description: "Elige un hueco libre y envía tu solicitud.",
};

export const viewport: Viewport = { themeColor: "#dce1df" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${archivo.variable} antialiased`}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
