import type { ReactNode } from "react";

interface Props {
  titulo?: string;
  descripcion?: ReactNode;
  acciones?: ReactNode;
  children: ReactNode;
  className?: string;
  sinRelleno?: boolean;
}

export function Tarjeta({ titulo, descripcion, acciones, children, className = "", sinRelleno = false }: Props) {
  return (
    <section className={`rounded-xl border border-linea bg-tarjeta ${className}`}>
      {(titulo || acciones) && (
        <header className="flex items-start justify-between gap-4 border-b border-linea px-5 py-4">
          <div>
            {titulo && <h2 className="text-sm font-semibold">{titulo}</h2>}
            {descripcion && <p className="mt-0.5 text-xs text-tinta-tenue">{descripcion}</p>}
          </div>
          {acciones && <div className="flex shrink-0 gap-2">{acciones}</div>}
        </header>
      )}
      <div className={sinRelleno ? "" : "p-5"}>{children}</div>
    </section>
  );
}
