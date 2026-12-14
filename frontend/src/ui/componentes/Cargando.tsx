/** Indicador de carga neutro. */
export function Cargando({ texto = "Cargando…" }: { texto?: string }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-[#0e0f13] text-white/70" role="status">
      <div className="flex flex-col items-center gap-4">
        <span className="size-8 animate-spin rounded-full border-2 border-white/20 border-t-white/80" />
        <p className="text-sm">{texto}</p>
      </div>
    </div>
  );
}
