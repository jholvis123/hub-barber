import { AnimatePresence, motion } from "motion/react";
import { useEffect } from "react";
import { useDias } from "../../../core/reserva/hooks/use-dias";
import { useDisponibilidad } from "../../../core/reserva/hooks/use-disponibilidad";
import { useFlujoReserva } from "../../../core/reserva/hooks/use-flujo-reserva";
import { agruparPorMomento, hora12 } from "../../../core/utilidades/fechas/fechas";
import { Boton } from "../../../ui/componentes/Boton";
import { IconoFlecha } from "../../../ui/iconos/iconos";
import { BarraAccion } from "../componentes/BarraAccion";
import { ResumenSeleccion } from "../componentes/ResumenSeleccion";
import { Titulo } from "../componentes/Titulo";

export function ElegirHora() {
  const { fecha, horario, elegirFecha, elegirHorario, avanzar, retroceder } = useFlujoReserva();
  const dias = useDias(14);
  const { data, isLoading, isError, refetch } = useDisponibilidad();

  useEffect(() => {
    if (!fecha && dias[0]) elegirFecha(dias[0].fecha);
  }, [fecha, dias, elegirFecha]);

  // Si el horario elegido se ocupó (refresco cada 30 s), se deselecciona.
  useEffect(() => {
    if (horario && data && !data.horarios.some((h) => h.inicio === horario.inicio && h.disponible)) {
      elegirHorario(null);
    }
  }, [data, horario, elegirHorario]);

  const mesVisible = dias.find((d) => d.fecha === fecha)?.mes ?? dias[0]?.mes ?? "";
  const grupos = data ? agruparPorMomento(data.horarios) : [];

  return (
    <>
      <Titulo texto="Elige tu hora" />
      <ResumenSeleccion alCambiar={retroceder} />

      <p className="px-5 pb-2 text-sm font-semibold capitalize text-texto">{mesVisible}</p>
      <div className="ocultar-scroll flex gap-2 overflow-x-auto px-5 pb-4">
        {dias.map((d) => {
          const activo = d.fecha === fecha;
          return (
            <button
              key={d.fecha}
              onClick={() => elegirFecha(d.fecha)}
              aria-pressed={activo}
              className={`relative flex h-18 w-14 shrink-0 flex-col items-center justify-center rounded-tema border transition-colors ${activo ? "border-acento text-sobre-acento" : "border-borde bg-superficie text-texto"}`}
            >
              {activo && (
                <motion.span layoutId="dia-activo" className="absolute inset-0 rounded-tema bg-acento" transition={{ type: "spring", stiffness: 400, damping: 32 }} />
              )}
              <span className="relative text-xs capitalize opacity-80">{d.esHoy ? "Hoy" : d.diaCorto}</span>
              <span className="relative text-xl font-bold">{d.numero}</span>
            </button>
          );
        })}
      </div>

      <div className="px-5 pb-4">
        <AnimatePresence mode="wait">
          {isLoading ? (
            <motion.div key="cargando" exit={{ opacity: 0 }} className="grid grid-cols-3 gap-2">
              {Array.from({ length: 9 }, (_, i) => (
                <div key={i} className="h-12 animate-pulse rounded-tema bg-superficie-alt" />
              ))}
            </motion.div>
          ) : isError ? (
            <motion.div key="error" className="py-8 text-center text-suave">
              No pudimos cargar los horarios.{" "}
              <button onClick={() => refetch()} className="font-semibold text-acento">Reintentar</button>
            </motion.div>
          ) : grupos.length === 0 ? (
            <motion.p key="vacio" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="py-10 text-center text-suave">
              No hay horarios este día. Prueba con otra fecha.
            </motion.p>
          ) : (
            <motion.div key={fecha} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex flex-col gap-5">
              {grupos.map((g) => (
                <section key={g.momento}>
                  <h2 className="mb-2 text-xs font-semibold tracking-widest text-suave uppercase">{g.momento}</h2>
                  <div className="grid grid-cols-3 gap-2">
                    {g.horarios.map((h, i) => {
                      const activo = horario?.inicio === h.inicio;
                      return (
                        <motion.button
                          key={h.inicio}
                          initial={{ opacity: 0, scale: 0.9 }}
                          animate={{ opacity: 1, scale: activo ? 1.04 : 1 }}
                          transition={{ delay: i * 0.02, type: "spring", stiffness: 400, damping: 25 }}
                          whileTap={h.disponible ? { scale: 0.95 } : undefined}
                          disabled={!h.disponible}
                          onClick={() => elegirHorario(h)}
                          aria-pressed={activo}
                          className={`h-12 rounded-tema border text-sm font-semibold transition-colors ${
                            activo
                              ? "border-acento bg-acento text-sobre-acento"
                              : h.disponible
                                ? "border-borde bg-superficie text-texto"
                                : "border-transparent bg-transparent text-suave/50 line-through"
                          }`}
                        >
                          {hora12(h.hora)}
                        </motion.button>
                      );
                    })}
                  </div>
                </section>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <BarraAccion>
        <Boton deshabilitado={!horario} onClick={avanzar}>
          {horario ? `Reservar a las ${hora12(horario.hora)}` : "Elige una hora"} <IconoFlecha />
        </Boton>
      </BarraAccion>
    </>
  );
}
