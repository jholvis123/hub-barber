import { useBarberia } from "../../../core/barberia/contexto/contexto-barberia";
import { mayusculas } from "../../../core/utilidades/texto/texto";
import { useLineaTiempo } from "../../../motion/hooks/use-linea-tiempo";
import type { PropsIntro } from "../../contrato";

/** El nombre entra deslizándose detrás de una máscara, una barra naranja lo subraya y la escena se abre. */
export function Intro({ alTerminar }: PropsIntro) {
  const barberia = useBarberia();
  const palabras = mayusculas(barberia.nombre).split(" ");

  const ref = useLineaTiempo<HTMLDivElement>((tl) => {
    tl.from("[data-palabra]", { yPercent: 110, duration: 0.8, ease: "power4.out", stagger: 0.12 })
      .from("[data-barra]", { scaleX: 0, transformOrigin: "left", duration: 0.5, ease: "power3.inOut" }, "-=0.35")
      .from("[data-sub]", { opacity: 0, x: -12, duration: 0.4 }, "-=0.2")
      .to({}, { duration: 0.5 })
      .to("[data-escena]", { clipPath: "inset(0 0 100% 0)", duration: 0.6, ease: "power3.in", onComplete: alTerminar });
  });

  return (
    <div ref={ref}>
      <div
        data-escena
        className="grid min-h-dvh place-items-center px-6"
        style={{ clipPath: "inset(0 0 0% 0)", background: "radial-gradient(100% 70% at 50% 0%, var(--t-acento) 0%, var(--t-fondo) 75%)" }}
      >
        <div>
          {palabras.map((p, i) => (
            <div key={i} className="overflow-hidden">
              <h1 data-palabra className="titulo text-7xl text-texto">{p}</h1>
            </div>
          ))}
          <div data-barra className="mt-3 h-2 w-full bg-acento" />
          <p data-sub className="mt-3 text-xs tracking-[0.35em] text-texto/70 uppercase">Reserva tu hora</p>
        </div>
      </div>
    </div>
  );
}
