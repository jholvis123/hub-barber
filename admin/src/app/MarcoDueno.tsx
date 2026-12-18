import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { Navigate, Outlet, useLocation } from "react-router";
import { escucharPerdidaSesion } from "../core/api/cliente";
import { useBarberia } from "../core/consultas/barberias";
import { claves } from "../core/consultas/claves";
import { useSesion } from "../core/consultas/use-sesion";
import { avisar } from "../ui/avisos/avisos";
import { Cargando, ErrorCarga } from "../ui/componentes/Estados";
import { EstructuraPanel, IconoPanel, type EnlacePanel } from "./EstructuraPanel";

const pestanas: EnlacePanel[] = [
  { a: "/mi", texto: "Hoy", fin: true, icono: "hoy" },
  { a: "/mi/agenda", texto: "Agenda", icono: "agenda" },
  { a: "/mi/barberos", texto: "Equipo", icono: "equipo" },
  { a: "/mi/servicios", texto: "Servicios", icono: "servicios" },
  { a: "/mi/clientes", texto: "Clientes", icono: "clientes" },
  { a: "/mi/ajustes", texto: "Ajustes", icono: "ajustes" },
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
    <EstructuraPanel titulo={b.nombre} ambito="Mi barbería" inicio="/mi" enlaces={pestanas}
      pie={<p className="text-xs font-medium text-white/75">{b.activa ? "Reservas habilitadas" : "Reservas desactivadas"}</p>}
      acciones={<a href={b.urlReserva} target="_blank" rel="noreferrer" className="panel-accion">Ver web <IconoPanel nombre="externo" className="size-4" /></a>}>
      <Outlet context={b} />
    </EstructuraPanel>
  );
}
