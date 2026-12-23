import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ID_CAPA_SUPERIOR } from "../../../motion/efectos/PantallaCompleta";
import { useMovimientoReducido } from "../../../motion/hooks/use-movimiento-reducido";
import { Confirmado as ConfirmadoBase } from "../../base/pasos/Confirmado";

/** Un círculo rosa se expande con el check y "¡Cita confirmada!"; luego, el resumen con Cómo llegar. */
export function Confirmado() {
  const reducido = useMovimientoReducido();
  const [celebrando, setCelebrando] = useState(!reducido);
  useEffect(() => {
    if (!celebrando) return;
    const t = window.setTimeout(() => setCelebrando(false), 1900);
    return () => window.clearTimeout(t);
  }, [celebrando]);

  return (
    <>
      {!celebrando && <ConfirmadoBase />}
      {createPortal(
        <AnimatePresence>
          {celebrando && (
            <motion.div
              className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 overflow-hidden bg-fondo px-6"
              exit={{ opacity: 0 }}
              transition={{ duration: 0.35 }}
              onClick={() => setCelebrando(false)}
            >
              <motion.span
                aria-hidden
                className="absolute top-[38%] left-1/2 size-[1100px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#f6e3e8]"
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ duration: 0.7, ease: [0.2, 0.8, 0.2, 1] }}
              />
              <svg width="96" height="96" viewBox="0 0 96 96" role="img" aria-label="Confirmada" className="relative">
                <circle cx="48" cy="48" r="46" fill="var(--t-acento)" />
                <motion.path
                  d="M30 49l12 12 24-26"
                  fill="none"
                  stroke="#fff"
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ delay: 0.35, duration: 0.45 }}
                />
              </svg>
              <motion.h1
                className="titulo relative text-[40px] text-texto"
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.5 }}
              >
                ¡Cita confirmada!
              </motion.h1>
            </motion.div>
          )}
        </AnimatePresence>,
        // Dentro del tema: así hereda sus colores.
        document.getElementById(ID_CAPA_SUPERIOR) ?? document.body,
      )}
    </>
  );
}
