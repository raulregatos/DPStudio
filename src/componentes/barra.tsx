interface Props {
  estudio: string;
  href?: string;
  /** En la página de inicio, el nombre es el titular. */
  inicio?: boolean;
  izquierda?: React.ReactNode;
  children?: React.ReactNode;
}

/** Cabecera común: menú, nombre en el centro y lo que cada página ponga a la derecha. */
export function Barra({ estudio, href = "/", inicio = false, izquierda, children }: Props) {
  const Marca = inicio ? "h1" : "div";
  return (
    <header className={`cabecera ${href === "/panel" ? "cabecera-panel" : ""}`}>
      <nav className="menu">{izquierda}</nav>
      <Marca className="marca">
        <a href={href}>{estudio}</a>
      </Marca>
      <div className="menu">{children}</div>
    </header>
  );
}

/* eslint-disable @next/next/no-html-link-for-pages -- recarga completa: los huecos deben ser los de ahora */
export const IrAReservar = () => <a href="/#reservar">Reservar</a>;
