import type { TrabajoPublico } from "@bar/shared";
import { AnimatePresence, motion } from "motion/react";
import { useEffect } from "react";
import { createPortal } from "react-dom";
import { IconoCerrar } from "../../../ui/iconos";

/** Trabajos en grande: flechas, puntos y Escape para cerrar. */
export function Galeria({ trabajos, indice, alCambiar }: { trabajos: TrabajoPublico[]; indice: number | null; alCambiar: (i: number | null) => void }) {
  const actual = indice === null ? null : trabajos[indice];
  const total = trabajos.length;
  const mover = (paso: number) => indice !== null && alCambiar((indice + paso + total) % total);

  useEffect(() => {
    if (indice === null) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") alCambiar(null);
      if (e.key === "ArrowRight") alCambiar((indice + 1) % total);
      if (e.key === "ArrowLeft") alCambiar((indice - 1 + total) % total);
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [indice, total, alCambiar]);

  return createPortal(
    <AnimatePresence>
      {actual && indice !== null && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Trabajos"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#140e10]/92"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.img
            key={actual.id}
            src={actual.url}
            alt={actual.titulo ?? `Trabajo ${indice + 1}`}
            className="max-h-[72dvh] w-[min(82vw,22rem)] rounded-[20px] object-cover"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            onClick={() => mover(1)}
          />
          <button type="button" aria-label="Cerrar" onClick={() => alCambiar(null)} className="absolute top-3.5 right-3.5 grid size-11 place-items-center rounded-full bg-white/90 text-[#2a1e22]">
            <IconoCerrar width={16} height={16} />
          </button>
          {total > 1 && (
            <>
              <Flecha lado="izquierda" alTocar={() => mover(-1)} />
              <Flecha lado="derecha" alTocar={() => mover(1)} />
            </>
          )}
          <div className="absolute inset-x-0 bottom-[max(1.5rem,env(safe-area-inset-bottom))] flex flex-col items-center gap-3 px-6 text-center">
            {actual.titulo && <p className="text-[15px] font-semibold text-white">{actual.titulo}</p>}
            <div className="flex gap-1.5" aria-label={`${indice + 1} de ${total}`}>
              {trabajos.map((t, i) => (
                <span key={t.id} className={`h-1.5 rounded-full transition-all ${i === indice ? "w-5 bg-white" : "w-1.5 bg-white/40"}`} />
              ))}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

function Flecha({ lado, alTocar }: { lado: "izquierda" | "derecha"; alTocar: () => void }) {
  return (
    <button
      type="button"
      onClick={alTocar}
      aria-label={lado === "izquierda" ? "Trabajo anterior" : "Trabajo siguiente"}
      className={`absolute top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/85 text-[#2a1e22] ${lado === "izquierda" ? "left-2" : "right-2"}`}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
        <path d={lado === "izquierda" ? "M15 6l-6 6 6 6" : "M9 6l6 6-6 6"} />
      </svg>
    </button>
  );
}
