import { motion } from "motion/react";
import { useState } from "react";
import { useBarberia } from "../../../core/barberia/contexto-barberia";
import { useMovimientoReducido } from "../../../motion/hooks/use-movimiento-reducido";
import type { PropsIntro } from "../../contrato";
import { Pulso } from "../componentes/Pulso";

/** Fachada del local: al tocar la puerta, la cámara entra con un zoom. */
export function Intro({ alTerminar }: PropsIntro) {
  const barberia = useBarberia();
  const reducido = useMovimientoReducido();
  const [entrando, setEntrando] = useState(false);

  const entrar = () => {
    if (entrando) return;
    setEntrando(true);
    window.setTimeout(alTerminar, reducido ? 0 : 750);
  };

  return (
    <div className="fixed inset-0 z-40 overflow-hidden bg-[#2a1e22]">
      <motion.button
        type="button"
        onClick={entrar}
        aria-label={`Entrar a ${barberia.nombre}`}
        className="absolute inset-0 block w-full cursor-pointer"
        style={{ transformOrigin: "50% 55%" }}
        initial={false}
        animate={entrando ? { scale: 3.6, opacity: 0 } : { scale: 1, opacity: 1 }}
        transition={{ duration: reducido ? 0 : 0.75, ease: [0.6, 0, 0.4, 1] }}
      >
        {barberia.fotoEntradaUrl ? (
          <motion.img
            src={barberia.fotoEntradaUrl}
            alt={`Fachada de ${barberia.nombre}`}
            draggable={false}
            className="absolute inset-0 size-full select-none object-cover"
            animate={reducido ? undefined : { scale: [1, 1.06] }}
            transition={{ duration: 9, repeat: Infinity, repeatType: "reverse", ease: "easeInOut" }}
          />
        ) : (
          <FachadaDibujada nombre={barberia.nombre} />
        )}
        <span className="absolute top-[55%] left-1/2 -translate-x-1/2 -translate-y-1/2">
          <Pulso tamano={44} />
        </span>
      </motion.button>

      <motion.div
        className="pointer-events-none absolute inset-x-0 bottom-[max(1.75rem,env(safe-area-inset-bottom))] flex flex-col items-center gap-2 px-6 text-center"
        animate={{ opacity: entrando ? 0 : 1 }}
      >
        <span className="rounded-full bg-[#2a1e22]/75 px-5 py-3 text-sm font-medium text-white backdrop-blur-sm">Toca la puerta para entrar</span>
        {barberia.direccion && <span className="text-xs text-white/85 [text-shadow:0_1px_6px_rgba(0,0,0,.5)]">{barberia.direccion}</span>}
      </motion.div>
    </div>
  );
}

/** Sin foto de la entrada: una fachada dibujada con el nombre en el letrero. */
function FachadaDibujada({ nombre }: { nombre: string }) {
  return (
    <svg viewBox="0 0 390 844" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full" aria-hidden>
      <defs>
        <linearGradient id="salon-muro" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f6ece6" />
          <stop offset="1" stopColor="#e9d6cf" />
        </linearGradient>
        <radialGradient id="salon-luz" cx=".5" cy=".5" r=".5">
          <stop offset="0" stopColor="#ffe3c2" stopOpacity=".9" />
          <stop offset="1" stopColor="#ffe3c2" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="390" height="844" fill="url(#salon-muro)" />
      <text x="195" y="230" textAnchor="middle" fontFamily="'Cormorant Garamond', Georgia, serif" fontSize="52" fontWeight="600" fill="#a9746a">
        {nombre}
      </text>
      <rect x="40" y="300" width="310" height="430" rx="6" fill="#efe2dc" stroke="#d9c3ca" strokeWidth="6" />
      <ellipse cx="195" cy="500" rx="150" ry="230" fill="url(#salon-luz)" />
      <rect x="120" y="340" width="70" height="390" fill="#fff6ef" opacity=".75" stroke="#d9c3ca" strokeWidth="4" />
      <rect x="200" y="340" width="70" height="390" fill="#fff6ef" opacity=".75" stroke="#d9c3ca" strokeWidth="4" />
      <circle cx="195" cy="300" r="10" fill="#f3d9df" />
      <rect x="0" y="730" width="390" height="114" fill="#ddd2cc" />
    </svg>
  );
}
