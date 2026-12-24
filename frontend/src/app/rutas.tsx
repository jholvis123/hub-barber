import { createBrowserRouter, Navigate } from "react-router";
import { PaginaComoLlegar } from "../paginas/como-llegar/PaginaComoLlegar";
import { PaginaNoEncontrado } from "../paginas/no-encontrado/PaginaNoEncontrado";
import { PaginaRedes } from "../paginas/redes/PaginaRedes";
import { PaginaReserva } from "../paginas/reserva/PaginaReserva";

export const enrutador = createBrowserRouter([
  // En desarrollo, la raíz lleva a la barbería demo.
  { path: "/", element: import.meta.env.DEV ? <Navigate to="/demo" replace /> : <PaginaNoEncontrado /> },
  ...["privacidad", "terminos", "eliminacion-de-datos", "solicitudes-privacidad"].map((ruta) => ({
    // Pages sirve el HTML estático primero. Si faltan artefactos, no tratar estas URLs como barberías.
    path: `/${ruta}`,
    element: <PaginaNoEncontrado mensaje="El documento solicitado no está disponible en esta versión." />,
  })),
  { path: "/:slug", element: <PaginaReserva /> },
  { path: "/:slug/como-llegar", element: <PaginaComoLlegar /> },
  { path: "/:slug/redes", element: <PaginaRedes /> },
  { path: "*", element: <PaginaNoEncontrado /> },
]);
