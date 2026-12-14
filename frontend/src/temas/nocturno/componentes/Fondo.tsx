import { Particulas } from "../../../motion/efectos/Particulas";

/** Degradado del color de marca desde arriba y partículas flotando. */
export function Fondo() {
  return (
    <div className="fixed inset-0 -z-10 bg-fondo" aria-hidden>
      <div
        className="absolute inset-x-0 top-0 h-[55vh] opacity-40"
        style={{ background: "radial-gradient(120% 80% at 50% 0%, var(--t-acento) 0%, transparent 70%)" }}
      />
      <Particulas color="var(--t-acento)" cantidad={45} className="absolute inset-0 size-full" />
    </div>
  );
}
