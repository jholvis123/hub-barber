import { motion } from "motion/react";
import type { ReactNode } from "react";

interface Props {
  children: ReactNode;
  /** Segundos de espera antes de aparecer. */
  retraso?: number;
  /** Desde dónde aparece. */
  desde?: "abajo" | "arriba" | "izquierda" | "derecha";
  className?: string;
}

const desplazamiento = {
  abajo: { y: 18 },
  arriba: { y: -18 },
  izquierda: { x: -24 },
  derecha: { x: 24 },
};

/** Aparece con un desplazamiento suave. Usar varios con retrasos crecientes para un efecto escalonado. */
export function Revelar({ children, retraso = 0, desde = "abajo", className }: Props) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, ...desplazamiento[desde] }}
      animate={{ opacity: 1, x: 0, y: 0 }}
      transition={{ delay: retraso, type: "spring", stiffness: 220, damping: 26 }}
    >
      {children}
    </motion.div>
  );
}
