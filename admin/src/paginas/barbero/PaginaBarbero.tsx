import { useParams } from "react-router";
import { useBarbero } from "../../core/consultas/barberos";
import { useRutaBarberia } from "../../core/utilidades/ruta-barberia";
import { Encabezado } from "../../ui/componentes/Encabezado";
import { Cargando, ErrorCarga } from "../../ui/componentes/Estados";
import { Foto } from "../../ui/componentes/Foto";
import { Insignia } from "../../ui/componentes/Insignia";
import { useBarberiaActual } from "../barberia/MarcoBarberia";
import { EditorHorario } from "./EditorHorario";
import { SeccionAccesoBarbero } from "./SeccionAccesoBarbero";
import { SeccionAcuerdo } from "./SeccionAcuerdo";
import { SeccionBloqueos } from "./SeccionBloqueos";
import { SeccionDatos } from "./SeccionDatos";
import { SeccionFotos } from "./SeccionFotos";
import { SeccionTrabajos } from "./SeccionTrabajos";
import { SeccionServicios } from "./SeccionServicios";

/** Todo lo de un barbero en una sola página, por secciones que se guardan por separado. */
export function PaginaBarbero() {
  const barberia = useBarberiaActual();
  const { barberoId = "" } = useParams();
  const raiz = useRutaBarberia(barberia.id);
  const { data: barbero, isPending, error, refetch } = useBarbero(barberia.id, barberoId);

  if (isPending) return <Cargando />;
  if (error) return <ErrorCarga error={error} alReintentar={() => void refetch()} />;

  return (
    <>
      <Encabezado
        volver={{ a: `${raiz}/barberos`, texto: "Barberos" }}
        titulo={
          <span className="flex items-center gap-3">
            <Foto url={barbero.fotoUrl} nombre={barbero.nombre} tamano={40} />
            {barbero.nombre}
            {!barbero.activo && <Insignia>Desactivado</Insignia>}
            {barbero.activo && !barbero.tieneHorario && <Insignia tono="alerta">Sin horario: no aparece en la web</Insignia>}
          </span>
        }
      />
      <div className="flex flex-col gap-5">
        <SeccionAccesoBarbero key={barbero.id} barberiaId={barberia.id} barberoId={barbero.id} perfilActivo={barbero.activo} />
        <SeccionDatos barberiaId={barberia.id} barbero={barbero} />
        <SeccionFotos barberiaId={barberia.id} barbero={barbero} />
        <SeccionTrabajos barberiaId={barberia.id} barberoId={barbero.id} nombre={barbero.nombre} />
        <SeccionServicios barberiaId={barberia.id} barbero={barbero} />
        <SeccionAcuerdo key={`acuerdo-${barbero.id}`} barberiaId={barberia.id} barberoId={barbero.id} moneda={barberia.moneda} />
        <EditorHorario barberiaId={barberia.id} barberoId={barbero.id} />
        <SeccionBloqueos barberiaId={barberia.id} barberoId={barbero.id} zona={barberia.zonaHoraria} />
      </div>
    </>
  );
}
