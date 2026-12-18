import { useEffect, useId, useRef, type ReactNode } from "react";

interface Props {
  abierto: boolean;
  alCerrar: () => void;
  titulo: string;
  children: ReactNode;
  pie?: ReactNode;
  /** En el celular sale desde abajo, como una hoja (paneles móviles). */
  hoja?: boolean;
}

/** Ventana modal con <dialog> nativo: foco atrapado y Escape para cerrar sin librerías. */
export function Dialogo({ abierto, alCerrar, titulo, children, pie, hoja = false }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const tituloId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (abierto && !d.open) d.showModal();
    if (!abierto && d.open) d.close();
  }, [abierto]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={tituloId}
      onClose={alCerrar}
      onClick={(e) => e.target === ref.current && alCerrar()}
      className={
        hoja
          ? "dialogo-hoja mx-auto mt-auto mb-0 max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-b-0 border-linea bg-tarjeta p-0 text-tinta shadow-xl backdrop:bg-black/60 sm:m-auto sm:w-[min(32rem,calc(100vw-2rem))] sm:rounded-xl sm:border-b"
          : "m-auto w-[min(32rem,calc(100vw-2rem))] rounded-xl border border-linea bg-tarjeta p-0 text-tinta shadow-xl backdrop:bg-black/40"
      }
    >
      {abierto && (
        <div onClick={(e) => e.stopPropagation()}>
          {hoja && <span aria-hidden="true" className="mx-auto mt-2.5 block h-1.5 w-11 rounded-full bg-tinta/25 sm:hidden" />}
          <header className="border-b border-linea px-5 py-4">
            <h2 id={tituloId} className="text-base font-semibold">{titulo}</h2>
          </header>
          <div className="px-5 py-4">{children}</div>
          {pie && <footer className={`flex justify-end gap-2 border-t border-linea px-5 py-3 ${hoja ? "sticky bottom-0 bg-tarjeta pb-[calc(0.75rem+env(safe-area-inset-bottom))]" : ""}`}>{pie}</footer>}
        </div>
      )}
    </dialog>
  );
}
