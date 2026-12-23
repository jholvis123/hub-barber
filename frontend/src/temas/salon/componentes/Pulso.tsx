import { motion } from "motion/react";
import { useMovimientoReducido } from "../../../motion/hooks/use-movimiento-reducido";

/** Punto blanco con un anillo que late: marca lo que se puede tocar en una foto. */
export function Pulso({ tamano = 40 }: { tamano?: number }) {
  const reducido = useMovimientoReducido();
  return (
    <span aria-hidden className="pointer-events-none relative block" style={{ width: tamano, height: tamano }}>
      <motion.span
        className="absolute inset-0 rounded-full border-2 border-white"
        animate={reducido ? undefined : { scale: [0.7, 1.9], opacity: [0.9, 0] }}
        transition={{ duration: 1.8, repeat: Infinity, ease: "easeOut" }}
      />
      <span className="absolute rounded-full bg-white shadow-md" style={{ inset: tamano * 0.3 }} />
    </span>
  );
}
