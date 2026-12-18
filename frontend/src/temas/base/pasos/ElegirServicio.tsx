import type { ServicioPublico } from "@bar/shared";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useState } from "react";
import { useFlujoReserva } from "../../../core/reserva/hooks/use-flujo-reserva";
import { useMovimientoReducido } from "../../../motion/hooks/use-movimiento-reducido";
import { Boton } from "../../../ui/componentes/Boton";
import { IconoFlecha, IconoReloj } from "../../../ui/iconos";
import { BarraAccion } from "../componentes/BarraAccion";
import { HojaServicio } from "../componentes/HojaServicio";
import { MiniaturaServicio, MuestraServicio } from "../componentes/MuestraServicio";
import { ResumenSeleccion } from "../componentes/ResumenSeleccion";
import { Titulo } from "../componentes/Titulo";

export function ElegirServicio() {
  const { barberia, serviciosDelBarbero, servicio, elegirServicio, avanzar, retroceder } = useFlujoReserva();
  const reducido = useMovimientoReducido();
  const [enHoja, setEnHoja] = useState<ServicioPublico | null>(null);
  const cerrarHoja = useCallback(() => setEnHoja(null), []);
  const miniatura = barberia.estiloServicios === "miniatura";
  const conMedia = serviciosDelBarbero.some((s) => s.media);

  return (
    <>
      <Titulo texto="Elige tu servicio" />
      <ResumenSeleccion alCambiar={retroceder} />
      {miniatura && conMedia && <p className="-mt-1 mb-3 px-5 text-sm text-suave">Toca un servicio para verlo en grande.</p>}
      <ul className="flex flex-col gap-3 px-5">
        {serviciosDelBarbero.map((s, i) => {
          const activo = servicio?.id === s.id;
          const abierto = !miniatura && activo && s.media;
          return (
            <motion.li key={s.id} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.04 * i }}>
              <div className={`overflow-hidden rounded-tema border-2 bg-superficie transition-colors ${activo ? "border-acento" : "border-borde"}`}>
                <button
                  onClick={() => (miniatura && s.media ? setEnHoja(s) : elegirServicio(s.id))}
                  aria-pressed={activo}
                  aria-expanded={!miniatura && s.media ? Boolean(abierto) : undefined}
                  aria-haspopup={miniatura && s.media ? "dialog" : undefined}
                  className={`flex w-full items-center gap-4 text-left ${miniatura && s.media ? "p-2.5 pr-4" : "p-4"}`}
                >
                  {miniatura && s.media ? (
                    <MiniaturaServicio media={s.media} />
                  ) : (
                    <span className={`grid size-5 shrink-0 place-items-center rounded-full border-2 ${activo ? "border-acento" : "border-borde"}`}>
                      <motion.span className="size-2.5 rounded-full bg-acento" initial={false} animate={{ scale: activo ? 1 : 0 }} />
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-texto">{s.nombre}</span>
                    {s.descripcion && <span className={`block text-sm text-suave ${abierto ? "" : "truncate"}`}>{s.descripcion}</span>}
                    {s.media && !activo && <span className="mt-0.5 block text-xs font-semibold text-acento">{miniatura ? "Ver ›" : s.media.tipo === "video" ? "▶ Ver video" : "Ver foto"}</span>}
                  </span>
                  <span className="text-right">
                    <span className="block font-semibold text-texto">{s.precioTexto}</span>
                    <span className="flex items-center justify-end gap-1 text-xs text-suave">
                      <IconoReloj width={12} height={12} /> {s.duracionMin} min
                    </span>
                  </span>
                </button>
                <AnimatePresence initial={false}>
                  {abierto && s.media && (
                    <motion.div
                      key="muestra"
                      initial={reducido ? { opacity: 0 } : { height: 0, opacity: 0 }}
                      animate={reducido ? { opacity: 1 } : { height: "auto", opacity: 1 }}
                      exit={reducido ? { opacity: 0 } : { height: 0, opacity: 0 }}
                      transition={{ duration: reducido ? 0.15 : 0.3, ease: [0.22, 1, 0.36, 1] }}
                    >
                      <div className="px-3 pb-3">
                        <MuestraServicio media={s.media} nombre={s.nombre} className="aspect-video w-full rounded-[calc(var(--t-radio)*0.7)] bg-fondo" />
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </motion.li>
          );
        })}
      </ul>
      <BarraAccion>
        <Boton deshabilitado={!servicio} onClick={avanzar}>
          Continuar <IconoFlecha />
        </Boton>
      </BarraAccion>
      {miniatura && (
        <HojaServicio
          servicio={enHoja}
          alCerrar={cerrarHoja}
          alElegir={() => {
            if (enHoja) elegirServicio(enHoja.id);
            setEnHoja(null);
          }}
        />
      )}
    </>
  );
}
