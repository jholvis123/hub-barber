import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from "react-router";
import { escucharPerdidaSesion } from "../core/api/cliente";
import { claves } from "../core/consultas/claves";
import { useSalir, useSesion } from "../core/consultas/use-sesion";
import { Cargando, ErrorCarga } from "../ui/componentes/Estados";
import { avisar } from "../ui/avisos/avisos";

const enlaces = [
  { a: "/", texto: "Barberías", fin: true },
  { a: "/actividad", texto: "Actividad" },
  { a: "/cuenta", texto: "Mi cuenta" },
];

/** Estructura de todas las pantallas con sesión: barra lateral + contenido. */
export function Marco() {
  const sesion = useSesion();
  const salir = useSalir();
  const navegar = useNavigate();
  const ubicacion = useLocation();
  const cliente = useQueryClient();

  // Si la sesión vence mientras se usa el panel, se vuelve a la entrada conservando a dónde iba.
  useEffect(() => {
    escucharPerdidaSesion(() => {
      cliente.clear();
      cliente.setQueryData(claves.sesion, null);
      avisar("Tu sesión terminó. Vuelve a entrar.", "info");
    });
  }, [cliente]);

  if (sesion.isPending) return <div className="p-10"><Cargando /></div>;
  if (sesion.isError) return <div className="p-10"><ErrorCarga error={sesion.error} alReintentar={() => void sesion.refetch()} /></div>;
  if (!sesion.data) return <Navigate to="/entrar" replace state={{ desde: ubicacion.pathname }} />;
  if (sesion.data.rol === "DUENO") return <Navigate to="/mi" replace />;
  if (sesion.data.rol === "BARBERO") return <Navigate to="/mis-citas" replace />;

  const admin = sesion.data;
  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 flex h-screen w-56 shrink-0 flex-col bg-lateral px-3 py-5 text-white/80">
        <Link to="/" className="mb-8 px-3">
          <span className="block text-[11px] font-semibold tracking-[0.2em] text-white/40 uppercase">Panel</span>
          <span className="text-lg font-semibold text-white">Barberías</span>
        </Link>
        <nav className="flex flex-col gap-0.5">
          {enlaces.map((e) => (
            <NavLink
              key={e.a}
              to={e.a}
              end={e.fin}
              className={({ isActive }) =>
                `rounded-lg px-3 py-2 text-sm font-medium transition-colors ${isActive ? "bg-white/10 text-white" : "hover:bg-white/5 hover:text-white"}`
              }
            >
              {e.texto}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto border-t border-white/10 px-3 pt-4">
          <p className="truncate text-sm font-medium text-white">{admin.nombre}</p>
          <p className="truncate text-xs text-white/50">{admin.correo}</p>
          <button
            onClick={() => salir.mutate(false, { onSettled: () => navegar("/entrar", { replace: true }) })}
            className="mt-3 text-xs font-medium text-white/60 hover:text-white"
          >
            Cerrar sesión
          </button>
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-8 py-8">
        <div className="mx-auto max-w-5xl">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
