import type { BarberoPublico, ServicioPublico, TrabajoPublico } from "@bar/shared";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";
import { usePrecargarFotos } from "../../../core/barberia/use-precargar-fotos";
import { useAlmacenReserva } from "../../../core/reserva/almacen-reserva";
import { useFlujoReserva } from "../../../core/reserva/hooks/use-flujo-reserva";
import { iniciales } from "../../../core/utilidades/texto";
import { useMovimientoReducido } from "../../../motion/hooks/use-movimiento-reducido";
import { Galeria } from "../componentes/Galeria";
import { fotoPerfil, imagenServicio, precioDesde } from "../componentes/medios";

type Pestana = "trabajos" | "servicios";

/** Perfil a pantalla completa, como una historia: se desliza de una persona a otra. */
export function ElegirBarbero() {
  const { barberia, barbero, elegirBarbero, elegirServicio, avanzar } = useFlujoReserva();
  const pasos = useAlmacenReserva((s) => s.pasos);
  const reducido = useMovimientoReducido();
  const equipo = barberia.barberos;
  const [indice, setIndice] = useState(() => Math.max(0, equipo.findIndex((b) => b.id === barbero?.id)));
  const [direccion, setDireccion] = useState(1);
  const [pestana, setPestana] = useState<Pestana>("trabajos");
  const [galeria, setGaleria] = useState<number | null>(null);
  usePrecargarFotos();

  const actual = equipo[indice];
  const servicios = useMemo(
    () => (actual ? barberia.servicios.filter((s) => actual.servicioIds.includes(s.id)) : []),
    [actual, barberia.servicios],
  );
  if (!actual) return <p className="p-6 text-center text-suave">Aún no hay nadie disponible para reservar.</p>;

  const trabajos = actual.trabajos;
  const vista: Pestana = trabajos.length === 0 ? "servicios" : pestana;

  const mover = (paso: number) => {
    if (equipo.length < 2) return;
    setDireccion(paso);
    setIndice((i) => (i + paso + equipo.length) % equipo.length);
    setGaleria(null);
  };

  const agendar = () => {
    elegirBarbero(actual.id);
    avanzar();
  };

  /** Desde la foto de un servicio: queda elegido y se salta directo al día y la hora. */
  const agendarServicio = (s: ServicioPublico) => {
    elegirBarbero(actual.id);
    elegirServicio(s.id);
    avanzar();
    if (pasos.includes("servicio")) avanzar();
  };

  return (
    <div className="relative h-[calc(100dvh-3.5rem)] overflow-hidden bg-[#2a1e22]">
      <AnimatePresence mode="popLayout" initial={false} custom={direccion}>
        <motion.div
          key={actual.id}
          custom={direccion}
          className="absolute inset-0 touch-pan-y"
          variants={{
            entrar: (d: number) => (reducido ? { opacity: 0 } : { x: `${d * 100}%` }),
            centro: { x: 0, opacity: 1 },
            salir: (d: number) => (reducido ? { opacity: 0 } : { x: `${d * -100}%` }),
          }}
          initial="entrar"
          animate="centro"
          exit="salir"
          transition={{ type: "spring", stiffness: 220, damping: 30 }}
          drag={equipo.length > 1 ? "x" : false}
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={0.35}
          onDragEnd={(_, info) => {
            if (info.offset.x < -70) mover(1);
            else if (info.offset.x > 70) mover(-1);
          }}
        >
          <Escena barbero={actual} fondo={barberia.fotoEntradaUrl} />
        </motion.div>
      </AnimatePresence>

      {equipo.length > 1 && (
        <>
          <div className="pointer-events-none absolute inset-x-3 top-2.5 z-10 flex gap-1.5" aria-hidden>
            {equipo.map((b, i) => (
              <span key={b.id} className={`h-[3px] flex-1 rounded-full ${i === indice ? "bg-white" : "bg-white/45"}`} />
            ))}
          </div>
          <BotonLado lado="izquierda" alTocar={() => mover(-1)} />
          <BotonLado lado="derecha" alTocar={() => mover(1)} />
        </>
      )}

      <motion.section
        key={`tarjeta-${actual.id}`}
        aria-label={`Perfil de ${actual.nombre}`}
        initial={reducido ? { opacity: 0 } : { opacity: 0, y: 14, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.4, ease: "easeOut" }}
        className="absolute inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 flex flex-col gap-2.5 rounded-[22px] bg-white/95 p-3.5 text-texto shadow-xl backdrop-blur"
      >
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            {actual.especialidad && <p className="truncate text-[11px] tracking-[0.12em] text-[#8a4a60] uppercase">{actual.especialidad}</p>}
            <h1 className="titulo truncate text-[34px] leading-none">{actual.nombre}</h1>
          </div>
          {equipo.length > 1 && <p className="shrink-0 pb-1 text-xs text-suave">Desliza para ver más</p>}
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          <Dato valor={precioDesde(servicios) ?? "—"} texto="desde" />
          <Dato valor={String(servicios.length)} texto={servicios.length === 1 ? "servicio" : "servicios"} />
          <Dato valor={String(trabajos.length)} texto={trabajos.length === 1 ? "trabajo" : "trabajos"} />
        </div>

        {(trabajos.length > 0 || servicios.length > 0) && (
          <div role="tablist" aria-label="Qué ver" className="flex gap-1.5 rounded-[18px] bg-superficie-alt p-[3px]">
            {trabajos.length > 0 && (
              <PestanaBoton activa={vista === "trabajos"} alTocar={() => setPestana("trabajos")}>
                Sus trabajos · {trabajos.length}
              </PestanaBoton>
            )}
            <PestanaBoton activa={vista === "servicios"} alTocar={() => setPestana("servicios")}>
              Servicios · {servicios.length}
            </PestanaBoton>
          </div>
        )}

        <div
          className="-mx-3.5 flex snap-x snap-mandatory gap-2 overflow-x-auto px-3.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          onPointerDownCapture={(e) => e.stopPropagation()}
        >
          {vista === "trabajos"
            ? trabajos.map((t, i) => <Miniatura key={t.id} trabajo={t} indice={i} alTocar={() => setGaleria(i)} />)
            : servicios.map((s) => <TarjetaServicio key={s.id} servicio={s} alTocar={() => agendarServicio(s)} />)}
        </div>

        <button type="button" onClick={agendar} className="min-h-12 rounded-full bg-acento text-[15px] font-semibold text-sobre-acento active:scale-[.98]">
          Agendar con {actual.nombre.split(" ")[0]}
        </button>
      </motion.section>

      <Galeria trabajos={trabajos} indice={galeria} alCambiar={setGaleria} />
    </div>
  );
}

