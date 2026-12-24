import { useId, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";

const caja =
  "w-full rounded-lg border border-linea bg-tarjeta px-3 text-base text-tinta placeholder:text-tinta-tenue focus:border-acento disabled:bg-papel sm:text-sm";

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
      <input id={id} {...resto} aria-invalid={Boolean(error)} className={`min-h-11 ${caja} ${className}`} />
    </Envolver>
  );
}

/** Contraseña con un ojo para verla u ocultarla mientras se escribe. */
export function CampoContrasena({ etiqueta, ayuda, error, className = "", ...resto }: Envoltura & Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  return (
    <Envolver etiqueta={etiqueta} ayuda={ayuda} error={error} id={id}>
      <div className="relative">
        <input id={id} {...resto} type={visible ? "text" : "password"} aria-invalid={Boolean(error)}
          autoCapitalize="none" autoCorrect="off" spellCheck={false} className={`min-h-11 pr-12 ${caja} ${className}`} />
        <button type="button" onClick={() => setVisible(!visible)} aria-controls={id} aria-pressed={visible}
          aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"} title={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
          className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-lg text-tinta-suave hover:text-tinta focus-visible:outline-2 focus-visible:outline-acento">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
            <circle cx="12" cy="12" r="3" />
            {visible && <path d="M3 3l18 18" />}
          </svg>
        </button>
      </div>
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
