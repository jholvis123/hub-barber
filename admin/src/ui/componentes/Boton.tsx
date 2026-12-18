import type { ButtonHTMLAttributes } from "react";

type Variante = "primario" | "secundario" | "fantasma" | "peligro";

const variantes: Record<Variante, string> = {
  primario: "bg-acento text-sobre-acento hover:opacity-90",
  secundario: "border border-linea bg-tarjeta text-tinta hover:bg-papel",
  fantasma: "text-tinta-suave hover:bg-tinta/10 hover:text-tinta",
  peligro: "border border-peligro/30 bg-tarjeta text-peligro hover:bg-peligro-suave",
};

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: Variante;
  cargando?: boolean;
  pequeno?: boolean;
}

export function Boton({ variante = "primario", cargando = false, pequeno = false, className = "", disabled, children, ...resto }: Props) {
  return (
    <button
      type="button"
      {...resto}
      disabled={disabled || cargando}
      className={`inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors disabled:opacity-50 ${
        pequeno ? "h-8 px-3 text-xs" : "h-10 px-4 text-sm"
      } ${variantes[variante]} ${className}`}
    >
      {cargando && <span className="size-3.5 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden />}
      {children}
    </button>
  );
}
