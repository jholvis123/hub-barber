import { useBarberia } from "../../../core/barberia/contexto/contexto-barberia";
import { useLineaTiempo } from "../../../motion/hooks/use-linea-tiempo";
import type { PropsIntro } from "../../contrato";

/** El nombre se "asienta": las letras se juntan mientras aparece; luego una línea fina y el subtítulo. */
export function Intro({ alTerminar }: PropsIntro) {
  const barberia = useBarberia();
  const ref = useLineaTiempo<HTMLDivElement>((tl) => {
    tl.from("[data-nombre]", { opacity: 0, letterSpacing: "0.45em", filter: "blur(6px)", duration: 1.3, ease: "power3.out" })
      .from("[data-linea]", { scaleX: 0, duration: 0.8, ease: "power2.inOut" }, "-=0.5")
      .from("[data-sub]", { opacity: 0, y: 8, duration: 0.6 }, "-=0.4")
      .to({}, { duration: 0.6 })
      .to("[data-contenido]", { opacity: 0, y: -10, duration: 0.5, ease: "power2.in", onComplete: alTerminar });
  });

  return (
    <div ref={ref} className="grid min-h-dvh place-items-center bg-fondo px-6 text-center">
      <div data-contenido>
        <h1 data-nombre className="titulo text-6xl text-texto">{barberia.nombre}</h1>
        <div data-linea className="mx-auto mt-6 h-px w-40 bg-acento/60" />
        <p data-sub className="mt-4 text-[11px] tracking-[0.4em] text-suave uppercase">Barbería · Reservas</p>
      </div>
    </div>
  );
}
