import { AnimatePresence, motion, type Variants } from "motion/react";
import { useState } from "react";
import { usePrecargarFotos } from "../../../core/barberia/use-precargar-fotos";
import { useFlujoReserva } from "../../../core/reserva/hooks/use-flujo-reserva";
import { useMovimientoReducido } from "../../../motion/hooks/use-movimiento-reducido";
import { mayusculas } from "../../../core/utilidades/texto";
import { PantallaCompleta } from "../../../motion/efectos/PantallaCompleta";
import { TextoPorLetras } from "../../../motion/efectos/TextoPorLetras";
import { Avatar } from "../../../ui/componentes/Avatar";
import { Boton } from "../../../ui/componentes/Boton";
import { IconoFlecha } from "../../../ui/iconos";
import { BarraAccion } from "../../base/componentes/BarraAccion";
import { FondoMarca } from "../componentes/FondoMarca";

/** Curva ease-out suave: arranca con decisión y se posa sin rebote. */
const EASE_SALIDA = [0.22, 1, 0.36, 1] as const;

/** Cambio de barbero tipo diapositiva. */
const deslizar: Variants = {
  entrar: (d: number) => ({ x: `${d * 100}%`, opacity: 0, zIndex: 1 }),
  centro: { x: "0%", opacity: 1, zIndex: 1, transition: { duration: 0.6, ease: EASE_SALIDA } },
  salir: (d: number) => ({ x: `${d * -28}%`, opacity: 0, zIndex: 0, transition: { duration: 0.6, ease: EASE_SALIDA } }),
};

/** Con movimiento reducido: un fundido corto, sin desplazamiento. */
const fundir: Variants = {
  entrar: { opacity: 0, zIndex: 1 },
  centro: { opacity: 1, zIndex: 1, transition: { duration: 0.2 } },
  salir: { opacity: 0, zIndex: 0, transition: { duration: 0.2 } },
};

/** Con fondo de marca: solo el cuerpo entra y sale, con un leve giro. */
const cuerpo: Variants = {
  entrar: (d: number) => ({ x: `${d * 70}%`, rotate: d * 6, opacity: 0 }),
  centro: { x: "0%", rotate: 0, opacity: 1, transition: { duration: 0.6, ease: EASE_SALIDA } },
  salir: (d: number) => ({ x: `${d * -70}%`, rotate: d * -6, opacity: 0, transition: { duration: 0.5, ease: EASE_SALIDA } }),
};

/** El nombre vertical sube o baja al cambiar. */
const nombreVertical: Variants = {
  entrar: (d: number) => ({ y: d * 40, opacity: 0 }),
  centro: { y: 0, opacity: 1, transition: { duration: 0.5, ease: EASE_SALIDA } },
  salir: (d: number) => ({ y: d * -40, opacity: 0, transition: { duration: 0.3 } }),
};

/** Barbero en grande con su nombre en vertical; se cambia con los números de abajo. */
export function ElegirBarbero() {
  const { barberia, barbero, elegirBarbero, avanzar } = useFlujoReserva();
  const barberos = barberia.barberos;
  const [indice, setIndice] = useState(() => Math.max(0, barberos.findIndex((b) => b.id === barbero?.id)));
  const [direccion, setDireccion] = useState(1);
  const reducido = useMovimientoReducido();
  const [celebrando, setCelebrando] = useState(false);
  usePrecargarFotos("cuerpo");
  const actual = barberos[indice];
  const estilo = barberia.estiloBarberos ?? "clasico";
  const marca = typeof barberia.tema.marca.logoTexto === "string" && barberia.tema.marca.logoTexto.trim() ? barberia.tema.marca.logoTexto : barberia.nombre;
  if (!actual) return null;

  const agendar = () => {
    elegirBarbero(actual.id);
    setCelebrando(true);
  };

  return (
    <>
      {estilo === "clasico" ? (
        <div className="relative mx-5 mt-2 h-[52vh] min-h-80 overflow-hidden rounded-tema">
          <AnimatePresence initial={false} custom={direccion}>
            <motion.div
              key={actual.id}
              className="absolute inset-0 will-change-transform"
              custom={direccion}
              variants={reducido ? fundir : deslizar}
              initial="entrar"
              animate="centro"
              exit="salir"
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
                initial={reducido ? { opacity: 0 } : { y: 60, opacity: 0 }}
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
      ) : (
        <div className="relative mx-5 mt-2 h-[52vh] min-h-80 overflow-hidden rounded-tema bg-[radial-gradient(120%_80%_at_50%_30%,color-mix(in_srgb,var(--t-acento)_22%,var(--t-superficie))_0%,var(--t-superficie)_55%,var(--t-fondo)_100%)]">
          <FondoMarca estilo={estilo} nombre={marca} />
          <div aria-hidden="true" className="sombra-flotar absolute bottom-[4%] left-1/2 -ml-[100px] h-[26px] w-[200px] rounded-[50%] bg-[radial-gradient(closest-side,rgba(0,0,0,.85),transparent)]" />
          <AnimatePresence initial={false} custom={direccion}>
            <motion.div
              key={actual.id}
              className="absolute inset-x-0 top-[6%] bottom-[6%] will-change-transform"
              custom={direccion}
              variants={reducido ? fundir : cuerpo}
              initial="entrar"
              animate="centro"
              exit="salir"
            >
              <div className="flotar flex size-full items-end justify-center">
                {actual.fotoCuerpoUrl ? (
                  <img
                    src={actual.fotoCuerpoUrl}
                    alt={actual.nombre}
                    draggable={false}
                    className="size-full select-none object-contain object-bottom drop-shadow-[0_18px_24px_rgba(0,0,0,.55)]"
                  />
                ) : (
                  <Avatar
                    nombre={actual.nombre}
                    fotoUrl={actual.fotoUrl}
                    className="mb-[6%] aspect-[3/4] h-[70%] rounded-t-full rounded-b-tema text-[5rem] shadow-[0_18px_30px_rgba(0,0,0,.5)]"
                  />
                )}
              </div>
            </motion.div>
          </AnimatePresence>
          <AnimatePresence initial={false} custom={direccion}>
            <motion.p
              key={actual.id}
              aria-hidden="true"
              className="titulo absolute top-4 left-3 text-7xl text-texto [writing-mode:vertical-rl] rotate-180"
              custom={direccion}
              variants={reducido ? fundir : nombreVertical}
              initial="entrar"
              animate="centro"
              exit="salir"
            >
              {mayusculas(actual.nombre)}
            </motion.p>
          </AnimatePresence>
          {actual.especialidad && (
            <p className="absolute right-4 bottom-4 text-xs tracking-widest text-texto/80 uppercase">{actual.especialidad}</p>
          )}
        </div>
      )}

      <h1 className="titulo px-5 pt-5 text-4xl text-texto">Elige tu barbero</h1>

      <div className="flex gap-2 px-5 pt-4">
        {barberos.map((b, i) => {
          const activo = i === indice;
          return (
            <button
              key={b.id}
              onClick={() => {
                if (i === indice) return;
                setDireccion(i > indice ? 1 : -1);
                setIndice(i);
              }}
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
