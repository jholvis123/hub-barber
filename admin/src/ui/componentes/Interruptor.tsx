interface Props {
  activo: boolean;
  alCambiar: (valor: boolean) => void;
  etiqueta: string;
  descripcion?: string;
  deshabilitado?: boolean;
  /** La etiqueta solo la leen los lectores de pantalla (para tablas). */
  ocultarEtiqueta?: boolean;
}

/** Interruptor sí/no con texto. */
export function Interruptor({ activo, alCambiar, etiqueta, descripcion, deshabilitado, ocultarEtiqueta = false }: Props) {
  return (
    <label className={`flex items-start gap-3 ${deshabilitado ? "opacity-50" : "cursor-pointer"}`}>
      <button
        type="button"
        role="switch"
        aria-checked={activo}
        disabled={deshabilitado}
        onClick={() => alCambiar(!activo)}
        className={`relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition-colors ${activo ? "bg-acento" : "bg-tinta/25"}`}
      >
        <span className={`absolute top-0.5 left-0.5 size-4 rounded-full bg-white shadow ring-1 ring-black/10 transition-transform ${activo ? "translate-x-4" : ""}`} />
      </button>
      <span className={ocultarEtiqueta ? "sr-only" : "flex flex-col"}>
        <span className="text-sm font-medium">{etiqueta}</span>
        {descripcion && <span className="text-xs text-tinta-tenue">{descripcion}</span>}
      </span>
    </label>
  );
}
