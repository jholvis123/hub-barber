import type { ReactNode } from "react";
import { textoDistancia } from "./geo";
import type { ModoViaje } from "./rutas";

const trazo = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

export function IconoModo({ modo }: { modo: ModoViaje }) {
  const d = {
    WALK: "M12 5.5a1.6 1.6 0 100-3.2 1.6 1.6 0 000 3.2zM9 21l2.5-7 2.5 3v4M7 12l3-4h3l2 4",
    DRIVE: "M4 16v-4l2-5h12l2 5v4zM4 16v2M20 16v2M7.5 13h.01M16.5 13h.01",
    TWO_WHEELER: "M5 19a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM19 19a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM5 16.5L9 11h5l5 5.5M12 11l2-4h3",
  }[modo];
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" {...trazo}>
      <path d={d} />
    </svg>
  );
}

/** Flecha según la maniobra que devuelve la Routes API. */
function IconoManiobra({ maniobra }: { maniobra: string }) {
  const derecha = maniobra.includes("RIGHT");
  const izquierda = maniobra.includes("LEFT");
  let d = "M12 20V5M6 11l6-6 6 6";
  if (maniobra.startsWith("UTURN")) d = izquierda ? "M16 20V9a4 4 0 00-8 0v4M4 9l4 4 4-4" : "M8 20V9a4 4 0 018 0v4M12 9l4 4 4-4";
  else if (maniobra.startsWith("ROUNDABOUT")) d = "M12 20v-5M12 15a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM15 9l3-4M18 9V5h-4";
  else if (maniobra === "DESTINATION") d = "M12 22s7-6.2 7-12a7 7 0 10-14 0c0 5.8 7 12 7 12zM12 12.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z";
  else if (derecha) d = "M7 20V11a3 3 0 013-3h9M15 4l4 4-4 4";
  else if (izquierda) d = "M17 20V11a3 3 0 00-3-3H5M9 4L5 8l4 4";
  return (
    <svg width="30" height="30" viewBox="0 0 24 24" aria-hidden="true" {...trazo} stroke="#fff" strokeWidth={2.6}>
      <path d={d} />
    </svg>
  );
}

interface PropsIndicacion {
  maniobra: string;
  instruccion: string;
  detalle: string | null;
  metros: number | null;
  marca: string;
}

export function BandaIndicacion({ maniobra, instruccion, detalle, metros, marca }: PropsIndicacion) {
  return (
    <div
      className="llegar-bajar absolute inset-x-3 top-3 flex items-center gap-3.5 rounded-[22px] px-[18px] py-4 shadow-[0_16px_40px_rgba(0,0,0,0.45)]"
      style={{ background: marca }}
      role="status"
      aria-live="polite"
    >
      <div className="grid size-[52px] shrink-0 place-items-center rounded-2xl bg-white/15">
        <IconoManiobra maniobra={maniobra} />
      </div>
      <div className="min-w-0 flex-1">
        {metros !== null && <p className="text-[13px] font-semibold text-white/80">En {textoDistancia(metros)}</p>}
        <p className="text-[19px] leading-tight font-extrabold">{instruccion}</p>
        {detalle && <p className="mt-0.5 text-[13px] text-white/80">{detalle}</p>}
      </div>
    </div>
  );
}

export function BandaCerca({ nombre, metros, fotoEntradaUrl }: { nombre: string; metros: number; fotoEntradaUrl: string | null }) {
  return (
    <div className="llegar-bajar absolute inset-x-3 top-3 flex items-center gap-3.5 rounded-[22px] bg-[#1F7A4D] px-[18px] py-4 shadow-[0_16px_40px_rgba(31,122,77,0.45)]" role="status" aria-live="polite">
      {fotoEntradaUrl ? (
        <img src={fotoEntradaUrl} alt="Entrada de la barbería" className="h-[60px] w-[72px] shrink-0 rounded-xl object-cover ring-2 ring-white/40" />
      ) : (
        <div className="llegar-brillo grid size-[52px] shrink-0 place-items-center rounded-2xl bg-white/15">
          <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true" {...trazo} stroke="#fff" strokeWidth={2.4}>
            <path d="M12 22s7-6.2 7-12a7 7 0 10-14 0c0 5.8 7 12 7 12z" />
            <circle cx="12" cy="10" r="2.6" />
          </svg>
        </div>
      )}
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-semibold text-[#D4F5E2]">Ya casi llegas · {textoDistancia(metros)}</p>
        <p className="text-[20px] leading-tight font-extrabold">{nombre} está aquí cerca</p>
        {fotoEntradaUrl && <p className="mt-0.5 text-[13px] text-[#D4F5E2]">Busca la entrada de la foto</p>}
      </div>
    </div>
  );
}

interface PropsLlegada {
  nombre: string;
  marca: string;
  fotoEntradaUrl: string | null;
  cita: string | null;
  aviso: ReactNode;
  listo(): void;
}

export function PantallaLlegada({ nombre, marca, fotoEntradaUrl, cita, aviso, listo }: PropsLlegada) {
  return (
    <div className="llegar-subir absolute inset-0 flex flex-col items-center justify-center gap-4 overflow-y-auto bg-[#0E0101]/95 px-8 py-10 text-center" role="dialog" aria-label="Llegaste">
      <div className="relative grid size-[140px] shrink-0 place-items-center">
        <span className="llegar-estallido absolute inset-0 rounded-full border-2 opacity-30" style={{ borderColor: marca }} />
        <span className="llegar-estallido absolute inset-0 rounded-full border-2 border-[#7DE2A6] opacity-30 [animation-delay:0.7s]" />
        <div className="llegar-sello grid size-[104px] place-items-center rounded-full" style={{ background: marca, boxShadow: `0 0 60px color-mix(in srgb, ${marca} 55%, transparent)` }}>
          <svg width="50" height="50" viewBox="0 0 24 24" aria-hidden="true" {...trazo} stroke="#fff" strokeWidth={2.6}>
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        </div>
      </div>
      <h1 className="font-[Anton,Impact,sans-serif] text-[58px] leading-none">¡LLEGASTE!</h1>
      <p className="text-base leading-relaxed text-[#D6D0CA]">
        Bienvenido a {nombre}.{cita ? ` ${cita}` : ""}
      </p>
      {fotoEntradaUrl && <img src={fotoEntradaUrl} alt={`Entrada de ${nombre}`} className="aspect-[4/3] w-full max-w-[300px] rounded-2xl object-cover" />}
      <div className="mt-2 flex w-full max-w-[360px] flex-col gap-2.5">
        {aviso}
        <button type="button" onClick={listo} className="h-[52px] w-full rounded-2xl border border-[#3A3A42] text-base font-bold">
          Listo
        </button>
      </div>
    </div>
  );
}

/** Botón GPS: muestra o centra la ubicación del cliente. */
export function BotonGps({ onClick, activo, buscando, etiqueta }: { onClick: () => void; activo: boolean; buscando: boolean; etiqueta: string }) {
  const color = activo ? "#7DE2A6" : "#F4F1EE";
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={etiqueta}
      className={`grid size-12 place-items-center rounded-full border bg-[#0B0C10]/85 backdrop-blur-md ${activo ? "border-[#7DE2A6]" : "border-[#2B2D36]"}`}
    >
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" className={buscando ? "animate-pulse" : ""}>
        <circle cx="12" cy="12" r="7" />
        <circle cx="12" cy="12" r="2.6" fill={color} stroke="none" />
        <path d="M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3" />
      </svg>
    </button>
  );
}
