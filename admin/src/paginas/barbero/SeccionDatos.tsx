import type { BarberoAdmin } from "@bar/shared";
import { useState, type FormEvent } from "react";
import { useActualizarBarbero } from "../../core/consultas/barberos";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { Campo } from "../../ui/componentes/Campo";
import { ConfirmarAccion } from "../../ui/componentes/ConfirmarAccion";
import { Tarjeta } from "../../ui/componentes/Tarjeta";

export function SeccionDatos({ barberiaId, barbero }: { barberiaId: string; barbero: BarberoAdmin }) {
  const actualizar = useActualizarBarbero(barberiaId, barbero.id);
  const [nombre, setNombre] = useState(barbero.nombre);
  const [especialidad, setEspecialidad] = useState(barbero.especialidad ?? "");
  const [whatsapp, setWhatsapp] = useState(barbero.whatsapp ?? "");
  const cambiado = nombre !== barbero.nombre || especialidad !== (barbero.especialidad ?? "") || whatsapp !== (barbero.whatsapp ?? "");

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    actualizar.mutate(
      { nombre: nombre.trim(), especialidad: especialidad.trim() || null, whatsapp: whatsapp.trim() || null },
      {
        // El backend guarda el teléfono normalizado (+591…): se muestra tal cual quedó.
        onSuccess: (b) => {
          setWhatsapp(b.whatsapp ?? "");
          avisar("Datos guardados");
        },
        onError: avisarError,
      },
    );
  };
  const cambiarActivo = (activo: boolean) =>
    actualizar.mutateAsync({ activo }).then(() => avisar(activo ? `${barbero.nombre} activado` : `${barbero.nombre} desactivado`), avisarError);

  return (
    <Tarjeta
      titulo="Datos"
      acciones={
        barbero.activo ? (
          <ConfirmarAccion
            titulo={`Desactivar a ${barbero.nombre}`}
            mensaje={
              <>
                Dejará de aparecer en la web y no recibirá nuevas reservas.
                {barbero.reservasProximas > 0 && (
                  <strong className="mt-2 block text-tinta">
                    Tiene {barbero.reservasProximas} citas próximas: siguen en pie, avisa a esos clientes si no las atenderá.
                  </strong>
                )}
              </>
            }
            textoConfirmar="Desactivar"
            peligro
            alConfirmar={() => cambiarActivo(false)}
          >
            {(abrir) => (
              <Boton variante="peligro" pequeno onClick={abrir}>
                Desactivar
              </Boton>
            )}
          </ConfirmarAccion>
        ) : (
          <Boton pequeno onClick={() => void cambiarActivo(true)} cargando={actualizar.isPending}>
            Activar
          </Boton>
        )
      }
    >
      <form onSubmit={enviar} className="grid items-start gap-4 sm:grid-cols-[1fr_1fr_1fr_auto]">
        <Campo etiqueta="Nombre" required minLength={2} maxLength={40} value={nombre} onChange={(e) => setNombre(e.target.value)} />
        <Campo etiqueta="Especialidad" maxLength={60} value={especialidad} onChange={(e) => setEspecialidad(e.target.value)} placeholder="Opcional" />
        <Campo
          etiqueta="WhatsApp"
          inputMode="tel"
          maxLength={25}
          value={whatsapp}
          onChange={(e) => setWhatsapp(e.target.value)}
          placeholder="Opcional"
          ayuda="Recibe los avisos de sus citas."
        />
        <Boton type="submit" className="sm:mt-6" disabled={!cambiado} cargando={actualizar.isPending}>
          Guardar
        </Boton>
      </form>
    </Tarjeta>
  );
}
