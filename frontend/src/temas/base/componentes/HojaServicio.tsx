import type { ServicioPublico } from "@bar/shared";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef } from "react";
import { useMovimientoReducido } from "../../../motion/hooks/use-movimiento-reducido";
import { Boton } from "../../../ui/componentes/Boton";
import { IconoCerrar, IconoReloj } from "../../../ui/iconos";
import { MuestraServicio } from "./MuestraServicio";

/** Hoja inferior con la foto o el video grande de un servicio. */
export function HojaServicio({ servicio, alElegir, alCerrar }: { servicio: ServicioPublico | null; alElegir: () => void; alCerrar: () => void }) {
  const reducido = useMovimientoReducido();
  const cerrar = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!servicio) return;
    cerrar.current?.focus();
    const alTeclear = (e: KeyboardEvent) => e.key === "Escape" && alCerrar();
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [servicio, alCerrar]);

  return (
    <AnimatePresence>
      {servicio && (
        <motion.div key="fondo" className="fixed inset-0 z-40 flex items-end justify-center bg-black/60" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={alCerrar}>
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={servicio.nombre}
            onClick={(e) => e.stopPropagation()}
            initial={reducido ? { opacity: 0 } : { y: "100%" }}
            animate={reducido ? { opacity: 1 } : { y: 0 }}
            exit={reducido ? { opacity: 0 } : { y: "100%" }}
            transition={{ duration: reducido ? 0.15 : 0.32, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-md rounded-t-[calc(var(--t-radio)*1.5)] bg-superficie pb-[max(1.25rem,env(safe-area-inset-bottom))]"
          >
            <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-borde" />
            <div className="relative mx-4 mt-3 overflow-hidden rounded-tema bg-fondo">
              {servicio.media && <MuestraServicio media={servicio.media} nombre={servicio.nombre} className="aspect-[4/5] max-h-[55vh] w-full" />}
              <button ref={cerrar} onClick={alCerrar} aria-label="Cerrar" className="absolute top-2.5 right-2.5 grid size-9 place-items-center rounded-full bg-black/55 text-white">
                <IconoCerrar width={18} height={18} />
              </button>
            </div>
            <div className="flex items-start justify-between gap-3 px-5 pt-4">
              <div className="min-w-0">
                <p className="titulo text-2xl text-texto">{servicio.nombre}</p>
                {servicio.descripcion && <p className="mt-1 text-sm text-suave">{servicio.descripcion}</p>}
              </div>
              <div className="shrink-0 text-right">
                <p className="text-xl font-semibold text-texto">{servicio.precioTexto}</p>
                <p className="flex items-center justify-end gap-1 text-xs text-suave"><IconoReloj width={12} height={12} /> {servicio.duracionMin} min</p>
              </div>
            </div>
            <div className="px-5 pt-4">
              <Boton onClick={alElegir}>Elegir este servicio</Boton>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
