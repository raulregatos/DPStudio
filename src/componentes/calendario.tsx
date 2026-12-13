"use client";

import { animate, motion, useMotionValue } from "motion/react";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { duracionMin } from "@/dominio/formato";
import { escalaComun, inicioEn, masCercano, reloj, zonaEn, type DiaCal, type Inicio } from "@/dominio/semana";
import { Cabeceras, Columnas, Tira, useTira } from "./rejilla";

interface Props {
  dias: DiaCal[];
  minutos: number;
  /** Lo que se está pidiendo. Se escribe dentro del bloque. */
  titulo: string;
  fecha: string | null;
  inicio: string | null;
  elegir: (fecha: string, iso: string) => void;
  avisar: (texto: string) => void;
  /** Lo que acompaña a las flechas en la fila de arriba. */
  children: React.ReactNode;
}

interface Gesto {
  puntero: number;
  /** Dónde se agarró y dónde está ahora el puntero. */
  x0: number;
  y0: number;
  x: number;
  y: number;
  /** Dónde estaba el bloque y cuánto se había desplazado la tira. */
  bx: number;
  by: number;
  scroll: number;
  movido: boolean;
  destino: { col: number; inicio: Inicio } | null;
  enBordeDesde: number | null;
}

/** Distancia al borde y espera para pasar a los días siguientes mientras se arrastra. */
const BORDE = 28;
const ESPERA_BORDE = 300;
const ELASTICO = 0.2;
const limitar = (v: number, max: number) => (v < 0 ? v * ELASTICO : v > max ? max + (v - max) * ELASTICO : v);

/**
 * La agenda en columnas. Se pulsa un hueco para colocar la sesión y se arrastra para moverla.
 * Mientras se arrastra no se vuelve a dibujar nada con React: el bloque es el dedo.
 * Quien no pueda usar el puntero elige el día y la hora debajo del calendario.
 */
