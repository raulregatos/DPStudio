export default function NoEncontrada() {
  return (
    <main className="mx-auto grid max-w-2xl gap-5 px-4 py-14">
      <h1>No encontramos esta página</h1>
      <p>Si vienes de un email, abre el enlace desde el propio mensaje o cópialo entero.</p>
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a className="boton w-fit" href="/">
        Pedir hora en el estudio
      </a>
    </main>
  );
}
