import type { TarjetaSellos as Tarjeta } from "@bar/shared";

/** Sellos de la tarjeta: los que ya tiene, el que suma esta cita y los que faltan. */
function Sellos({ tarjeta }: { tarjeta: Tarjeta }) {
  return (
    <div className="mt-3 flex flex-wrap gap-1.5" aria-hidden>
      {Array.from({ length: tarjeta.meta }, (_, i) => {
        const lleno = i < tarjeta.sellos;
        const esta = !tarjeta.premioListo && i === tarjeta.sellos;
        return (
          <span
            key={i}
            className={`grid size-7 place-items-center rounded-full border text-xs font-bold ${
              lleno
                ? "border-acento bg-acento text-sobre-acento"
                : esta
                  ? "border-dashed border-acento text-acento"
                  : "border-borde text-suave"
            }`}
          >
            {lleno ? "✓" : esta ? "+1" : ""}
          </span>
        );
      })}
    </div>
  );
}

function texto(t: Tarjeta): { titulo: string; detalle: string } {
  if (t.premioListo) {
    return { titulo: `¡${t.premio} en esta visita!`, detalle: "Completaste tu tarjeta. Pídelo a tu barbero al pagar." };
  }
  if (t.nueva) {
    return {
      titulo: "Tu tarjeta de sellos",
      detalle: `Cada visita suma un sello. Con ${t.meta} te llevas: ${t.premio.toLowerCase()}. Esta cita es tu primer sello.`,
    };
  }
  const despues = t.sellos + 1;
  const faltan = t.meta - despues;
  return {
    titulo: `Tu tarjeta · ${t.sellos}/${t.meta}`,
    detalle:
      faltan <= 0
        ? `Con esta cita completas tu tarjeta: la próxima es ${t.premio.toLowerCase()}.`
        : `Con esta cita llegas a ${despues}. Te ${faltan === 1 ? "falta 1 visita" : `faltan ${faltan} visitas`} para tu premio: ${t.premio.toLowerCase()}.`,
  };
}

export function TarjetaSellos({ tarjeta }: { tarjeta: Tarjeta }) {
  const { titulo, detalle } = texto(tarjeta);
  return (
    <section className="rounded-tema border border-borde bg-superficie p-4" aria-label="Tarjeta de sellos">
      <p className="text-sm font-semibold text-texto">{titulo}</p>
      <p className="mt-1 text-sm text-suave">{detalle}</p>
      <Sellos tarjeta={tarjeta} />
      {tarjeta.vencen && !tarjeta.premioListo && <p className="mt-2 text-xs text-suave">Los sellos vencen si pasan 6 meses sin volver.</p>}
    </section>
  );
}
