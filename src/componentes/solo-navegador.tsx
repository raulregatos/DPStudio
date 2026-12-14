import { headers } from "next/headers";
import { navegadorInterno } from "@/dominio/navegador";
import { CopiarDireccion } from "./copiar-direccion";

/** Envuelve lo que lleva a Google. Dentro de Instagram y similares, explica cómo salir en vez de acabar en un error. */
export async function SoloNavegador({ children }: { children: React.ReactNode }) {
  if (!navegadorInterno((await headers()).get("user-agent") ?? "")) return children;
  return (
    <div className="grid gap-4">
      <p className="aviso">Abre esta página en Safari o Chrome. Google no deja entrar desde Instagram ni desde otras aplicaciones.</p>
      <p>Pulsa los tres puntos de arriba y elige abrir en el navegador. Si no los ves, copia la dirección y pégala en Safari o Chrome.</p>
      <CopiarDireccion />
    </div>
  );
}
