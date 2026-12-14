import { motion } from "motion/react";
import { useFlujoReserva } from "../../../core/reserva/hooks/use-flujo-reserva";
import { IconoAtras } from "../../../ui/iconos/iconos";

/** Barra superior: botón volver, nombre de la barbería y progreso del flujo. */
export function Encabezado() {
  const { barberia, paso, numeroPaso, totalPasos, puedeRetroceder, retroceder } = useFlujoReserva();
  const progreso = paso === "confirmado" ? 1 : numeroPaso / totalPasos;

  return (
    <header className="sticky top-0 z-20 bg-fondo/85 px-5 pt-4 pb-3 backdrop-blur-md">
      <div className="flex h-10 items-center gap-3">
        <motion.button
          onClick={retroceder}
          aria-label="Volver"
          className="grid size-10 place-items-center rounded-full border border-borde text-texto"
          animate={{ opacity: puedeRetroceder ? 1 : 0, scale: puedeRetroceder ? 1 : 0.8 }}
          style={{ pointerEvents: puedeRetroceder ? "auto" : "none" }}
        >
          <IconoAtras />
        </motion.button>
        <p className="titulo flex-1 truncate text-lg text-texto">{barberia.nombre}</p>
        {paso !== "confirmado" && (
          <span className="text-xs font-medium tracking-wide text-suave">
            Paso {numeroPaso}/{totalPasos}
          </span>
        )}
      </div>
      <div className="mt-3 h-1 overflow-hidden rounded-full bg-superficie-alt">
        <motion.div
          className="h-full rounded-full bg-acento"
          initial={false}
          animate={{ width: `${progreso * 100}%` }}
          transition={{ type: "spring", stiffness: 120, damping: 20 }}
        />
      </div>
    </header>
  );
}
