import { motion } from "motion/react";
import type { ReactNode } from "react";

interface Props {
  children: ReactNode;
  onClick?: () => void;
  tipo?: "button" | "submit";
  variante?: "primario" | "secundario" | "fantasma";
  deshabilitado?: boolean;
  cargando?: boolean;
  className?: string;
}

const estilos = {
  primario: "bg-acento text-sobre-acento",
  secundario: "border border-borde bg-superficie text-texto",
  fantasma: "text-suave underline-offset-4 hover:underline",
};

/** Botón neutro: los colores salen del tema activo. */
export function Boton({ children, onClick, tipo = "button", variante = "primario", deshabilitado, cargando, className = "" }: Props) {
  return (
    <motion.button
      type={tipo}
      onClick={onClick}
      disabled={deshabilitado || cargando}
      whileTap={{ scale: 0.97 }}
      className={`flex h-14 w-full items-center justify-between gap-3 rounded-tema px-5 text-base font-semibold transition-opacity disabled:opacity-40 ${estilos[variante]} ${className}`}
    >
      {cargando ? <span className="mx-auto size-5 animate-spin rounded-full border-2 border-current border-t-transparent" /> : children}
    </motion.button>
  );
}
