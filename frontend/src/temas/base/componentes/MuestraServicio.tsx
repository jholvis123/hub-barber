import type { MediaServicio } from "@bar/shared";
import { useMovimientoReducido } from "../../../motion/hooks/use-movimiento-reducido";

/** Foto o video (5 s, en bucle, sin sonido) de un servicio. */
export function MuestraServicio({ media, nombre, className = "" }: { media: MediaServicio; nombre: string; className?: string }) {
  const reducido = useMovimientoReducido();
  if (media.tipo === "foto") {
    return <img src={media.url} alt={nombre} loading="lazy" className={`object-cover ${className}`} />;
  }
  return (
    <video
      src={media.url}
      poster={media.portadaUrl ?? undefined}
      aria-label={`Video de ${nombre}`}
      muted
      loop
      playsInline
      autoPlay={!reducido}
      controls={reducido}
      preload="metadata"
      className={`object-cover ${className}`}
    />
  );
}

/** Miniatura cuadrada; los videos muestran su portada con un botón de play. */
export function MiniaturaServicio({ media }: { media: MediaServicio }) {
  const imagen = media.tipo === "foto" ? media.url : media.portadaUrl;
  return (
    <span className="relative block size-16 shrink-0 overflow-hidden rounded-[calc(var(--t-radio)*0.7)] bg-borde">
      {imagen && <img src={imagen} alt="" loading="lazy" className="size-full object-cover" />}
      {media.tipo === "video" && (
        <span className="absolute inset-0 grid place-items-center">
          <span className="grid size-6 place-items-center rounded-full bg-black/55 text-white">
            <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M2.5 1l6.5 4-6.5 4z" fill="currentColor" /></svg>
          </span>
        </span>
      )}
    </span>
  );
}
