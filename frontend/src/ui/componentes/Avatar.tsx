import { iniciales } from "../../core/utilidades/texto";

interface Props {
  nombre: string;
  fotoUrl: string | null;
  className?: string;
  /** "cubrir": llena el marco y recorta, con la cabeza arriba (retratos). */
  encuadre?: "cubrir" | "completo";
}

/** Foto del barbero o, si no tiene, sus iniciales. */
export function Avatar({ nombre, fotoUrl, className = "size-12", encuadre = "cubrir" }: Props) {
  if (fotoUrl) {
    return (
      <div className={`relative overflow-hidden bg-gradient-to-b from-superficie-alt to-acento/35 ${className}`}>
        <img
          src={fotoUrl}
          alt={nombre}
          loading="lazy"
          decoding="async"
          draggable={false}
          className={`absolute inset-0 size-full select-none ${encuadre === "completo" ? "object-contain object-bottom" : "object-cover object-top"}`}
        />
      </div>
    );
  }
  return (
    <div
      className={`grid place-items-center bg-gradient-to-br from-acento/80 to-superficie-alt font-titulo text-sobre-acento ${className}`}
      style={{ containerType: "size" }}
      role="img"
      aria-label={nombre}
    >
      <span className="text-[38cqmin] leading-none">{iniciales(nombre)}</span>
    </div>
  );
}
