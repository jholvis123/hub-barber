import { motion } from "motion/react";

interface Props {
  texto: string;
  className?: string;
  /** Segundos entre letra y letra. */
  escalon?: number;
  retraso?: number;
}

/** Texto cuyas letras entran una por una (para títulos grandes). */
export function TextoPorLetras({ texto, className, escalon = 0.035, retraso = 0 }: Props) {
  return (
    <span className={className} aria-label={texto}>
      {[...texto].map((letra, i) => (
        <motion.span
          key={`${letra}-${i}`}
          aria-hidden
          className="inline-block"
          initial={{ opacity: 0, y: "0.6em", rotate: 6 }}
          animate={{ opacity: 1, y: 0, rotate: 0 }}
          transition={{ delay: retraso + i * escalon, type: "spring", stiffness: 380, damping: 24 }}
        >
          {letra === " " ? " " : letra}
        </motion.span>
      ))}
    </span>
  );
}
