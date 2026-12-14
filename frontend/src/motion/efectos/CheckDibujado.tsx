import { motion } from "motion/react";

interface Props {
  tamano?: number;
  color?: string;
  grosor?: number;
  /** Dibujar también el círculo alrededor. */
  conCirculo?: boolean;
  retraso?: number;
}

/** Check que se dibuja trazo a trazo. Color y tamaño los decide el tema. */
export function CheckDibujado({ tamano = 72, color = "currentColor", grosor = 3, conCirculo = true, retraso = 0 }: Props) {
  return (
    <svg width={tamano} height={tamano} viewBox="0 0 52 52" fill="none" aria-hidden>
      {conCirculo && (
        <motion.circle
          cx="26"
          cy="26"
          r="24"
          stroke={color}
          strokeWidth={grosor * 0.6}
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ delay: retraso, duration: 0.6, ease: "easeInOut" }}
        />
      )}
      <motion.path
        d="M15 27 L23 35 L38 18"
        stroke={color}
        strokeWidth={grosor}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ delay: retraso + (conCirculo ? 0.45 : 0), duration: 0.45, ease: "easeOut" }}
      />
    </svg>
  );
}