/** Fondo desenfocado del local y la persona recortada encima. */
function Escena({ barbero, fondo }: { barbero: BarberoPublico; fondo: string | null }) {
  const foto = fotoPerfil(barbero);
  return (
    <>
      {fondo ? (
        <img src={fondo} alt="" draggable={false} className="absolute inset-0 size-full scale-110 object-cover blur-[7px] brightness-90" />
      ) : (
        <div className="absolute inset-0 bg-[radial-gradient(120%_80%_at_50%_20%,#f3d9df_0%,#e9d6cf_45%,#2a1e22_100%)]" />
      )}
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-[#2a1e22]/20 to-[#2a1e22]/85" />
      {foto ? (
        <motion.img
          src={foto}
          alt={barbero.nombre}
          draggable={false}
          initial={{ opacity: 0, y: 40, scale: 1.06 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }}
          className={`absolute inset-x-0 top-6 mx-auto h-[58%] w-full select-none ${barbero.fotoCuerpoUrl ? "object-contain object-bottom" : "object-cover object-top"}`}
        />
      ) : (
        <div className="absolute inset-x-0 top-[12%] mx-auto grid size-44 place-items-center rounded-full border-4 border-white bg-[#f3d9df] font-titulo text-7xl text-[#8a4a60]">
          {iniciales(barbero.nombre)}
        </div>
      )}
    </>
  );
}

function BotonLado({ lado, alTocar }: { lado: "izquierda" | "derecha"; alTocar: () => void }) {
  return (
    <button
      type="button"
      onClick={alTocar}
      aria-label={lado === "izquierda" ? "Anterior" : "Siguiente"}
      className={`absolute top-[30%] z-10 grid size-11 place-items-center rounded-full bg-white/75 text-texto ${lado === "izquierda" ? "left-1.5" : "right-1.5"}`}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
        <path d={lado === "izquierda" ? "M15 6l-6 6 6 6" : "M9 6l6 6-6 6"} />
      </svg>
    </button>
  );
}

function Dato({ valor, texto }: { valor: string; texto: string }) {
  return (
    <div className="flex min-w-0 flex-col rounded-xl bg-superficie-alt px-2 py-1.5">
      <b className="truncate text-[15px]">{valor}</b>
      <span className="text-[11px] text-suave">{texto}</span>
    </div>
  );
}

function PestanaBoton({ activa, alTocar, children }: { activa: boolean; alTocar: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={activa}
      onClick={alTocar}
      className={`min-h-9 flex-1 rounded-[15px] text-[13px] font-semibold transition-colors ${activa ? "bg-white shadow-sm" : "text-suave"}`}
    >
      {children}
    </button>
  );
}

function Miniatura({ trabajo, indice, alTocar }: { trabajo: TrabajoPublico; indice: number; alTocar: () => void }) {
  return (
    <button
      type="button"
      onClick={alTocar}
      aria-label={trabajo.titulo ? `Ver: ${trabajo.titulo}` : `Ver trabajo ${indice + 1}`}
      className="h-[108px] w-[86px] shrink-0 snap-start overflow-hidden rounded-xl bg-[#f3d9df]"
    >
      <img src={trabajo.url} alt="" loading="lazy" className="size-full object-cover" />
    </button>
  );
}

function TarjetaServicio({ servicio, alTocar }: { servicio: ServicioPublico; alTocar: () => void }) {
  const imagen = imagenServicio(servicio);
  return (
    <button
      type="button"
      onClick={alTocar}
      aria-label={`Agendar ${servicio.nombre}, ${servicio.precioTexto}`}
      className="relative h-[108px] w-[124px] shrink-0 snap-start overflow-hidden rounded-xl bg-[#f3d9df] text-left"
    >
      {imagen && <img src={imagen} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />}
      <span className="absolute inset-0 bg-gradient-to-b from-transparent from-35% to-[#2a1e22]/80" />
      <span className="absolute inset-x-2 bottom-1.5 flex flex-col text-white">
        <b className="line-clamp-2 text-xs leading-tight">{servicio.nombre}</b>
        <span className="text-[11px] opacity-90">
          {servicio.precioTexto} · {servicio.duracionMin} min
        </span>
      </span>
    </button>
  );
}
