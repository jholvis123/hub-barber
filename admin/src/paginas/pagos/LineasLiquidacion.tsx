import type { LiquidacionBarbero, MetodoPagoBarbero } from "@bar/shared";

const COLOR: Record<"suma" | "resta" | "nada", string> = { suma: "text-exito", resta: "text-peligro", nada: "text-tinta-tenue" };
export const TEXTO_METODO_PAGO: Record<MetodoPagoBarbero, string> = { efectivo: "en efectivo", transferencia: "por transferencia", qr: "por QR" };

/** "2026-12-31" -> "31/12" */
export const diaCorto = (fecha: string) => `${fecha.slice(8, 10)}/${fecha.slice(5, 7)}`;

/** Instante ISO -> "31/12" en la hora del celular. */
export const diaDeInstante = (iso: string) => new Date(iso).toLocaleDateString("es-BO", { day: "2-digit", month: "2-digit" });

/** El detalle de una liquidación: cada línea con su nota y su monto (lo que suma en verde, lo que resta en rojo). */
export function LineasLiquidacion({ liquidacion: l }: { liquidacion: LiquidacionBarbero }) {
  if (l.lineas.length === 0) return <p className="text-sm text-tinta-tenue">Aún no hay nada en este periodo.</p>;
  return (
    <ul className="flex flex-col">
      {l.lineas.map((linea, i) => {
        const tono = linea.montoCentavos > 0 ? "suma" : linea.montoCentavos < 0 ? "resta" : "nada";
        return (
          <li key={i} className="flex items-start justify-between gap-3 border-b border-linea py-2.5 last:border-0">
            <span className="min-w-0">
              <span className="block text-sm font-semibold">{linea.concepto}</span>
              <span className="block text-xs text-tinta-tenue">{linea.nota}</span>
            </span>
            <span className={`shrink-0 font-cifra text-base tabular-nums ${COLOR[tono]}`}>{linea.montoTexto}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** Estado de una liquidación en pocas palabras. */
export function estadoLiquidacion(l: LiquidacionBarbero): { texto: string; tono: "exito" | "alerta" | "peligro" | "neutro" } {
  if (l.debe) return { texto: "Queda debiendo", tono: "peligro" };
  if (l.pagadaEn) return { texto: "Pagado", tono: "exito" };
  if (l.id) return { texto: "Por pagar", tono: "alerta" };
  return { texto: "Va sumando", tono: "neutro" };
}
