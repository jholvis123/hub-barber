import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { usePrecargarFotos } from "../../../core/barberia/hooks/use-precargar-fotos";
import { useFlujoReserva } from "../../../core/reserva/hooks/use-flujo-reserva";
import { Avatar } from "../../../ui/componentes/Avatar";
import { Boton } from "../../../ui/componentes/Boton";
import { IconoFlecha } from "../../../ui/iconos/iconos";
import { BarraAccion } from "../../base/componentes/BarraAccion";

/** Carrusel: un barbero a la vez dentro de un marco en arco; se desliza con el dedo. */
export function ElegirBarbero() {
  const { barberia, barbero, elegirBarbero, avanzar } = useFlujoReserva();
  const barberos = barberia.barberos;
  const [indice, setIndice] = useState(() => Math.max(0, barberos.findIndex((b) => b.id === barbero?.id)));
  const [direccion, setDireccion] = useState(1);
  const [elegido, setElegido] = useState<string | null>(null);
  usePrecargarFotos();
  const actual = barberos[indice];

  const mover = (paso: number) => {
    const nuevo = (indice + paso + barberos.length) % barberos.length;
    setDireccion(paso);
    setIndice(nuevo);
  };

  const reservar = () => {
    if (!actual) return;
    elegirBarbero(actual.id);
    setElegido(actual.nombre);
    window.setTimeout(avanzar, 1300);
  };

  if (!actual) return null;

  return (
    <>
      <div className="px-6 pt-3">
        <p className="text-sm text-suave">Hola</p>
        <h1 className="titulo text-4xl text-texto">Elige a tu barbero</h1>
      </div>

      <div className="relative mx-auto mt-6 w-full max-w-[19rem] px-6">
        <AnimatePresence mode="popLayout" custom={direccion} initial={false}>
          <motion.div
            key={actual.id}
            custom={direccion}
            variants={{
              entrar: (d: number) => ({ x: d * 120, opacity: 0, rotate: d * 3 }),
              centro: { x: 0, opacity: 1, rotate: 0 },
              salir: (d: number) => ({ x: d * -120, opacity: 0, rotate: d * -3 }),
            }}
            initial="entrar"
            animate="centro"
            exit="salir"
            transition={{ type: "spring", stiffness: 200, damping: 26 }}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.6}
            onDragEnd={(_, info) => {
              if (info.offset.x < -60) mover(1);
              else if (info.offset.x > 60) mover(-1);
            }}
            className="cursor-grab touch-pan-y active:cursor-grabbing"
          >
            <div className="overflow-hidden rounded-t-full border border-borde bg-superficie-alt p-2">
              <Avatar nombre={actual.nombre} fotoUrl={actual.fotoUrl} className="aspect-[3/4] w-full rounded-t-full text-8xl" />
            </div>
            <div className="mt-4 text-center">
              <p className="titulo text-4xl text-texto italic">{actual.nombre}</p>
              {actual.especialidad && <p className="mt-1 text-xs tracking-[0.25em] text-suave uppercase">{actual.especialidad}</p>}
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="mt-5 flex justify-center gap-2" role="tablist" aria-label="Barberos">
        {barberos.map((b, i) => (
          <button
            key={b.id}
            role="tab"
            aria-selected={i === indice}
            aria-label={b.nombre}
            onClick={() => { setDireccion(i > indice ? 1 : -1); setIndice(i); }}
            className="p-1"
          >
            <motion.span className="block h-1.5 rounded-full bg-acento" animate={{ width: i === indice ? 22 : 6, opacity: i === indice ? 1 : 0.3 }} />
          </button>
        ))}
      </div>

      <BarraAccion>
        <Boton onClick={reservar} deshabilitado={Boolean(elegido)}>
          Reservar con {actual.nombre} <IconoFlecha />
        </Boton>
      </BarraAccion>

      <AnimatePresence>
        {elegido && (
          <motion.div
            className="fixed inset-0 z-50 grid place-items-center bg-fondo/90 px-8 text-center backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.p
              className="titulo text-4xl text-texto italic"
              initial={{ opacity: 0, y: 16, filter: "blur(4px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              transition={{ delay: 0.15, duration: 0.7 }}
            >
              Excelente elección,
              <br />
              {elegido} te espera
            </motion.p>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
