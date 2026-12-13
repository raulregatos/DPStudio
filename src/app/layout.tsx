import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import "./globals.css";

// Una sola familia: estrecha y gruesa para el nombre, normal para lo demás.
const letra = Archivo({ axes: ["wdth"], variable: "--font-archivo", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Pide hora en el estudio",
  description: "Elige un hueco libre y envía tu solicitud.",
};

export const viewport: Viewport = { themeColor: "#ffffff" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${letra.variable} antialiased`}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
