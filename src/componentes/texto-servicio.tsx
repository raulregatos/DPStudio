import { Barra } from "./barra";
import { SERVICIO } from "@/dominio/servicio";

/** Página de texto del servicio: condiciones y privacidad. */
export function TextoServicio({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <>
      <Barra estudio={SERVICIO} />
      <main className="pagina texto">
        <h1>{titulo}</h1>
        {children}
      </main>
    </>
  );
}

/** Quién lleva el servicio. Se escribe en el servidor: aquí no se inventa. */
export function Titular({ asunto }: { asunto?: string }) {
  const [nombre, email] = [process.env.TITULAR?.trim(), process.env.EMAIL_CONTACTO?.trim()];
  return (
    <>
      {nombre ? <strong>{nombre}</strong> : "la persona que te ha invitado"}
      {email && (
        <>
          {" "}
          (<a className="enlace break-all" href={`mailto:${email}${asunto ? `?subject=${encodeURIComponent(asunto)}` : ""}`}>{email}</a>)
        </>
      )}
    </>
  );
}
