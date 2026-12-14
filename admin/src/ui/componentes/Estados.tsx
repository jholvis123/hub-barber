import type { ReactNode } from "react";

export function Cargando({ texto = "Cargando…" }: { texto?: string }) {
  return (
    <div className="flex items-center gap-2 py-10 text-sm text-tinta-tenue" role="status">
      <span className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden />
      {texto}
    </div>
  );
}

export function ErrorCarga({ error, alReintentar }: { error: unknown; alReintentar?: () => void }) {
  return (
    <div className="rounded-xl border border-peligro/30 bg-peligro-suave px-5 py-4 text-sm text-peligro">
      {error instanceof Error ? error.message : "No se pudo cargar."}
      {alReintentar && (
        <button onClick={alReintentar} className="ml-3 font-semibold underline">
          Reintentar
        </button>
      )}
    </div>
  );
}

export function Vacio({ titulo, children, accion }: { titulo: string; children?: ReactNode; accion?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-linea px-6 py-12 text-center">
      <p className="font-semibold">{titulo}</p>
      {children && <p className="max-w-sm text-sm text-tinta-tenue">{children}</p>}
      {accion && <div className="mt-2">{accion}</div>}
    </div>
  );
}
