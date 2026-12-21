import { Navigate, Outlet, useLocation } from "react-router";
import { AvisoAtencionWhatsapp } from "./AvisoAtencionWhatsapp";
import { useBarberia } from "../core/consultas/barberias";
import { useSesion } from "../core/consultas/use-sesion";
import { INICIO_ROL } from "../core/utilidades/inicio-rol";
import { Cargando, ErrorCarga } from "../ui/componentes/Estados";
import { EstructuraPanel, type EnlacePanel } from "./EstructuraPanel";
import { usePerdidaSesion } from "./usar-perdida-sesion";
import { useTemaPanel } from "./usar-tema-panel";

const pestanas: EnlacePanel[] = [
  { a: "/caja", texto: "Hoy", fin: true, icono: "hoy" },
  { a: "/caja/efectivo", texto: "Caja", icono: "caja" },
  { a: "/caja/agenda", texto: "Agenda", icono: "agenda" },
  { a: "/caja/whatsapp", texto: "WhatsApp", icono: "chat" },
  { a: "/caja/cuenta", texto: "Mi cuenta", icono: "cuenta" },
];

/** Panel del cajero: atiende las citas del día de su barbería, con el color de su web. */
export function MarcoCajero() {
  const sesion = useSesion();
  const ubicacion = useLocation();
  const barberiaId = sesion.data?.rol === "CAJERO" ? sesion.data.barberiaId ?? "" : "";
  const barberia = useBarberia(barberiaId, { enabled: barberiaId !== "" });
  usePerdidaSesion();
  useTemaPanel(barberia.data ? { colorPrimario: barberia.data.marca.colorPrimario } : null);

  if (sesion.isPending) return <div className="p-6"><Cargando /></div>;
  if (sesion.isError) return <div className="p-6"><ErrorCarga error={sesion.error} alReintentar={() => void sesion.refetch()} /></div>;
  if (!sesion.data) return <Navigate to="/entrar" replace state={{ desde: ubicacion.pathname }} />;
  if (sesion.data.rol !== "CAJERO") return <Navigate to={INICIO_ROL[sesion.data.rol]} replace />;
  if (barberia.isPending) return <div className="p-6"><Cargando /></div>;
  if (barberia.error) return <div className="p-6"><ErrorCarga error={barberia.error} alReintentar={() => void barberia.refetch()} /></div>;

  return (
    <EstructuraPanel movil titulo={barberia.data.nombre} ambito={`Caja · ${sesion.data.nombre.split(" ")[0]}`} inicio="/caja" enlaces={pestanas}>
      <AvisoAtencionWhatsapp barberiaId={barberiaId} ruta="/caja/whatsapp" />
      <Outlet context={barberia.data} />
    </EstructuraPanel>
  );
}
