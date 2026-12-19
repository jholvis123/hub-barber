import { useActualizarBarberia } from "../../core/consultas/barberias";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { aDatos, FormularioBarberia, valoresIniciales } from "../barberias/FormularioBarberia";
import { useBarberiaActual } from "./MarcoBarberia";
import { SeccionDuenos } from "./SeccionDuenos";
import { TarjetaUbicacion } from "./TarjetaUbicacion";
import { SeccionWhatsapp } from "./SeccionWhatsapp";

export function PestanaDatos() {
  const b = useBarberiaActual();
  const actualizar = useActualizarBarberia(b.id);
  return (
    <div className="flex flex-col gap-5">
      <FormularioBarberia
        // Al guardar llegan datos nuevos del servidor: se reinicia el formulario con ellos.
        key={JSON.stringify(valoresIniciales(b))}
        inicial={valoresIniciales(b)}
        alGuardar={(v) => actualizar.mutate(aDatos(v), { onSuccess: () => avisar("Cambios guardados"), onError: avisarError })}
        pie={
          <Boton type="submit" cargando={actualizar.isPending}>
            Guardar cambios
          </Boton>
        }
      />
      <TarjetaUbicacion barberia={b} />
      <SeccionWhatsapp key={b.id} barberiaId={b.id} administrarConexion />
      <SeccionDuenos barberiaId={b.id} zona={b.zonaHoraria} />
    </div>
  );
}
