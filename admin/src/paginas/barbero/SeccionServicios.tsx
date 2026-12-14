import type { BarberoAdmin } from "@bar/shared";
import { useState } from "react";
import { useAsignarServicios } from "../../core/consultas/barberos";
import { useServicios } from "../../core/consultas/servicios";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { Cargando, ErrorCarga } from "../../ui/componentes/Estados";
import { Tarjeta } from "../../ui/componentes/Tarjeta";

export function SeccionServicios({ barberiaId, barbero }: { barberiaId: string; barbero: BarberoAdmin }) {
  const servicios = useServicios(barberiaId);
  const asignar = useAsignarServicios(barberiaId, barbero.id);
  const [elegidos, setElegidos] = useState(() => new Set(barbero.servicioIds));
  const cambiado = elegidos.size !== barbero.servicioIds.length || barbero.servicioIds.some((id) => !elegidos.has(id));

  const alternar = (id: string) =>
    setElegidos((previo) => {
      const nuevo = new Set(previo);
      if (!nuevo.delete(id)) nuevo.add(id);
      return nuevo;
    });

  return (
    <Tarjeta
      titulo="Servicios que hace"
      descripcion="Solo podrán reservarle estos servicios."
      acciones={
        <Boton pequeno disabled={!cambiado} cargando={asignar.isPending} onClick={() => asignar.mutate([...elegidos], { onSuccess: () => avisar("Servicios guardados"), onError: avisarError })}>
          Guardar
        </Boton>
      }
    >
      {servicios.isPending ? (
        <Cargando />
      ) : servicios.error ? (
        <ErrorCarga error={servicios.error} />
      ) : servicios.data.length === 0 ? (
        <p className="text-sm text-tinta-tenue">La barbería aún no tiene servicios.</p>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2">
          {servicios.data.map((s) => (
            <label key={s.id} className="flex cursor-pointer items-center gap-3 rounded-lg border border-linea px-3 py-2 hover:bg-papel/60">
              <input type="checkbox" checked={elegidos.has(s.id)} onChange={() => alternar(s.id)} className="size-4 accent-acento" />
              <span className={`flex-1 text-sm ${s.activo ? "" : "text-tinta-tenue line-through"}`}>{s.nombre}</span>
              <span className="text-xs text-tinta-tenue">
                {s.duracionMin} min · {s.precioTexto}
              </span>
            </label>
          ))}
        </div>
      )}
    </Tarjeta>
  );
}
