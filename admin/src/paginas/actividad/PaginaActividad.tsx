import { Encabezado } from "../../ui/componentes/Encabezado";
import { ListaActividad } from "./ListaActividad";

export function PaginaActividad() {
  return (
    <>
      <Encabezado titulo="Actividad" subtitulo="Los últimos 50 cambios hechos desde el panel, en todas las barberías." />
      <ListaActividad />
    </>
  );
}
