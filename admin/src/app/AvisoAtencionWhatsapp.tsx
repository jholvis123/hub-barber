import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { pedirAdmin } from "../core/api/cliente";

export function AvisoAtencionWhatsapp({ barberiaId, ruta }: { barberiaId: string; ruta: string }) {
  const aviso = useQuery({
    queryKey: ["whatsapp-pendientes", barberiaId],
    queryFn: () => pedirAdmin<{ cantidad: number }>(`/barberias/${barberiaId}/whatsapp/bandeja/pendientes`),
    refetchInterval: 15_000, retry: false,
  });
  if (!aviso.data?.cantidad) return null;
  return <div role="status" className="mb-3 rounded-lg border border-linea bg-papel p-3 text-sm">
    <Link to={ruta} className="font-semibold underline">Solicitudes de atención en WhatsApp: {aviso.data.cantidad}</Link>
  </div>;
}
