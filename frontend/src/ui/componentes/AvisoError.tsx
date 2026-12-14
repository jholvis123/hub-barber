import { AnimatePresence, motion } from "motion/react";

/** Mensaje de error que aparece y desaparece con animación. */
export function AvisoError({ mensaje }: { mensaje: string | null }) {
  return (
    <AnimatePresence>
      {mensaje && (
        <motion.p
          role="alert"
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={{ opacity: 0, height: 0 }}
          className="overflow-hidden rounded-tema border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-500"
        >
          {mensaje}
        </motion.p>
      )}
    </AnimatePresence>
  );
}
