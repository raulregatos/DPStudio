/** Cabecera común. Cada página decide qué va a la derecha. */
export function Barra({ estudio, href = "/", children }: { estudio: string; href?: string; children?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-10 border-b border-linea bg-consola/85 backdrop-blur-md">
      <div className="mx-auto flex min-h-16 max-w-5xl flex-wrap items-center gap-x-6 px-4">
        <a href={href} className="flex min-h-12 items-center gap-2.5 text-lg font-semibold tracking-tight">
          <svg viewBox="0 0 22 20" className="h-5 w-auto fill-clip" aria-hidden="true">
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
