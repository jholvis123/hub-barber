import { useFlujoReserva } from "../../../core/reserva/hooks/use-flujo-reserva";
import { Avatar } from "../../../ui/componentes/Avatar";

/** Tarjeta "Con Mateo · Corte y barba — Cambiar", para no perder de vista lo elegido. */
export function ResumenSeleccion({ alCambiar }: { alCambiar: () => void }) {
  const { barbero, servicio } = useFlujoReserva();
  if (!barbero) return null;
  return (
    <div className="mx-5 mb-5 flex items-center gap-3 rounded-tema border border-borde bg-superficie p-3">
      <Avatar nombre={barbero.nombre} fotoUrl={barbero.fotoUrl} className="size-11 rounded-full text-2xl" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold text-texto">Con {barbero.nombre}</p>
        {servicio && (
          <p className="truncate text-sm text-suave">
            {servicio.nombre} · {servicio.duracionMin} min · {servicio.precioTexto}
          </p>
        )}
      </div>
      <button onClick={alCambiar} className="text-sm font-semibold text-acento">
        Cambiar
      </button>
    </div>
  );
}
