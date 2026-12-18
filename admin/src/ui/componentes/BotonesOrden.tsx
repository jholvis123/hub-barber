interface Props {
  indice: number;
  total: number;
  alMover: (paso: -1 | 1) => void;
  deshabilitado?: boolean;
}

/** Flechas para subir o bajar un elemento en una lista ordenada. */
export function BotonesOrden({ indice, total, alMover, deshabilitado }: Props) {
  const clase = "flex h-4 w-6 items-center justify-center rounded text-[10px] text-tinta-tenue hover:bg-tinta/10 hover:text-tinta disabled:opacity-25";
  return (
    <div className="flex flex-col">
      <button type="button" aria-label="Subir" className={clase} disabled={deshabilitado || indice === 0} onClick={() => alMover(-1)}>
        ▲
      </button>
      <button type="button" aria-label="Bajar" className={clase} disabled={deshabilitado || indice === total - 1} onClick={() => alMover(1)}>
        ▼
      </button>
    </div>
  );
}
