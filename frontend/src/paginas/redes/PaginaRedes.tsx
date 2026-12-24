import type { RedPublica } from "@bar/shared";
import { Link, useParams } from "react-router";
import { useBarberiaRemota } from "../../core/barberia/use-barberia-remota";
import { Cargando } from "../../ui/componentes/Cargando";
import { PaginaNoEncontrado } from "../no-encontrado/PaginaNoEncontrado";

const ACENTO = "#ff6a13";
const HEX = /^#[0-9a-f]{6}$/i;

/** Texto negro o blanco, el que más contraste tenga con el color de marca (cruce WCAG en luminancia ≈ 0,179). */
function textoSobre(hex: string): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? "#111" : "#fff";
}

/** Mismo diseño que la imagen que manda el bot (backend/src/infrastructure/tarjetas/tarjeta-redes.ts). */
const ICONOS: Record<RedPublica["red"], { fondo: string; borde?: string; icono: React.ReactNode }> = {
  instagram: {
    fondo: "#d62976",
    icono: (
      <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.3" cy="6.7" r="1" fill="#fff" stroke="none" />
      </svg>
    ),
  },
  tiktok: {
    fondo: "#000",
    borde: "#3b4a54",
    icono: (
      <svg viewBox="0 0 24 24" fill="#fff" aria-hidden="true">
        <path d="M15.5 3c.4 2.7 2 4.3 4.6 4.6v3.3c-1.7 0-3.3-.5-4.6-1.4V15.4a6.1 6.1 0 1 1-6.1-6.1v3.4a2.7 2.7 0 1 0 2.7 2.7V3z" />
      </svg>
    ),
  },
  facebook: {
    fondo: "#1877f2",
    icono: (
      <svg viewBox="0 0 24 24" fill="#fff" aria-hidden="true">
        <path d="M13.6 21v-7.4h2.6l.4-3.1h-3V8.6c0-.9.3-1.5 1.5-1.5h1.6V4.3c-.3 0-1.2-.1-2.3-.1-2.3 0-3.9 1.4-3.9 4v2.3H7.9v3.1h2.6V21z" />
      </svg>
    ),
  },
};

/** /:slug/redes: la tarjeta «Síguenos en redes» de la barbería, con cada ícono abriendo su red. */
export function PaginaRedes() {
  const { slug = "" } = useParams();
  const { data: barberia, isLoading, error } = useBarberiaRemota(slug);

  if (isLoading) return <Cargando />;
  if (error && "estado" in error && error.estado === 404) return <PaginaNoEncontrado mensaje="No encontramos esta barbería." />;
  if (!barberia) return <PaginaNoEncontrado mensaje={error?.message ?? "No pudimos cargar la barbería."} />;

  const color = barberia.tema.marca.colorPrimario;
  const acento = color && HEX.test(color) ? color : ACENTO;
  const redes = (barberia.redes ?? []).slice(0, 3);

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#0b141a] px-4 py-10 text-[#e9edef]" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
      <div className="w-full max-w-[400px] overflow-hidden rounded-2xl bg-[#202c33] shadow-2xl">
        <section className="relative m-1.5 flex min-h-[210px] flex-col overflow-hidden rounded-xl bg-[#111] px-6 pb-6 pt-6">
          <span aria-hidden="true" className="absolute -right-12 -top-12 size-28 rounded-full" style={{ border: `13px solid ${acento}` }} />
          <p className="text-[13px] font-bold tracking-[0.18em]" style={{ color: acento }}>SÍGUENOS EN REDES</p>
          <h1 className="mt-3 max-w-[78%] break-words text-[38px] uppercase leading-[1.1] tracking-wide text-white" style={{ fontFamily: "Anton, Impact, sans-serif" }}>
            {barberia.nombre}
          </h1>
          <p className="mt-auto pt-6 text-[15px] leading-snug text-[#b9c1c6]">Cortes nuevos, promociones y el día a día de la barbería.</p>
        </section>

        {redes.length ? (
          <nav aria-label="Redes sociales" className="flex border-t border-[#2f3b43]">
            {redes.map((r, i) => {
              const icono = ICONOS[r.red];
              return (
                <a
                  key={r.red}
                  href={r.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Abrir ${r.nombre}`}
                  className={`flex flex-1 flex-col items-center gap-2 py-5 transition active:bg-white/5 hover:bg-white/5 ${i ? "border-l border-[#2f3b43]" : ""}`}
                >
                  <span
                    className="grid size-14 place-items-center rounded-full [&>svg]:size-7"
                    style={{ backgroundColor: icono.fondo, border: icono.borde ? `1px solid ${icono.borde}` : undefined }}
                  >
                    {icono.icono}
                  </span>
                  <span className="text-sm">{r.nombre}</span>
                </a>
              );
            })}
          </nav>
        ) : (
          <p className="border-t border-[#2f3b43] px-6 py-6 text-center text-sm text-[#8696a0]">{barberia.nombre} todavía no cargó sus redes.</p>
        )}
      </div>
      <Link to={`/${barberia.slug}`} className="fixed bottom-6 left-1/2 -translate-x-1/2 rounded-full px-6 py-3 text-sm font-semibold" style={{ backgroundColor: acento, color: textoSobre(acento) }}>
        Reservar una cita
      </Link>
    </main>
  );
}
