import { motion } from "motion/react";
import { useFlujoReserva } from "../../../core/reserva/hooks/use-flujo-reserva";
import { iniciales } from "../../../core/utilidades/texto";
import { imagenServicio } from "../componentes/medios";

/** "¿Qué te quieres hacer?": cabecera con la persona elegida y una hoja con los servicios y sus fotos. */
export function ElegirServicio() {
  const { barbero, serviciosDelBarbero, servicio, elegirServicio, avanzar } = useFlujoReserva();
  const portada = barbero?.trabajos[0]?.url ?? null;

  return (
    <div className="flex min-h-[calc(100dvh-3.5rem)] flex-col">
      <div className="relative flex h-40 shrink-0 flex-col items-center justify-end overflow-hidden pb-3">
        {portada && <img src={portada} alt="" className="absolute inset-0 size-full scale-110 object-cover blur-sm" />}
        <div className="absolute inset-0 bg-gradient-to-b from-fondo/0 from-30% to-fondo/95" />
        {barbero && (
          <>
            <div className="relative size-[70px]">
              {barbero.fotoUrl ? (
                <img src={barbero.fotoUrl} alt="" className="size-[70px] rounded-full border-[3px] border-white bg-[#f3d9df] object-cover object-[center_10%]" />
              ) : (
                <span className="grid size-[70px] place-items-center rounded-full border-[3px] border-white bg-[#f3d9df] font-titulo text-3xl text-[#8a4a60]">
                  {iniciales(barbero.nombre)}
                </span>
              )}
              <span className="absolute right-[-2px] bottom-0.5 grid size-[22px] place-items-center rounded-full border-2 border-white bg-acento" aria-hidden>
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round"><path d="M5 12l5 5 9-10" /></svg>
              </span>
            </div>
            <span className="relative mt-1.5 text-[15px] font-semibold">{barbero.nombre}</span>
            {barbero.especialidad && <span className="relative text-xs text-suave">{barbero.especialidad}</span>}
          </>
        )}
      </div>

      <motion.div
        initial={{ y: "35%" }}
        animate={{ y: 0 }}
        transition={{ duration: 0.42, ease: [0.2, 0.8, 0.2, 1] }}
        className="flex flex-1 flex-col gap-2.5 rounded-t-[26px] bg-superficie px-[18px] pt-4 shadow-[0_-6px_24px_rgba(42,30,34,.08)]"
      >
        <h1 className="titulo text-[32px] leading-none">Agendar con {barbero?.nombre.split(" ")[0] ?? "nosotros"}</h1>
        <p className="text-sm font-semibold">¿Qué te quieres hacer?</p>
        <ul className="flex flex-col gap-2" role="radiogroup" aria-label="Servicios">
          {serviciosDelBarbero.map((s) => {
            const activo = servicio?.id === s.id;
            const imagen = imagenServicio(s);
            return (
              <li key={s.id}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={activo}
                  onClick={() => elegirServicio(s.id)}
                  className={`flex w-full items-center gap-3 rounded-2xl border-2 p-2 pr-3 text-left transition-colors ${activo ? "border-acento bg-superficie-alt" : "border-borde"}`}
                >
                  <span className={`grid size-[18px] shrink-0 place-items-center rounded-full border-2 ${activo ? "border-acento" : "border-[#d9c3ca]"}`}>
                    {activo && <span className="size-2 rounded-full bg-acento" />}
                  </span>
                  {imagen ? (
                    <img src={imagen} alt="" loading="lazy" className="size-[52px] shrink-0 rounded-xl bg-[#f3d9df] object-cover" />
                  ) : (
                    <span className="grid size-[52px] shrink-0 place-items-center rounded-xl bg-[#f3d9df] font-titulo text-xl text-[#8a4a60]">{s.nombre.charAt(0)}</span>
                  )}
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-sm font-semibold">{s.nombre}</span>
                    <span className="text-xs text-suave">{s.duracionMin} min</span>
                  </span>
                  <span className="text-sm font-semibold whitespace-nowrap">{s.precioTexto}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <span className="flex-1" />
        <div className="sticky bottom-0 -mx-[18px] bg-gradient-to-t from-superficie from-70% to-transparent px-[18px] pt-5 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            disabled={!servicio}
            onClick={avanzar}
            className="min-h-[50px] w-full rounded-full bg-acento text-[15px] font-semibold text-sobre-acento transition-opacity disabled:opacity-40"
          >
            {servicio ? `Continuar · ${servicio.precioTexto}` : "Elige un servicio"}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
