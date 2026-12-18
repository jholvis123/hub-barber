import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { Navigate, Outlet, useLocation } from "react-router";
import { escucharPerdidaSesion } from "../core/api/cliente";
import { claves } from "../core/consultas/claves";
import { useSesion } from "../core/consultas/use-sesion";
import { avisar } from "../ui/avisos/avisos";
import { Cargando, ErrorCarga } from "../ui/componentes/Estados";
import { EstructuraPanel, type EnlacePanel } from "./EstructuraPanel";

const enlaces: EnlacePanel[] = [
  { a: "/mis-citas", texto: "Mis citas", fin: true, icono: "agenda" },
  { a: "/mis-citas/cuenta", texto: "Mi cuenta", icono: "cuenta" },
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
    <EstructuraPanel titulo={sesion.data.nombre} ambito="Panel del barbero" inicio="/mis-citas" enlaces={enlaces}>
      <Outlet />
    </EstructuraPanel>
  );
}
