import { Navigate, Outlet, useLocation } from "react-router";
import { useMiBarberia } from "../core/consultas/equipo";
import { useSesion } from "../core/consultas/use-sesion";
import { INICIO_ROL } from "../core/utilidades/inicio-rol";
import { Cargando, ErrorCarga } from "../ui/componentes/Estados";
import { EstructuraPanel, type EnlacePanel } from "./EstructuraPanel";
import { usePerdidaSesion } from "./usar-perdida-sesion";
import { useTemaPanel } from "./usar-tema-panel";

const enlaces: EnlacePanel[] = [
  { a: "/mis-citas", texto: "Mis citas", fin: true, icono: "agenda" },
  { a: "/mis-citas/trabajo", texto: "Mi trabajo", icono: "servicios" },
  { a: "/mis-citas/pagos", texto: "Mis pagos", icono: "caja" },
  { a: "/mis-citas/cuenta", texto: "Mi cuenta", icono: "cuenta" },
];

/** Panel del barbero: sus citas, con el color de la web de su barbería. */
export function MarcoBarbero() {
  const sesion = useSesion();
  const ubicacion = useLocation();
  const barberia = useMiBarberia(sesion.data?.rol === "BARBERO");
  const marca = barberia.data?.barberia;
  usePerdidaSesion();
  useTemaPanel(barberia.data ? { colorPrimario: marca?.colorPrimario ?? null } : null);

  if (sesion.isPending) return <div className="p-6"><Cargando /></div>;
  if (sesion.isError) return <div className="p-6"><ErrorCarga error={sesion.error} alReintentar={() => void sesion.refetch()} /></div>;
  if (!sesion.data) return <Navigate to="/entrar" replace state={{ desde: ubicacion.pathname }} />;
  if (sesion.data.rol !== "BARBERO") return <Navigate to={INICIO_ROL[sesion.data.rol]} replace />;
  if (barberia.isPending) return <div className="p-6"><Cargando /></div>;

  return (
    <EstructuraPanel movil ancho={ubicacion.pathname.replace(/\/$/, "") === "/mis-citas"}
      titulo={sesion.data.nombre} ambito={marca?.nombre ?? "Panel del barbero"} inicio="/mis-citas" enlaces={enlaces}>
      {barberia.error ? <ErrorCarga error={barberia.error} alReintentar={() => void barberia.refetch()} /> : <Outlet />}
    </EstructuraPanel>
  );
}
