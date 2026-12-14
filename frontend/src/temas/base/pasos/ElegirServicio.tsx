import { motion } from "motion/react";
import { useFlujoReserva } from "../../../core/reserva/hooks/use-flujo-reserva";
import { Boton } from "../../../ui/componentes/Boton";
import { IconoFlecha, IconoReloj } from "../../../ui/iconos/iconos";
import { BarraAccion } from "../componentes/BarraAccion";
import { ResumenSeleccion } from "../componentes/ResumenSeleccion";
import { Titulo } from "../componentes/Titulo";

export function ElegirServicio() {
  const { serviciosDelBarbero, servicio, elegirServicio, avanzar, retroceder } = useFlujoReserva();

  return (
    <>
      <Titulo texto="Elige tu servicio" />
      <ResumenSeleccion alCambiar={retroceder} />
      <ul className="flex flex-col gap-3 px-5">
        {serviciosDelBarbero.map((s, i) => {
          const activo = servicio?.id === s.id;
          return (
            <motion.li key={s.id} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.04 * i }}>
              <button
                onClick={() => elegirServicio(s.id)}
                aria-pressed={activo}
                className={`flex w-full items-center gap-4 rounded-tema border-2 bg-superficie p-4 text-left transition-colors ${activo ? "border-acento" : "border-borde"}`}
              >
                <span className={`grid size-5 shrink-0 place-items-center rounded-full border-2 ${activo ? "border-acento" : "border-borde"}`}>
                  <motion.span className="size-2.5 rounded-full bg-acento" initial={false} animate={{ scale: activo ? 1 : 0 }} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-texto">{s.nombre}</span>
                  {s.descripcion && <span className="block truncate text-sm text-suave">{s.descripcion}</span>}
                </span>
                <span className="text-right">
                  <span className="block font-semibold text-texto">{s.precioTexto}</span>
                  <span className="flex items-center justify-end gap-1 text-xs text-suave">
                    <IconoReloj width={12} height={12} /> {s.duracionMin} min
                  </span>
                </span>
              </button>
            </motion.li>
          );
        })}
      </ul>
      <BarraAccion>
        <Boton deshabilitado={!servicio} onClick={avanzar}>
          Continuar <IconoFlecha />
        </Boton>
      </BarraAccion>
    </>
  );
}
