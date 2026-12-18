import { useEffect, useId, useRef, type ReactNode } from "react";

interface Props {
  abierto: boolean;
  alCerrar: () => void;
  titulo: string;
  children: ReactNode;
  pie?: ReactNode;
}

/** Ventana modal con <dialog> nativo: foco atrapado y Escape para cerrar sin librerías. */
export function Dialogo({ abierto, alCerrar, titulo, children, pie }: Props) {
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
      className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-xl border border-linea bg-tarjeta p-0 text-tinta shadow-xl backdrop:bg-black/40"
    >
      {abierto && (
        <div onClick={(e) => e.stopPropagation()}>
          <header className="border-b border-linea px-5 py-4">
            <h2 id={tituloId} className="text-base font-semibold">{titulo}</h2>
          </header>
          <div className="px-5 py-4">{children}</div>
          {pie && <footer className="flex justify-end gap-2 border-t border-linea px-5 py-3">{pie}</footer>}
        </div>
      )}
    </dialog>
  );
}
