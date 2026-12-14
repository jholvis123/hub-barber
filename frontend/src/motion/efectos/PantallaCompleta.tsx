import { motion } from "motion/react";
import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useMovimientoReducido } from "../hooks/use-movimiento-reducido";

/**
 * Id del contenedor donde se pintan las pantallas completas. Debe estar dentro del tema (para heredar
 * sus colores) y fuera de las transiciones animadas (un transform rompe position: fixed).
 */
export const ID_CAPA_SUPERIOR = "capa-superior";

interface Props {
  /** Color de fondo de la pantalla (ej. el color de la marca). */
  fondo: string;
  colorTexto: string;
  children: ReactNode;
  /** Milisegundos que dura en pantalla antes de llamar a alTerminar. */
  duracion?: number;
  alTerminar: () => void;
}

/**
 * Pantalla completa que se abre en círculo desde el centro, muestra un mensaje y se va.
 * Ej.: "¡VAMOS CON MATEO!" o "¡CITA AGENDADA!".
 */
export function PantallaCompleta({ fondo, colorTexto, children, duracion = 1400, alTerminar }: Props) {
  const reducido = useMovimientoReducido();

  useEffect(() => {
    const t = window.setTimeout(alTerminar, reducido ? 500 : duracion);
    return () => window.clearTimeout(t);
  }, [alTerminar, duracion, reducido]);

  const capa = document.getElementById(ID_CAPA_SUPERIOR) ?? document.body;

  return createPortal(
    <motion.div
      className="fixed inset-0 z-50 grid place-items-center px-8 text-center"
      style={{ background: fondo, color: colorTexto }}
      initial={{ clipPath: "circle(0% at 50% 60%)" }}
      animate={{ clipPath: "circle(150% at 50% 60%)" }}
      exit={{ opacity: 0 }}
      transition={{ duration: reducido ? 0 : 0.55, ease: [0.7, 0, 0.3, 1] }}
      role="status"
    >
      {children}
    </motion.div>,
    capa,
  );
}
