import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { Navigate, NavLink, Outlet, useLocation } from "react-router";
import { escucharPerdidaSesion } from "../core/api/cliente";
import { claves } from "../core/consultas/claves";
import { useSesion } from "../core/consultas/use-sesion";
import { avisar } from "../ui/avisos/avisos";
import { Cargando, ErrorCarga } from "../ui/componentes/Estados";

const enlaces = [
  { a: "/mis-citas", texto: "Mis citas", fin: true },
  { a: "/mis-citas/cuenta", texto: "Mi cuenta", fin: false },
];

export function MarcoBarbero() {
  const sesion = useSesion();
  const ubicacion = useLocation();
  const cliente = useQueryClient();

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
  if (sesion.data.rol !== "BARBERO") return <Navigate to="/" replace />;

  return (
    <div className="min-h-dvh">
      <header className="bg-lateral px-4 text-white">
        <div className="mx-auto flex min-h-16 max-w-2xl flex-wrap items-center justify-between gap-x-6 py-2">
          <p className="min-w-0 truncate text-sm font-semibold">{sesion.data.nombre}</p>
          <nav aria-label="Panel del barbero" className="flex gap-1">
            {enlaces.map(({ a, texto, fin }) => (
              <NavLink key={a} to={a} end={fin} className={({ isActive }) =>
                `inline-flex min-h-12 items-center rounded-lg px-3 text-sm font-medium hover:bg-white/10 ${isActive ? "bg-white/10 text-white" : "text-white/75"}`}>
                {texto}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
