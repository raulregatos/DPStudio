import type { Metadata, Viewport } from "next";
import { Instrument_Sans } from "next/font/google";
import "./globals.css";

// Su «1» no se confunde con una «l»: aquí casi todo son horas.
const letra = Instrument_Sans({ variable: "--font-instrument", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Pide hora en el estudio",
  description: "Elige un hueco libre y envía tu solicitud.",
};

export const viewport: Viewport = { themeColor: "#e9ecee" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${letra.variable} antialiased`}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
