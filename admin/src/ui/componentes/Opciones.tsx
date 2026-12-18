import type { ReactNode } from "react";

export interface Opcion<T extends string | number> {
  valor: T;
  texto: ReactNode;
}

interface Props<T extends string | number> {
  etiqueta: string;
  opciones: Opcion<T>[];
  valor: T | null;
  alCambiar: (valor: T) => void;
  /** Columnas fijas (si no, se acomodan en fila). */
  columnas?: 2 | 3 | 4;
  deshabilitado?: boolean;
}

const COLUMNAS = { 2: "grid grid-cols-2", 3: "grid grid-cols-3", 4: "grid grid-cols-4" };

/** Elegir una opción con botones grandes (radio accesible), pensado para el pulgar. */
export function Opciones<T extends string | number>({ etiqueta, opciones, valor, alCambiar, columnas, deshabilitado }: Props<T>) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-xs font-semibold text-tinta-suave">{etiqueta}</span>
      <div role="radiogroup" aria-label={etiqueta} className={`${columnas ? COLUMNAS[columnas] : "flex flex-wrap"} gap-2`}>
        {opciones.map((o) => {
          const activa = o.valor === valor;
          return (
            <button
              key={String(o.valor)}
              type="button"
              role="radio"
              aria-checked={activa}
              disabled={deshabilitado}
              onClick={() => alCambiar(o.valor)}
              className={`min-h-11 rounded-xl border px-3.5 text-sm font-semibold transition-colors disabled:opacity-50 ${
                activa ? "border-acento bg-acento-suave text-acento-oscuro" : "border-linea bg-papel text-tinta-suave hover:text-tinta"
              }`}
            >
              {o.texto}
            </button>
          );
        })}
      </div>
    </div>
  );
}
