import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { usePrecargarFotos } from "../../../core/barberia/hooks/use-precargar-fotos";
import { useFlujoReserva } from "../../../core/reserva/hooks/use-flujo-reserva";
import { mayusculas } from "../../../core/utilidades/texto/texto";
import { PantallaCompleta } from "../../../motion/efectos/PantallaCompleta";
import { TextoPorLetras } from "../../../motion/primitivas/TextoPorLetras";
import { Avatar } from "../../../ui/componentes/Avatar";
import { Boton } from "../../../ui/componentes/Boton";
import { IconoFlecha } from "../../../ui/iconos/iconos";
import { BarraAccion } from "../../base/componentes/BarraAccion";

/** Barbero en grande con su nombre en vertical; se cambia con los números de abajo. */
export function ElegirBarbero() {
  const { barberia, barbero, elegirBarbero, avanzar } = useFlujoReserva();
  const barberos = barberia.barberos;
  const [indice, setIndice] = useState(() => Math.max(0, barberos.findIndex((b) => b.id === barbero?.id)));
  const [celebrando, setCelebrando] = useState(false);
  usePrecargarFotos("cuerpo");
  const actual = barberos[indice];
  if (!actual) return null;

  const agendar = () => {
    elegirBarbero(actual.id);
    setCelebrando(true);
  };

  return (
    <>
      <div className="relative mx-5 mt-2 h-[52vh] min-h-80 overflow-hidden rounded-tema">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={actual.id}
            className="absolute inset-0"
            initial={{ opacity: 0, scale: 1.08 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.45, ease: [0.2, 0.8, 0.2, 1] }}
          >
            <Avatar
              nombre={actual.nombre}
              fotoUrl={actual.fotoCuerpoUrl ?? actual.fotoUrl}
              encuadre={actual.fotoCuerpoUrl ? "completo" : "cubrir"}
              className="size-full text-[10rem]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-fondo via-transparent to-transparent" />
            <motion.p
              className="titulo absolute top-4 left-3 text-7xl text-texto [writing-mode:vertical-rl] rotate-180"
              initial={{ y: 60, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.1, type: "spring", stiffness: 160, damping: 20 }}
            >
              {mayusculas(actual.nombre)}
            </motion.p>
            {actual.especialidad && (
              <p className="absolute right-4 bottom-4 text-xs tracking-widest text-texto/80 uppercase">{actual.especialidad}</p>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      <h1 className="titulo px-5 pt-5 text-4xl text-texto">Elige tu barbero</h1>

      <div className="flex gap-2 px-5 pt-4">
        {barberos.map((b, i) => {
          const activo = i === indice;
          return (
            <button
              key={b.id}
              onClick={() => setIndice(i)}
              aria-label={b.nombre}
              aria-pressed={activo}
              className="relative grid h-14 flex-1 place-items-center rounded-tema border border-borde"
            >
              {activo && <motion.span layoutId="numero-activo" className="absolute inset-0 rounded-tema bg-acento" transition={{ type: "spring", stiffness: 420, damping: 32 }} />}
              <motion.span
                className={`titulo relative text-2xl ${activo ? "text-sobre-acento" : "text-texto"}`}
                animate={{ scale: activo ? 1.25 : 1 }}
              >
                {i + 1}
              </motion.span>
            </button>
          );
        })}
      </div>

      <BarraAccion>
        <Boton onClick={agendar} deshabilitado={celebrando}>
          Agendar con {actual.nombre} <IconoFlecha />
        </Boton>
      </BarraAccion>

      <AnimatePresence>
        {celebrando && (
          <PantallaCompleta fondo="var(--t-acento)" colorTexto="var(--t-sobre-acento)" alTerminar={avanzar} duracion={1500}>
            <p className="titulo text-6xl leading-[0.95]">
              <TextoPorLetras texto="¡VAMOS CON" retraso={0.3} />
              <br />
              <TextoPorLetras texto={`${mayusculas(actual.nombre)}!`} retraso={0.55} />
            </p>
          </PantallaCompleta>
        )}
      </AnimatePresence>
    </>
  );
}
