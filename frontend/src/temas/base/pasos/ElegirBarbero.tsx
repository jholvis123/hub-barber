import { motion } from "motion/react";
import { useFlujoReserva } from "../../../core/reserva/hooks/use-flujo-reserva";
import { Avatar } from "../../../ui/componentes/Avatar";
import { Boton } from "../../../ui/componentes/Boton";
import { IconoFlecha } from "../../../ui/iconos/iconos";
import { resorteSeleccion } from "../animaciones/animaciones";
import { BarraAccion } from "../componentes/BarraAccion";
import { Titulo } from "../componentes/Titulo";

export function ElegirBarbero() {
  const { barberia, barbero, elegirBarbero, avanzar } = useFlujoReserva();

  return (
    <>
      <Titulo texto="Elige tu barbero" subtitulo="¿Con quién te atiendes hoy?" />
      <ul className="grid grid-cols-2 gap-3 px-5">
        {barberia.barberos.map((b, i) => {
          const activo = barbero?.id === b.id;
          return (
            <motion.li
              key={b.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.05 * i }}
            >
              <motion.button
                onClick={() => elegirBarbero(b.id)}
                whileTap={{ scale: 0.96 }}
                animate={{ scale: activo ? 1.02 : 1 }}
                transition={resorteSeleccion}
                aria-pressed={activo}
                className={`relative w-full overflow-hidden rounded-tema border-2 bg-superficie text-left transition-colors ${activo ? "border-acento" : "border-transparent"}`}
              >
                <Avatar nombre={b.nombre} fotoUrl={b.fotoUrl} className="aspect-[4/5] w-full text-7xl" />
                <div className="p-3">
                  <p className="font-semibold text-texto">{b.nombre}</p>
                  {b.especialidad && <p className="truncate text-xs text-suave">{b.especialidad}</p>}
                </div>
              </motion.button>
            </motion.li>
          );
        })}
      </ul>
      <BarraAccion>
        <Boton deshabilitado={!barbero} onClick={avanzar}>
          {barbero ? `Continuar con ${barbero.nombre}` : "Elige un barbero"} <IconoFlecha />
        </Boton>
      </BarraAccion>
    </>
  );
}
