import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";

const caja =
  "w-full rounded-lg border border-linea bg-tarjeta px-3 text-sm text-tinta placeholder:text-tinta-tenue focus:border-acento focus:outline-none disabled:bg-papel";

interface Envoltura {
  etiqueta: string;
  ayuda?: ReactNode;
  error?: string | null;
}

function Envolver({ etiqueta, ayuda, error, id, children }: Envoltura & { id: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-xs font-semibold text-tinta-suave">
        {etiqueta}
      </label>
      {children}
      {error ? <p className="text-xs text-peligro">{error}</p> : ayuda ? <p className="text-xs text-tinta-tenue">{ayuda}</p> : null}
    </div>
  );
}

export function Campo({ etiqueta, ayuda, error, className = "", ...resto }: Envoltura & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <Envolver etiqueta={etiqueta} ayuda={ayuda} error={error} id={id}>
      <input id={id} {...resto} aria-invalid={Boolean(error)} className={`h-10 ${caja} ${className}`} />
    </Envolver>
  );
}

export function AreaTexto({ etiqueta, ayuda, error, ...resto }: Envoltura & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  return (
    <Envolver etiqueta={etiqueta} ayuda={ayuda} error={error} id={id}>
      <textarea id={id} rows={3} {...resto} className={`py-2 ${caja}`} />
    </Envolver>
  );
}

export function Selector({ etiqueta, ayuda, error, children, ...resto }: Envoltura & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  return (
    <Envolver etiqueta={etiqueta} ayuda={ayuda} error={error} id={id}>
      <select id={id} {...resto} className={`h-10 ${caja}`}>
        {children}
      </select>
    </Envolver>
  );
}
