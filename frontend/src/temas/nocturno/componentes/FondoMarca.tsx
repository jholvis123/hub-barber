import type { EstiloBarberos } from "@bar/shared";

/** Texto repetido para que la marquesina no tenga huecos. */
function repetir(nombre: string, veces: number) {
  return Array.from({ length: veces }, () => `${nombre} ✦ `).join("");
}

/** Cuántas veces cabe el nombre en el aro (≈23 px por letra a 34 px con espaciado). */
function vecesEnAro(marca: string) {
  return Math.max(1, Math.floor(867 / ((marca.length + 3) * 23)));
}

/** Fila que se desplaza sin fin: el texto va dos veces y se mueve la mitad. */
function Fila({ texto, sentido, className = "" }: { texto: string; sentido: "izq" | "der"; className?: string }) {
  return (
    <div className={`flex w-max whitespace-nowrap ${sentido === "izq" ? "marquesina-izq" : "marquesina-der"} ${className}`}>
      <span>{texto}</span>
      <span>{texto}</span>
    </div>
  );
}

/** Nombre de la barbería en movimiento detrás del barbero. */
export function FondoMarca({ estilo, nombre }: { estilo: Exclude<EstiloBarberos, "clasico">; nombre: string }) {
  const marca = nombre.toUpperCase();

  if (estilo === "marquesina") {
    const texto = repetir(marca, 3);
    return (
      <div aria-hidden="true" className="titulo absolute inset-x-0 top-[13%] flex flex-col gap-1 text-[96px] leading-[0.95]">
        <Fila texto={texto} sentido="izq" className="texto-contorno" />
        <Fila texto={texto} sentido="der" className="text-acento/55" />
        <Fila texto={texto} sentido="izq" className="texto-contorno" />
      </div>
    );
  }

  if (estilo === "cintas") {
    const texto = repetir(marca, 4);
    return (
      <div aria-hidden="true" className="titulo text-[44px] leading-none">
        <div className="absolute -inset-x-10 top-[29%] -rotate-[9deg] overflow-hidden bg-acento py-2 text-sobre-acento shadow-[0_10px_30px_rgba(0,0,0,.4)]">
          <Fila texto={texto} sentido="izq" />
        </div>
        <div className="absolute -inset-x-10 top-[48%] rotate-[7deg] overflow-hidden border-y-[1.5px] border-acento/60 bg-fondo py-2">
          <Fila texto={texto} sentido="der" className="texto-contorno [-webkit-text-stroke-color:var(--t-acento)]" />
        </div>
      </div>
    );
  }

  return (
    <div aria-hidden="true" className="absolute top-[8%] left-1/2 aspect-square w-[88%] max-w-[340px] -translate-x-1/2">
      <div className="absolute inset-0 rounded-full bg-[radial-gradient(closest-side,color-mix(in_srgb,var(--t-acento)_55%,transparent),transparent)]" />
      <svg viewBox="0 0 340 340" className="girar absolute inset-0 size-full">
        <defs>
          <path id="aro-marca" d="M170,170 m-138,0 a138,138 0 1,1 276,0 a138,138 0 1,1 -276,0" />
        </defs>
        <circle cx="170" cy="170" r="160" fill="none" stroke="var(--t-acento)" strokeOpacity="0.3" />
        <text className="titulo" fontSize="34" letterSpacing="8" fill="var(--t-acento)">
          <textPath href="#aro-marca">{repetir(marca, vecesEnAro(marca))}</textPath>
        </text>
      </svg>
      <svg viewBox="0 0 340 340" className="girar-inverso absolute inset-0 size-full">
        <circle cx="170" cy="170" r="104" fill="none" stroke="var(--t-acento)" strokeOpacity="0.4" strokeDasharray="2 8" />
      </svg>
    </div>
  );
}
