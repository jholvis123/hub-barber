import type { ButtonHTMLAttributes } from "react";

/** Botón de papelera para las filas de una lista. La etiqueta dice qué se elimina (lectores de pantalla y tooltip). */
export function BotonEliminar({ etiqueta, className = "", ...resto }: { etiqueta: string } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" aria-label={etiqueta} title={etiqueta} {...resto}
      className={`grid size-11 shrink-0 place-items-center rounded-lg text-tinta-suave hover:bg-peligro/10 hover:text-peligro focus-visible:outline-2 focus-visible:outline-acento disabled:opacity-40 ${className}`}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 6h18" />
        <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
        <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
        <path d="M10 11v6M14 11v6" />
      </svg>
    </button>
  );
}

/** Mensaje tras eliminar: dice si se borró o si se guardó su historial. */
export function avisoEliminacion(nombre: string, resultado: "eliminado" | "archivado"): string {
  return resultado === "eliminado" ? `${nombre}: eliminado.` : `${nombre}: eliminado. Su historial de citas y cobros se conserva.`;
}
