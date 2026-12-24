import { lazy, useState, type ComponentType } from "react";
import { createBrowserRouter, matchRoutes, type RouteObject } from "react-router";
import { Marco } from "./Marco";
import { MarcoDueno } from "./MarcoDueno";
import { MarcoBarbero } from "./MarcoBarbero";
import { MarcoCajero } from "./MarcoCajero";
import { MarcoBarberia } from "../paginas/barberia/MarcoBarberia";
import { PaginaEntrar } from "../paginas/entrar/PaginaEntrar";
import { MarcoGuion } from "../paginas/guion/PaginasGuionExtra";

interface CargaPantalla {
  precargar: () => void;
}

function pantalla(importar: () => Promise<ComponentType>) {
  let cargado: ComponentType | undefined;
  const cargar = () => importar().then((Componente) => {
    cargado = Componente;
    return { default: Componente };
  });
  const Diferido = lazy(cargar);
  function Pantalla() {
    const [Componente] = useState(() => cargado ?? Diferido);
    return <Componente />;
  }
  const handle: CargaPantalla = { precargar: () => void cargar().catch(() => undefined) };
  return { element: <Pantalla />, handle };
}

const ajustes = pantalla(() => import("../paginas/dueno/PaginaAjustes").then((m) => m.PaginaAjustes));
const bandeja = pantalla(() => import("../paginas/barberia/BandejaWhatsapp").then((m) => m.PaginaBandejaWhatsapp));
const hoy = pantalla(() => import("../paginas/dueno/PaginaHoy").then((m) => m.PaginaHoy));
const actividadGlobal = pantalla(() => import("../paginas/actividad/PaginaActividad").then((m) => m.PaginaActividad));
const privacidad = pantalla(() => import("../paginas/privacidad/PaginaPrivacidad").then((m) => m.PaginaPrivacidad));
const agenda = pantalla(() => import("../paginas/barberia/PestanaAgenda").then((m) => m.PestanaAgenda));
const clientes = pantalla(() => import("../paginas/barberia/PestanaClientes").then((m) => m.PestanaClientes));
const actividad = pantalla(() => import("../paginas/barberia/PestanaActividad").then((m) => m.PestanaActividad));
const equipo = pantalla(() => import("../paginas/barberia/PestanaBarberos").then((m) => m.PestanaBarberos));
const datos = pantalla(() => import("../paginas/barberia/PestanaDatos").then((m) => m.PestanaDatos));
const servicios = pantalla(() => import("../paginas/barberia/PestanaServicios").then((m) => m.PestanaServicios));
const directorio = pantalla(() => import("../paginas/barberias/PaginaBarberias").then((m) => m.PaginaBarberias));
const nuevaBarberia = pantalla(() => import("../paginas/barberias/PaginaNuevaBarberia").then((m) => m.PaginaNuevaBarberia));
const fichaBarbero = pantalla(() => import("../paginas/barbero/PaginaBarbero").then((m) => m.PaginaBarbero));
const misCitas = pantalla(() => import("../paginas/barbero/PaginaMisCitas").then((m) => m.PaginaMisCitas));
const reglas = pantalla(() => import("../paginas/barberia/PestanaReglas").then((m) => m.PestanaReglas));
const caja = pantalla(() => import("../paginas/caja/PaginaCaja").then((m) => m.PaginaCaja));
const pagos = pantalla(() => import("../paginas/pagos/PaginaPagos").then((m) => m.PaginaPagos));
const miTrabajo = pantalla(() => import("../paginas/pagos/PaginaMiTrabajo").then((m) => m.PaginaMiTrabajo));
const misPagos = pantalla(() => import("../paginas/pagos/PaginaMisPagos").then((m) => m.PaginaMisPagos));
const usuarios = pantalla(() => import("../paginas/usuarios/PaginaUsuarios").then((m) => m.PaginaUsuarios));
const cuenta = pantalla(() => import("../paginas/cuenta/PaginaCuenta").then((m) => m.PaginaCuenta));
const guion = pantalla(() => import("../paginas/guion/PaginaGuion").then((m) => m.PaginaGuion));
const noEntendidas = pantalla(() => import("../paginas/guion/PaginasGuionExtra").then((m) => m.PaginaNoEntendidas));
const fichasBot = pantalla(() => import("../paginas/guion/PaginasGuionExtra").then((m) => m.PaginaFichas));
const versionesGuion = pantalla(() => import("../paginas/guion/PaginasGuionExtra").then((m) => m.PaginaVersiones));
const noEncontrado = pantalla(() => import("../paginas/no-encontrado/PaginaNoEncontrado").then((m) => m.PaginaNoEncontrado));

const rutas: RouteObject[] = [
  { path: "/entrar", element: <PaginaEntrar /> },
  {
    path: "/mis-citas",
    element: <MarcoBarbero />,
    children: [
      { index: true, ...misCitas },
      { path: "trabajo", ...miTrabajo },
      { path: "pagos", ...misPagos },
      { path: "cuenta", ...cuenta },
    ],
  },
  {
    // Panel del cajero (móvil): las citas del día de su barbería.
    path: "/caja",
    element: <MarcoCajero />,
    children: [
      { index: true, ...hoy },
      { path: "efectivo", ...caja },
      { path: "whatsapp", ...bandeja },
      { path: "agenda", ...agenda },
      { path: "cuenta", ...cuenta },
    ],
  },
  {
    // Panel del dueño (móvil): solo su barbería.
    path: "/mi",
    element: <MarcoDueno />,
    children: [
      { index: true, ...hoy },
      { path: "caja", ...caja },
      { path: "agenda", ...agenda },
      { path: "barberos", ...equipo },
      { path: "barberos/pagos", ...pagos },
      { path: "barberos/:barberoId", ...fichaBarbero },
      { path: "servicios", ...servicios },
      { path: "clientes", ...clientes },
      { path: "whatsapp", ...bandeja },
      { path: "ajustes", ...ajustes },
    ],
  },
  {
    // Todo lo de aquí abajo exige sesión (Marco redirige a /entrar si no hay).
    element: <Marco />,
    children: [
      { index: true, ...directorio },
      { path: "barberias/nueva", ...nuevaBarberia },
      {
        path: "barberias/:barberiaId",
        element: <MarcoBarberia />,
        children: [
          { index: true, ...datos },
          { path: "servicios", ...servicios },
          { path: "barberos", ...equipo },
          { path: "barberos/pagos", ...pagos },
          { path: "barberos/:barberoId", ...fichaBarbero },
          { path: "agenda", ...agenda },
          { path: "clientes", ...clientes },
          { path: "actividad", ...actividad },
          { path: "reglas", ...reglas },
        ],
      },
      { path: "usuarios", ...usuarios },
      {
        path: "guion-bot",
        element: <MarcoGuion />,
        children: [
          { index: true, ...guion },
          { path: "no-entendidas", ...noEntendidas },
          { path: "fichas", ...fichasBot },
          { path: "versiones", ...versionesGuion },
        ],
      },
      { path: "actividad", ...actividadGlobal },
      { path: "privacidad", ...privacidad },
      { path: "cuenta", ...cuenta },
      { path: "*", ...noEncontrado },
    ],
  },
];

// Descarga el código de la URL inicial mientras el marco comprueba la sesión.
// Los componentes y peticiones privadas siguen detrás de los guardas del panel.
const cargaInicial = matchRoutes(rutas, window.location.pathname)?.at(-1)?.route.handle as CargaPantalla | undefined;
cargaInicial?.precargar();

export const enrutador = createBrowserRouter(rutas);
