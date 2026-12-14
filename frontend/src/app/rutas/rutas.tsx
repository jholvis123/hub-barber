import { createBrowserRouter, Navigate } from "react-router";
import { PaginaNoEncontrado } from "../../paginas/no-encontrado/PaginaNoEncontrado";
import { PaginaReserva } from "../../paginas/reserva/PaginaReserva";

export const enrutador = createBrowserRouter([
  // En desarrollo, la raíz lleva a la barbería demo.
  { path: "/", element: import.meta.env.DEV ? <Navigate to="/demo" replace /> : <PaginaNoEncontrado /> },
  { path: "/:slug", element: <PaginaReserva /> },
  { path: "*", element: <PaginaNoEncontrado /> },
]);
