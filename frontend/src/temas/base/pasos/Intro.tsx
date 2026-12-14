import { useBarberia } from "../../../core/barberia/contexto/contexto-barberia";
import { useLineaTiempo } from "../../../motion/hooks/use-linea-tiempo";
import type { PropsIntro } from "../../contrato";

/** Intro simple: el nombre aparece, se sostiene y la pantalla se desvanece. */
export function Intro({ alTerminar }: PropsIntro) {
  const barberia = useBarberia();
  const ref = useLineaTiempo<HTMLDivElement>((tl) => {
    tl.from("[data-nombre]", { opacity: 0, y: 24, duration: 0.7, ease: "power3.out" })
      .from("[data-linea]", { scaleX: 0, duration: 0.6, ease: "power2.inOut" }, "-=0.3")
      .to({}, { duration: 0.5 })
      .to("[data-contenido]", { opacity: 0, duration: 0.4, onComplete: alTerminar });
  });

  return (
    <div ref={ref} className="grid min-h-dvh place-items-center bg-fondo px-8 text-center">
      <div data-contenido>
        <h1 data-nombre className="titulo text-5xl text-texto">{barberia.nombre}</h1>
        <div data-linea className="mx-auto mt-5 h-px w-24 origin-center bg-acento" />
      </div>
    </div>
  );
}
