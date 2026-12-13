/** Cabecera común. Se alinea con el ancho de la página, que decide también qué va a la derecha. */
export function Barra({
  estudio,
  href = "/",
  ancho = "max-w-3xl",
  children,
}: {
  estudio: string;
  href?: string;
  ancho?: "max-w-5xl" | "max-w-3xl" | "max-w-2xl" | "max-w-md";
  children?: React.ReactNode;
}) {
  return (
    <header>
      <div className={`mx-auto flex min-h-14 flex-wrap items-center gap-x-6 px-4 pt-2 ${ancho}`}>
        <a href={href} className="flex min-h-12 items-center gap-2.5 text-lg font-semibold tracking-tight">
          <svg viewBox="0 0 22 20" className="h-5 w-auto fill-tinta" aria-hidden="true">
            {[6, 14, 20, 11, 5].map((h, i) => (
              <rect key={i} x={i * 4.6} y={10 - h / 2} width="2.6" height={h} rx="1.3" />
            ))}
          </svg>
          {estudio}
        </a>
        {children}
      </div>
    </header>
  );
}