export function Calendario({ dias, minutos, titulo, fecha, inicio, elegir, avisar, children }: Props) {
  const escala = useMemo(() => escalaComun(dias), [dias]);
  const tira = useRef<HTMLDivElement>(null);
  const zona = useRef<HTMLDivElement>(null);
  const { medida, quieto, enseñarDia, alDesplazar, fechas } = useTira(dias, escala, tira, zona);
  const bloque = useRef<HTMLDivElement>(null);
  const sombra = useRef<HTMLDivElement>(null);
  const gesto = useRef<Gesto | null>(null);
  const colocado = useRef<string | null>(null);
  const colocadoCol = useRef(-1);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const texto = useMotionValue("");

  const col = dias.findIndex((d) => d.inicios.some((i) => i.iso === inicio));
  const elegido = dias[col]?.inicios.find((i) => i.iso === inicio);

  const punto = (c: number, min: number) => ({ px: c * medida!.ancho, py: ((min - escala.desde) / 60) * medida!.hora });
  const franja = (min: number) => `${reloj(min)} – ${reloj(min + minutos)}`;

  /** Lleva el bloque a su sitio. Con un gesto o con las flechas de la hora, con muelle; al cambiar de día desde fuera, sin animación. */
  const colocar = (c: number, i: Inicio, rebote: number | null) => {
    const { px, py } = punto(c, i.min);
    texto.set(franja(i.min));
    const lejos = Math.abs(x.get() - px) > tira.current!.clientWidth;
    if (rebote === null || quieto || lejos) {
      x.jump(px);
      y.jump(py);
      return;
    }
    // El muelle arranca a la velocidad que llevaba el dedo, y se puede volver a agarrar a mitad de camino.
    const muelle = { type: "spring", duration: rebote ? 0.4 : 0.3, bounce: rebote } as const;
    animate(x, px, muelle);
    animate(y, py, muelle);
  };

  /** La hora también se cambia desde debajo del calendario: si el bloque queda fuera de la pantalla, la página va hasta él. */
  const enseñar = (min: number) => {
    const arriba = zona.current!.getBoundingClientRect().top + punto(0, min).py;
    const abajo = arriba + (minutos / 60) * medida!.hora;
    const limite = window.innerHeight - (document.querySelector<HTMLElement>(".resumen")?.offsetHeight ?? 0) - 8;
    const salto = arriba < 8 ? arriba - 8 : abajo > limite ? Math.min(abajo - limite, arriba - 8) : 0;
    if (salto) window.scrollBy({ top: salto, behavior: quieto ? "instant" : "smooth" });
  };

  useLayoutEffect(() => {
    if (!medida || !elegido) {
      colocado.current = null;
      return;
    }
    const porGesto = colocado.current === elegido.iso && !gesto.current;
    if (porGesto && bloque.current?.dataset.medida === `${medida.ancho}`) {
      colocadoCol.current = col;
      texto.set(franja(elegido.min));
      return;
    }
    const nueva = colocado.current !== elegido.iso;
    const mismoDia = nueva && colocado.current !== null && colocadoCol.current === col && bloque.current?.dataset.medida === `${medida.ancho}`;
    if (bloque.current) bloque.current.dataset.medida = `${medida.ancho}`;
    colocado.current = elegido.iso;
    colocadoCol.current = col;
    colocar(col, elegido, mismoDia ? 0 : null);
    if (nueva) enseñar(elegido.min);
    // Solo cuando cambia lo elegido o el tamaño.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [medida, elegido?.iso, col, minutos]);

  // Si el día se elige fuera del calendario, hay que enseñarlo.
  const colFecha = dias.findIndex((d) => d.fecha === fecha);
  useEffect(() => {
    if (!gesto.current) enseñarDia(colFecha);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [colFecha, medida]);

  const apuntar = (c: number, i: Inicio | null) => {
    const s = sombra.current!;
    if (!i) {
      delete s.dataset.visible;
      return;
    }
    const { px, py } = punto(c, i.min);
    // Al aparecer, sale ya en su sitio: no viene volando desde el anterior.
    if (!s.dataset.visible) s.style.transitionDuration = "0s";
    s.style.transform = `translate(${px}px, ${py}px)`;
    s.firstElementChild!.textContent = franja(i.min);
    s.dataset.visible = "1";
    requestAnimationFrame(() => (s.style.transitionDuration = ""));
  };

  const seguir = () => {
    const g = gesto.current!;
    const { ancho, hora } = medida!;
    const nx = g.bx + g.x - g.x0 + tira.current!.scrollLeft - g.scroll;
    const ny = g.by + g.y - g.y0;
    const alto = ((escala.hasta - escala.desde - minutos) / 60) * hora;
    x.set(limitar(nx, ancho * (dias.length - 1)));
    y.set(limitar(ny, alto));
    const c = Math.min(Math.max(Math.round(nx / ancho), 0), dias.length - 1);
    const i = masCercano(dias[c], escala.desde + (ny / hora) * 60);
    if (g.destino?.col === c && g.destino.inicio === i) return;
    g.destino = i && { col: c, inicio: i };
    texto.set(i ? franja(i.min) : "Sin hueco");
    apuntar(c, i);
  };

  /** Con el bloque en el borde, la tira avanza sola. */
  const avanzar = (ahora: number) => {
    const g = gesto.current;
    if (!g?.movido) return;
    const t = tira.current!;
    const r = t.getBoundingClientRect();
    const izquierda = g.x - (r.left + zona.current!.offsetLeft);
    const derecha = r.right - g.x;
    const sentido = izquierda < BORDE ? -1 : derecha < BORDE ? 1 : 0;
    g.enBordeDesde = sentido ? (g.enBordeDesde ?? ahora) : null;
    if (sentido && ahora - g.enBordeDesde! > ESPERA_BORDE) {
      const antes = t.scrollLeft;
      t.scrollLeft += sentido * Math.min(4 + (BORDE - Math.min(izquierda, derecha)) / 5, 14);
      if (t.scrollLeft !== antes) seguir();
    }
    requestAnimationFrame(avanzar);
  };

  const soltar = (cancelar: boolean) => {
    const g = gesto.current;
    if (!g) return;
    gesto.current = null;
    if (bloque.current) delete bloque.current.dataset.agarrado;
    apuntar(0, null);
    if (!g.movido) {
      if (elegido) colocar(col, elegido, 0); // Se agarró a mitad de camino.
      return;
    }
    const t = tira.current!;
    t.scrollTo({ left: Math.round(t.scrollLeft / medida!.ancho) * medida!.ancho, behavior: quieto ? "instant" : "smooth" });
    setTimeout(() => {
      if (!gesto.current) t.style.scrollSnapType = "";
    }, 450);
    const fin = !cancelar && g.destino;
    if (!fin) {
      if (elegido) colocar(col, elegido, 0);
      if (!cancelar) avisar(`Ese día no queda ningún hueco de ${duracionMin(minutos)}.`);
      return;
    }
    colocado.current = fin.inicio.iso;
    colocar(fin.col, fin.inicio, 0.15);
    elegir(dias[fin.col].fecha, fin.inicio.iso);
  };

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape" && gesto.current) soltar(true);
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  });

  const donde = (e: React.MouseEvent) => {
    const r = zona.current!.getBoundingClientRect();
    const c = Math.min(Math.max(Math.floor((e.clientX - r.left) / medida!.ancho), 0), dias.length - 1);
    return { c, min: escala.desde + ((e.clientY - r.top) / medida!.hora) * 60 };
  };

  const pulsar = (e: React.MouseEvent) => {
    if (!medida) return;
    const { c, min } = donde(e);
    const d = dias[c];
    const i = inicioEn(d, min, minutos);
    apuntar(c, null);
    if (!i) {
      avisar(
        {
          ocupado: "Esa hora está ocupada. Elige un hueco en blanco.",
          pronto: "Es demasiado pronto: esa hora ya no se puede pedir.",
          cerrado: "El estudio está cerrado a esa hora.",
          libre: `Ahí no caben ${duracionMin(minutos)}.`,
        }[zonaEn(d, min)],
      );
      return;
    }
    const habia = elegido !== undefined;
    colocado.current = i.iso;
    colocar(c, i, habia ? 0 : null);
    elegir(d.fecha, i.iso);
  };

  return (
    <div className="cal">
      <div className="cal-mandos">
        {children}
        {fechas}
      </div>

      <Tira
        ref={tira}
        dias={dias}
        escala={escala}
        aria-label="Calendario. Elige también el día y la hora debajo"
        onScroll={alDesplazar}
      >
        <div className="cal-cuerpo" aria-hidden="true">
          <Cabeceras dias={dias} />
          <div
            ref={zona}
            className="cal-zona"
            onClick={pulsar}
            onPointerMove={(e) => {
              if (e.pointerType !== "mouse" || gesto.current || !medida) return;
              const { c, min } = donde(e);
              const encima = bloque.current?.contains(e.target as Node);
              const i = encima ? null : inicioEn(dias[c], min, minutos);
              zona.current!.dataset.libre = i ? "1" : "";
              apuntar(c, i);
            }}
            onPointerLeave={() => !gesto.current && apuntar(0, null)}
          >
            <Columnas dias={dias} {...escala} />
            <div ref={sombra} className="cal-sombra" style={{ height: `calc(var(--alto) * ${minutos / 60})` }}>
              <span />
            </div>
            {medida && elegido && (
              <motion.div
                ref={bloque}
                className="cal-bloque"
                data-testid="sesion"
                style={{ x, y, height: `calc(var(--alto) * ${minutos / 60})` }}
                onClick={(e) => e.stopPropagation()}
                onPointerDown={(e) => {
                  if (e.button !== 0 || gesto.current) return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  x.stop();
                  y.stop();
                  e.currentTarget.dataset.agarrado = "1";
                  gesto.current = {
                    puntero: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY,
                    bx: x.get(), by: y.get(), scroll: tira.current!.scrollLeft, movido: false, destino: null, enBordeDesde: null,
                  };
                }}
                onPointerMove={(e) => {
                  const g = gesto.current;
                  if (!g || g.puntero !== e.pointerId) return;
                  g.x = e.clientX;
                  g.y = e.clientY;
                  if (!g.movido) {
                    if (Math.hypot(g.x - g.x0, g.y - g.y0) < 4) return;
                    g.movido = true;
                    tira.current!.style.scrollSnapType = "none";
                    avisar("");
                    requestAnimationFrame(avanzar);
                  }
                  seguir();
                }}
                onPointerUp={() => soltar(false)}
                onPointerCancel={() => soltar(true)}
              >
                <div className="cal-sesion">
                  <motion.strong>{texto}</motion.strong>
                  <span>{titulo}</span>
                </div>
              </motion.div>
            )}
          </div>
        </div>
      </Tira>
    </div>
  );
}
