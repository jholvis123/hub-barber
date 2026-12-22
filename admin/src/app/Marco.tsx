import { Navigate, Outlet, useLocation, useNavigate } from "react-router";
import { useSalir, useSesion } from "../core/consultas/use-sesion";
import { INICIO_ROL } from "../core/utilidades/inicio-rol";
import { Cargando, ErrorCarga } from "../ui/componentes/Estados";
import { EstructuraPanel, IconoPanel, type EnlacePanel } from "./EstructuraPanel";
import { usePerdidaSesion } from "./usar-perdida-sesion";
import { useTemaPanel } from "./usar-tema-panel";

const enlaces: EnlacePanel[] = [
  { a: "/", texto: "Barberías", icono: "locales", fin: true },
  { a: "/usuarios", texto: "Usuarios", icono: "usuarios" },
  { a: "/guion-bot", texto: "Bot de WhatsApp", icono: "chat" },
  { a: "/actividad", texto: "Actividad", icono: "actividad" },
  { a: "/privacidad", texto: "Privacidad y solicitudes", icono: "privacidad" },
  { a: "/cuenta", texto: "Mi cuenta", icono: "cuenta" },
];

/** Superadmin: blanco y negro, con barra lateral en pantallas grandes y pestañas abajo en el celular. */
export function Marco() {
  const sesion = useSesion();
  const salir = useSalir();
  const navegar = useNavigate();
  const ubicacion = useLocation();
  usePerdidaSesion();
  useTemaPanel(null);

  if (sesion.isPending) return <div className="p-10"><Cargando /></div>;
  if (sesion.isError) return <div className="p-10"><ErrorCarga error={sesion.error} alReintentar={() => void sesion.refetch()} /></div>;
  if (!sesion.data) return <Navigate to="/entrar" replace state={{ desde: ubicacion.pathname }} />;
  if (sesion.data.rol !== "SUPERADMIN") return <Navigate to={INICIO_ROL[sesion.data.rol]} replace />;

  const admin = sesion.data;
  return (
    <EstructuraPanel titulo="Barberías" ambito="Superadmin" inicio="/" enlaces={enlaces}
      pie={<><p className="truncate text-sm font-semibold">{admin.nombre}</p><p className="truncate text-xs text-sobre-lateral/70">{admin.correo}</p></>}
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
