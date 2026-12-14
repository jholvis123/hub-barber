import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { ErrorApiPanel } from "../core/api/cliente";
import { ContenedorAvisos } from "../ui/avisos/ContenedorAvisos";

export function Proveedores({ children }: { children: ReactNode }) {
  const [cliente] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 15_000,
            // Errores de permisos o datos no se reintentan: no van a cambiar solos.
            retry: (intentos, error) => !(error instanceof ErrorApiPanel && error.estado >= 400 && error.estado < 500) && intentos < 2,
          },
        },
      }),
  );
  return (
    <QueryClientProvider client={cliente}>
      {children}
      <ContenedorAvisos />
    </QueryClientProvider>
  );
}
