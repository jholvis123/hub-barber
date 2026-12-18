import { createBrowserRouter } from "react-router";
import { Marco } from "./Marco";
import { MarcoDueno } from "./MarcoDueno";
import { MarcoBarbero } from "./MarcoBarbero";
import { PaginaAjustes } from "../paginas/dueno/PaginaAjustes";
import { PaginaHoy } from "../paginas/dueno/PaginaHoy";
import { PaginaActividad } from "../paginas/actividad/PaginaActividad";
import { MarcoBarberia } from "../paginas/barberia/MarcoBarberia";
import { PestanaAgenda } from "../paginas/barberia/PestanaAgenda";
import { PestanaClientes } from "../paginas/barberia/PestanaClientes";
import { PestanaActividad } from "../paginas/barberia/PestanaActividad";
import { PestanaBarberos } from "../paginas/barberia/PestanaBarberos";
import { PestanaDatos } from "../paginas/barberia/PestanaDatos";
import { PestanaServicios } from "../paginas/barberia/PestanaServicios";
import { PaginaBarberias } from "../paginas/barberias/PaginaBarberias";
import { PaginaNuevaBarberia } from "../paginas/barberias/PaginaNuevaBarberia";
import { PaginaBarbero } from "../paginas/barbero/PaginaBarbero";
import { PaginaMisCitas } from "../paginas/barbero/PaginaMisCitas";
import { PaginaCuenta } from "../paginas/cuenta/PaginaCuenta";
import { PaginaEntrar } from "../paginas/entrar/PaginaEntrar";
import { PaginaNoEncontrado } from "../paginas/no-encontrado/PaginaNoEncontrado";

export const enrutador = createBrowserRouter([
  { path: "/entrar", element: <PaginaEntrar /> },
  {
    path: "/mis-citas",
    element: <MarcoBarbero />,
    children: [
      { index: true, element: <PaginaMisCitas /> },
      { path: "cuenta", element: <PaginaCuenta /> },
    ],
  },
  {
    // Panel del dueño (móvil): solo su barbería.
    path: "/mi",
    element: <MarcoDueno />,
    children: [
      { index: true, element: <PaginaHoy /> },
      { path: "agenda", element: <PestanaAgenda /> },
      { path: "barberos", element: <PestanaBarberos /> },
      { path: "barberos/:barberoId", element: <PaginaBarbero /> },
      { path: "servicios", element: <PestanaServicios /> },
      { path: "clientes", element: <PestanaClientes /> },
      { path: "ajustes", element: <PaginaAjustes /> },
    ],
  },
  {
    // Todo lo de aquí abajo exige sesión (Marco redirige a /entrar si no hay).
    element: <Marco />,
    children: [
      { index: true, element: <PaginaBarberias /> },
      { path: "barberias/nueva", element: <PaginaNuevaBarberia /> },
      {
        path: "barberias/:barberiaId",
        element: <MarcoBarberia />,
        children: [
          { index: true, element: <PestanaDatos /> },
          { path: "servicios", element: <PestanaServicios /> },
          { path: "barberos", element: <PestanaBarberos /> },
          { path: "barberos/:barberoId", element: <PaginaBarbero /> },
          { path: "agenda", element: <PestanaAgenda /> },
          { path: "clientes", element: <PestanaClientes /> },
          { path: "actividad", element: <PestanaActividad /> },
        ],
      },
      { path: "actividad", element: <PaginaActividad /> },
      { path: "cuenta", element: <PaginaCuenta /> },
      { path: "*", element: <PaginaNoEncontrado /> },
    ],
  },
]);
