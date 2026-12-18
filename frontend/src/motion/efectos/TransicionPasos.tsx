import { AnimatePresence, motion, type Variants } from "motion/react";
import type { ReactNode } from "react";
import { useMovimientoReducido } from "../hooks/use-movimiento-reducido";

export type VarianteTransicion = "deslizar" | "elevar" | "desvanecer";

const variantes: Record<VarianteTransicion, Variants> = {
  deslizar: {
    entrar: (dir: number) => ({ x: dir * 60, opacity: 0 }),
    centro: { x: 0, opacity: 1 },
    salir: (dir: number) => ({ x: dir * -60, opacity: 0 }),
  },
  elevar: {
    entrar: { y: 40, opacity: 0, scale: 0.98 },
    centro: { y: 0, opacity: 1, scale: 1 },
    salir: { y: -24, opacity: 0, scale: 0.98 },
  },
  desvanecer: {
    entrar: { opacity: 0 },
    centro: { opacity: 1 },
    salir: { opacity: 0 },
  },
};

interface Props {
  /** Cambia cuando cambia el paso: dispara la animación. */
  clave: string;
  /** 1 avanzando, -1 retrocediendo. */
  direccion: 1 | -1;
  variante?: VarianteTransicion;
  children: ReactNode;
}

/** Anima el cambio entre pasos: el anterior sale y el nuevo entra, según la dirección. */
export function TransicionPasos({ clave, direccion, variante = "deslizar", children }: Props) {
  const reducido = useMovimientoReducido();
  return (
    <AnimatePresence mode="wait" custom={direccion} initial={false}>
      <motion.div
        key={clave}
        custom={direccion}
        variants={variantes[reducido ? "desvanecer" : variante]}
        initial="entrar"
        animate="centro"
        exit="salir"
        transition={{ type: "spring", stiffness: 260, damping: 30, opacity: { duration: 0.2 } }}
        className="flex min-h-0 flex-1 flex-col"
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}
