import { ListaActividad } from "../actividad/ListaActividad";
import { useBarberiaActual } from "./MarcoBarberia";

export function PestanaActividad() {
  const b = useBarberiaActual();
  return <ListaActividad barberiaId={b.id} zona={b.zonaHoraria} />;
}
