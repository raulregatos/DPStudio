/** Un campo de texto obligatorio con su etiqueta, para los formularios del cliente. */
export function Campo({
  etiqueta,
  ayuda,
  valor,
  poner,
  ...resto
}: { etiqueta: string; ayuda?: string; valor: string; poner: (v: string) => void } & Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "value" | "onChange" | "className"
>) {
  return (
    <label className="grid gap-1.5">
      <span className="font-semibold">{etiqueta}</span>
      {ayuda && <span className="text-base text-tenue">{ayuda}</span>}
      <input required className="campo" value={valor} onChange={(e) => poner(e.target.value)} {...resto} />
    </label>
  );
}

/** El código que llega por email. El móvil lo propone solo. */
export function CampoCodigo({ valor, poner }: { valor: string; poner: (v: string) => void }) {
  return (
    <label className="grid gap-1.5">
      <span className="font-semibold">Código de 6 cifras</span>
      <input
        className="campo max-w-48 text-2xl tracking-[0.2em] tabular-nums"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        required
        value={valor}
        onChange={(e) => poner(e.target.value.replace(/\D/g, ""))}
      />
    </label>
  );
}
