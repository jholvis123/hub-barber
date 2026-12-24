import { useActualizarBarberia } from "../../core/consultas/barberias";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { aDatos, FormularioBarberia, valoresIniciales } from "../barberias/FormularioBarberia";
import { useBarberiaActual } from "./MarcoBarberia";
import { SeccionDuenos } from "./SeccionDuenos";
import { SeccionEliminarBarberia } from "./SeccionEliminarBarberia";
import { useSesion } from "../../core/consultas/use-sesion";
import { TarjetaUbicacion } from "./TarjetaUbicacion";
import { SeccionWhatsapp } from "./SeccionWhatsapp";
import { SeccionFichaBot } from "../guion/SeccionFichaBot";

const secciones = [
  ["datos-generales", "Datos generales"], ["diseno", "Diseño y personalización"], ["ubicacion", "Ubicación"],
  ["ficha-bot", "Ficha para el bot"], ["whatsapp-business", "WhatsApp Business"], ["chatbot-ia", "Chatbot e inteligencia artificial"],
  ["plantillas-notificaciones", "Plantillas y notificaciones"],
  ["acceso-propietario", "Acceso del propietario"], ["eliminar-barberia", "Eliminar barbería"],
] as const;

export function PestanaDatos() {
  const b = useBarberiaActual();
  const actualizar = useActualizarBarberia(b.id);
  const superadmin = useSesion().data?.rol === "SUPERADMIN";
  return (
    <div className="flex flex-col gap-5">
      <nav aria-label="Secciones de configuración" className="rounded-lg border border-linea bg-tarjeta p-3">
        <ul className="flex flex-wrap gap-x-4 gap-y-1">
          {secciones.map(([id, nombre]) => <li key={id}>
            <a className="inline-flex min-h-9 items-center text-sm font-semibold underline underline-offset-4" href={`#${id}`}>{nombre}</a>
          </li>)}
        </ul>
      </nav>
      <FormularioBarberia
        // Al guardar llegan datos nuevos del servidor: se reinicia el formulario con ellos.
        key={JSON.stringify(valoresIniciales(b))}
        inicial={valoresIniciales(b)}
        alGuardar={(v) => {
          // La dirección se guarda desde la tarjeta Ubicación.
          const { direccion: _direccion, ...datos } = aDatos(v);
          actualizar.mutate(datos, { onSuccess: () => avisar("Cambios guardados"), onError: avisarError });
        }}
        pie={
          <Boton type="submit" cargando={actualizar.isPending}>
            Guardar cambios
          </Boton>
        }
      />
      <div id="ubicacion" className="scroll-mt-4">
        <TarjetaUbicacion barberia={b} />
      </div>
      <SeccionFichaBot barberiaId={b.id} />
      <SeccionWhatsapp key={b.id} barberiaId={b.id} />
      <div id="acceso-propietario" className="scroll-mt-4">
        <SeccionDuenos barberiaId={b.id} zona={b.zonaHoraria} />
      </div>
      {superadmin && <div id="eliminar-barberia" className="scroll-mt-4">
        <SeccionEliminarBarberia barberiaId={b.id} nombre={b.nombre} />
      </div>}
    </div>
  );
}
