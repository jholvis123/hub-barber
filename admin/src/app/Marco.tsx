import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { Navigate, Outlet, useLocation, useNavigate } from "react-router";
import { escucharPerdidaSesion } from "../core/api/cliente";
import { claves } from "../core/consultas/claves";
import { useSalir, useSesion } from "../core/consultas/use-sesion";
import { Cargando, ErrorCarga } from "../ui/componentes/Estados";
import { avisar } from "../ui/avisos/avisos";
import { EstructuraPanel, IconoPanel, type EnlacePanel } from "./EstructuraPanel";

const enlaces: EnlacePanel[] = [
  { a: "/", texto: "Barberías", icono: "locales", fin: true },
  { a: "/actividad", texto: "Actividad", icono: "actividad" },
  { a: "/cuenta", texto: "Mi cuenta", icono: "cuenta" },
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
    <EstructuraPanel titulo="Barberías" ambito="Administración" inicio="/" enlaces={enlaces}
      pie={<><p className="truncate text-sm font-semibold text-white">{admin.nombre}</p><p className="truncate text-xs text-white/75">{admin.correo}</p></>}
      acciones={
          <button
            type="button"
            disabled={salir.isPending}
            onClick={() => salir.mutate(false, { onSettled: () => navegar("/entrar", { replace: true }) })}
            className="panel-accion"
          >
            <IconoPanel nombre="salir" className="size-4" />
            Cerrar sesión
          </button>
      }>
      <Outlet />
    </EstructuraPanel>
  );
}
