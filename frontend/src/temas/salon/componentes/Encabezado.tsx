import { useFlujoReserva } from "../../../core/reserva/hooks/use-flujo-reserva";
import { IconoAtras } from "../../../ui/iconos";

/** Barra blanca de la web: volver, nombre en serifa y el paso actual. */
export function Encabezado() {
  const { barberia, numeroPaso, totalPasos, puedeRetroceder, retroceder } = useFlujoReserva();
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-borde bg-superficie px-2">
      <button
        onClick={retroceder}
        aria-label="Volver"
        className="grid size-11 place-items-center rounded-full text-texto transition-opacity"
        style={{ opacity: puedeRetroceder ? 1 : 0, pointerEvents: puedeRetroceder ? "auto" : "none" }}
      >
        <IconoAtras />
      </button>
      <p className="titulo flex-1 truncate text-center text-2xl leading-none text-texto">{barberia.nombre}</p>
      <span className="w-11 text-center text-xs text-suave" aria-label={`Paso ${numeroPaso} de ${totalPasos}`}>
        {numeroPaso}/{totalPasos}
      </span>
    </header>
  );
}
