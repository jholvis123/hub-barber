/** Foto del barbero o sus iniciales si no tiene. */
export function Foto({ url, nombre, tamano = 40, diferida = false }: { url: string | null; nombre: string; tamano?: number; diferida?: boolean }) {
  const iniciales = nombre
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
  return url ? (
    <img src={url} alt="" width={tamano} height={tamano} loading={diferida ? "lazy" : undefined} decoding="async"
      className="shrink-0 rounded-full object-cover object-top" style={{ width: tamano, height: tamano }} />
  ) : (
    <span
      aria-hidden
      className="flex shrink-0 items-center justify-center rounded-full bg-acento-suave font-semibold text-acento-oscuro"
      style={{ width: tamano, height: tamano, fontSize: tamano / 2.8 }}
    >
      {iniciales}
    </span>
  );
}
