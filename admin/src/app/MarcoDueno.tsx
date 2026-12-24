import { useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router";
import { DialogoCitaRapida } from "../paginas/barberia/DialogoCitaRapida";
import { AvisoAtencionWhatsapp } from "./AvisoAtencionWhatsapp";
import { useBarberia } from "../core/consultas/barberias";
import { useSesion } from "../core/consultas/use-sesion";
import { INICIO_ROL } from "../core/utilidades/inicio-rol";
import { Cargando, ErrorCarga } from "../ui/componentes/Estados";
import { EstructuraPanel, IconoPanel, type EnlacePanel } from "./EstructuraPanel";
import { usePerdidaSesion } from "./usar-perdida-sesion";
import { useTemaPanel } from "./usar-tema-panel";

const pestanas: EnlacePanel[] = [
  { a: "/mi", texto: "Hoy", fin: true, icono: "hoy" },
  { a: "/mi/caja", texto: "Caja", icono: "caja" },
  { a: "/mi/agenda", texto: "Agenda", icono: "agenda" },
  { a: "/mi/barberos", texto: "Equipo", icono: "equipo" },
  { a: "/mi/servicios", texto: "Servicios", icono: "servicios" },
  { a: "/mi/clientes", texto: "Clientes", icono: "clientes" },
  { a: "/mi/whatsapp", texto: "WhatsApp", icono: "chat" },
  { a: "/mi/ajustes", texto: "Ajustes", icono: "ajustes" },
];

/** Panel del dueño: pensado para el celular, con el color de su web de reservas. */
export function MarcoDueno() {
  const sesion = useSesion();
  const ubicacion = useLocation();
  const barberiaId = sesion.data?.rol === "DUENO" ? sesion.data.barberiaId ?? "" : "";
  const barberia = useBarberia(barberiaId, { enabled: barberiaId !== "" });
  const [registrando, setRegistrando] = useState(false);
  usePerdidaSesion();
  useTemaPanel(barberia.data ? { colorPrimario: barberia.data.marca.colorPrimario } : null);

  if (sesion.isPending) return <div className="p-6"><Cargando /></div>;
  if (sesion.isError) return <div className="p-6"><ErrorCarga error={sesion.error} alReintentar={() => void sesion.refetch()} /></div>;
  if (!sesion.data) return <Navigate to="/entrar" replace state={{ desde: ubicacion.pathname }} />;
  if (sesion.data.rol !== "DUENO") return <Navigate to={INICIO_ROL[sesion.data.rol]} replace />;
  if (barberia.isPending) return <div className="p-6"><Cargando /></div>;
  if (barberia.error) return <div className="p-6"><ErrorCarga error={barberia.error} alReintentar={() => void barberia.refetch()} /></div>;

  const b = barberia.data;
  return (
    <EstructuraPanel movil ancho={ubicacion.pathname.replace(/\/$/, "") === "/mi/agenda"}
      titulo={b.nombre} ambito="Mi barbería" inicio="/mi" enlaces={pestanas}
      acciones={<>
        <button type="button" className="panel-accion" onClick={() => setRegistrando(true)}>+ Registro rápido</button>
        <a href={b.urlReserva} target="_blank" rel="noreferrer" className="panel-accion">Ver web <IconoPanel nombre="externo" className="size-4" /></a>
      </>}>
      <AvisoAtencionWhatsapp barberiaId={b.id} ruta="/mi/whatsapp" />
      <Outlet context={b} />
      <DialogoCitaRapida barberiaId={b.id} abierto={registrando} alCerrar={() => setRegistrando(false)} />
    </EstructuraPanel>
  );
}
