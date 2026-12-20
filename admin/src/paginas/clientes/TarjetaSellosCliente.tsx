import type { TarjetaSellos } from "@bar/shared";
import { Insignia } from "../../ui/componentes/Insignia";

/** "4 / 6" o "Premio listo", para la lista de clientes. */
export function ChipSellos({ tarjeta }: { tarjeta: TarjetaSellos }) {
  if (tarjeta.premioListo) return <Insignia tono="exito">Premio listo</Insignia>;
  return <Insignia tono={tarjeta.sellos > 0 ? "acento" : "neutro"}>{`${tarjeta.sellos} / ${tarjeta.meta}`}</Insignia>;
}

/** Fila de sellos de la tarjeta. */
export function FilaSellos({ tarjeta }: { tarjeta: TarjetaSellos }) {
  return (
    <div className="flex flex-wrap gap-1.5" aria-label={`${tarjeta.sellos} de ${tarjeta.meta} sellos`}>
      {Array.from({ length: tarjeta.meta }, (_, i) => (
        <span
          key={i}
          aria-hidden
          className={`grid size-7 place-items-center rounded-full border text-xs font-bold ${
            i < tarjeta.sellos ? "border-acento bg-acento text-sobre-acento" : "border-linea text-tinta-tenue"
          }`}
        >
          {i < tarjeta.sellos ? "✓" : i + 1}
        </span>
      ))}
    </div>
  );
}

/** Tarjeta completa, para la ficha del cliente. */
export function TarjetaSellosCliente({ tarjeta, children }: { tarjeta: TarjetaSellos; children?: React.ReactNode }) {
  const detalle = tarjeta.premioListo
    ? `Su próxima visita: ${tarjeta.premio.toLowerCase()}. Se usa al cobrar la cita.`
    : `Le ${tarjeta.faltan === 1 ? "falta 1 visita" : `faltan ${tarjeta.faltan} visitas`} para: ${tarjeta.premio.toLowerCase()}.`;
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-linea bg-papel p-4" aria-label="Tarjeta de sellos">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">Tarjeta de sellos</p>
          <p className="text-xs text-tinta-suave">{detalle}</p>
        </div>
        <span className="font-cifra text-2xl tabular-nums">
          {tarjeta.sellos}<span className="text-base text-tinta-tenue">/{tarjeta.meta}</span>
        </span>
      </div>
      <FilaSellos tarjeta={tarjeta} />
      {tarjeta.canjes > 0 && (
        <p className="text-xs text-tinta-tenue">Ya usó {tarjeta.canjes === 1 ? "1 premio" : `${tarjeta.canjes} premios`}.</p>
      )}
      {children}
    </section>
  );
}
