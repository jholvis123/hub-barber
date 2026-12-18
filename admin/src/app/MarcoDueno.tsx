import { useQueryClient } from "@tanstack/react-query";
import { useEffect, type ReactNode } from "react";
import { Navigate, NavLink, Outlet, useLocation } from "react-router";
import { escucharPerdidaSesion } from "../core/api/cliente";
import { useBarberia } from "../core/consultas/barberias";
import { claves } from "../core/consultas/claves";
import { useSesion } from "../core/consultas/use-sesion";
import { avisar } from "../ui/avisos/avisos";
import { Cargando, ErrorCarga } from "../ui/componentes/Estados";

const pestanas: { a: string; texto: string; icono: ReactNode; fin?: boolean }[] = [
  { a: "/mi", texto: "Hoy", fin: true, icono: <path d="M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" /> },
  { a: "/mi/agenda", texto: "Agenda", icono: <path d="M8 3v3m8-3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z" /> },
  { a: "/mi/barberos", texto: "Equipo", icono: <path d="M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1m18 0v-1a4 4 0 0 0-3-3.9M14 4.1a4 4 0 0 1 0 7.8M13.5 7.5a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z" /> },
  { a: "/mi/servicios", texto: "Servicios", icono: <path d="M6 6l12 12M6 18 18 6M8 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm0 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z" /> },
  { a: "/mi/clientes", texto: "Clientes", icono: <path d="M20 20v-1a5 5 0 0 0-5-5H9a5 5 0 0 0-5 5v1M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z" /> },
  { a: "/mi/ajustes", texto: "Ajustes", icono: <path d="M4 6h10m4 0h2M4 12h4m4 0h8M4 18h12m4 0h0M16 4v4M10 10v4M18 16v4" /> },
];

/** Panel del dueño: pensado para el celular, con pestañas abajo. */
export function MarcoDueno() {
  const sesion = useSesion();
  const ubicacion = useLocation();
  const cliente = useQueryClient();
  const barberiaId = sesion.data?.rol === "DUENO" ? sesion.data.barberiaId ?? "" : "";
  const barberia = useBarberia(barberiaId, { enabled: barberiaId !== "" });

  useEffect(() => {
    escucharPerdidaSesion(() => {
      cliente.clear();
      cliente.setQueryData(claves.sesion, null);
      avisar("Tu sesión terminó. Vuelve a entrar.", "info");
    });
  }, [cliente]);

  if (sesion.isPending) return <div className="p-6"><Cargando /></div>;
  if (sesion.isError) return <div className="p-6"><ErrorCarga error={sesion.error} alReintentar={() => void sesion.refetch()} /></div>;
  if (!sesion.data) return <Navigate to="/entrar" replace state={{ desde: ubicacion.pathname }} />;
  if (sesion.data.rol !== "DUENO") return <Navigate to={sesion.data.rol === "BARBERO" ? "/mis-citas" : "/"} replace />;
  if (barberia.isPending) return <div className="p-6"><Cargando /></div>;
  if (barberia.error) return <div className="p-6"><ErrorCarga error={barberia.error} alReintentar={() => void barberia.refetch()} /></div>;

  const b = barberia.data;
  return (
    <div className="min-h-dvh pb-[calc(4.5rem+env(safe-area-inset-bottom))]">
      <header className="sticky top-0 z-10 border-b border-white/10 bg-lateral px-4 pt-[env(safe-area-inset-top)] text-white">
        <div className="mx-auto flex h-14 max-w-2xl items-center gap-3">
          <p className="min-w-0 flex-1 truncate text-base font-semibold">{b.nombre}</p>
          {!b.activa && <span className="rounded-full bg-alerta-suave px-2 py-0.5 text-[11px] font-semibold text-alerta">Sin reservas</span>}
          <a href={b.urlReserva} target="_blank" rel="noreferrer" className="shrink-0 text-xs font-medium text-white/70 hover:text-white">
            Ver web ↗
          </a>
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-4 py-5">
        <Outlet context={b} />
      </main>
      <nav
        aria-label="Secciones"
        className="fixed inset-x-0 bottom-0 z-10 border-t border-linea bg-tarjeta/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
      >
        <ul className="mx-auto grid h-16 max-w-2xl grid-cols-6">
          {pestanas.map((p) => (
            <li key={p.a}>
              <NavLink
                to={p.a}
                end={p.fin}
                className={({ isActive }) =>
                  `flex h-full flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${isActive ? "text-acento" : "text-tinta-tenue hover:text-tinta"}`
                }
              >
                <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  {p.icono}
                </svg>
                {p.texto}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
