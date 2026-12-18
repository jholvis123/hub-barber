import type { ServicioAdmin } from "@bar/shared";
import { useState, type FormEvent } from "react";
import { type CambioMedia, useActualizarServicio, useCrearServicio, useMediaServicio, useOrdenarServicios, useServicios } from "../../core/consultas/servicios";
import { centavosAEntrada, entradaAPrecio } from "../../core/utilidades/barberia";
import { moverEnLista } from "../../core/utilidades/listas";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { AreaTexto, Campo } from "../../ui/componentes/Campo";
import { Dialogo } from "../../ui/componentes/Dialogo";
import { Cargando, ErrorCarga, Vacio } from "../../ui/componentes/Estados";
import { Insignia } from "../../ui/componentes/Insignia";
import { Interruptor } from "../../ui/componentes/Interruptor";
import { BotonesOrden } from "../../ui/componentes/BotonesOrden";
import { useBarberiaActual } from "./MarcoBarberia";
import { SelectorMedia } from "./SelectorMedia";

export function PestanaServicios() {
  const b = useBarberiaActual();
  const { data, isPending, error, refetch } = useServicios(b.id);
  const actualizar = useActualizarServicio(b.id);
  const ordenar = useOrdenarServicios(b.id);
  const [editando, setEditando] = useState<ServicioAdmin | "nuevo" | null>(null);

  if (isPending) return <Cargando />;
  if (error) return <ErrorCarga error={error} alReintentar={() => void refetch()} />;

  const mover = (indice: number, paso: -1 | 1) => ordenar.mutate(moverEnLista(data, indice, paso).map((s) => s.id), { onError: avisarError });
  const nuevo = (
    <Boton onClick={() => setEditando("nuevo")} pequeno={data.length > 0}>
      Agregar servicio
    </Boton>
  );

  return (
    <>
      {data.length === 0 ? (
        <Vacio titulo="Sin servicios" accion={nuevo}>
          Agrega lo que ofrece la barbería: corte, barba, cejas… con precio y duración.
        </Vacio>
      ) : (
        <div className="overflow-hidden rounded-xl border border-linea bg-tarjeta">
          <div className="flex items-center justify-between gap-3 border-b border-linea px-4 py-3 sm:px-5">
            <p className="text-xs text-tinta-tenue">El orden es el mismo que verán los clientes.</p>
            {nuevo}
          </div>
          <ul>
            {data.map((s, i) => (
              <li key={s.id} className={`flex items-center gap-3 border-b border-linea px-4 py-3 sm:gap-4 sm:px-5 last:border-0 ${s.activo ? "" : "bg-papel/60"}`}>
                <BotonesOrden indice={i} total={data.length} alMover={(paso) => mover(i, paso)} deshabilitado={ordenar.isPending} />
                <Miniatura servicio={s} />
                <div className="min-w-0 flex-1">
                  <p className={`font-semibold ${s.activo ? "" : "text-tinta-tenue"}`}>
                    {s.nombre} {!s.activo && <Insignia>Desactivado</Insignia>}
                    {s.activo && s.barberosActivos === 0 && <Insignia tono="alerta">Ningún barbero lo hace</Insignia>}
                  </p>
                  {s.descripcion && <p className="truncate text-xs text-tinta-tenue">{s.descripcion}</p>}
                  <p className="text-xs text-tinta-suave tabular-nums sm:hidden">
                    {s.duracionMin} min · <span className="font-semibold">{s.precioTexto}</span>
                  </p>
                </div>
                <span className="hidden w-20 text-right text-sm tabular-nums sm:block">{s.duracionMin} min</span>
                <span className="hidden w-24 text-right text-sm font-semibold tabular-nums sm:block">{s.precioTexto}</span>
                <Boton variante="fantasma" pequeno onClick={() => setEditando(s)}>
                  Editar
                </Boton>
                <Interruptor
                  activo={s.activo}
                  etiqueta={`${s.nombre} activo`}
                  ocultarEtiqueta
                  alCambiar={(activo) =>
                    actualizar.mutate(
                      { id: s.id, cambios: { activo } },
                      { onSuccess: () => avisar(activo ? `${s.nombre} activado` : `${s.nombre} desactivado`), onError: avisarError },
                    )
                  }
                />
              </li>
            ))}
          </ul>
        </div>
      )}
      <DialogoServicio barberiaId={b.id} servicio={editando} alCerrar={() => setEditando(null)} />
    </>
  );
}

function DialogoServicio({ barberiaId, servicio, alCerrar }: { barberiaId: string; servicio: ServicioAdmin | "nuevo" | null; alCerrar: () => void }) {
  const crear = useCrearServicio(barberiaId);
  const actualizar = useActualizarServicio(barberiaId);
  const existente = servicio && servicio !== "nuevo" ? servicio : null;
  const media = useMediaServicio(barberiaId);
  const ocupado = crear.isPending || actualizar.isPending || media.isPending;

  return (
    <Dialogo abierto={servicio !== null} alCerrar={alCerrar} titulo={existente ? `Editar ${existente.nombre}` : "Nuevo servicio"}>
      {servicio !== null && (
        <FormularioServicio
          key={existente?.id ?? "nuevo"}
          existente={existente}
          ocupado={ocupado}
          alCancelar={alCerrar}
          alGuardar={async (datos, cambio) => {
            let guardado: ServicioAdmin;
            try {
              guardado = existente ? await actualizar.mutateAsync({ id: existente.id, cambios: datos }) : await crear.mutateAsync(datos);
            } catch (e) {
              return avisarError(e);
            }
            try {
              if (cambio) await media.mutateAsync({ id: guardado.id, cambio });
              avisar("Servicio guardado");
              alCerrar();
            } catch (e) {
              // El servicio ya quedó guardado; solo falló la foto o el video.
              avisar(`Servicio guardado, pero no la foto o el video: ${e instanceof Error ? e.message : "algo salió mal"}`, "error");
              if (!existente) alCerrar();
            }
          }}
        />
      )}
    </Dialogo>
  );
}

interface DatosFormulario {
  nombre: string;
  descripcion: string | null;
  precio: number;
  duracionMin: number;
  asignarATodos?: boolean;
}

function FormularioServicio({
  existente,
  ocupado,
  alCancelar,
  alGuardar,
}: {
  existente: ServicioAdmin | null;
  ocupado: boolean;
  alCancelar: () => void;
  alGuardar: (d: DatosFormulario, cambio: CambioMedia) => void;
}) {
  const [nombre, setNombre] = useState(existente?.nombre ?? "");
  const [descripcion, setDescripcion] = useState(existente?.descripcion ?? "");
  const [precio, setPrecio] = useState(existente ? centavosAEntrada(existente.precioCentavos) : "");
  const [duracion, setDuracion] = useState(String(existente?.duracionMin ?? 30));
  const [asignarATodos, setAsignarATodos] = useState(true);
  const [cambioMedia, setCambioMedia] = useState<CambioMedia>(null);
  const precioBs = entradaAPrecio(precio);
  const errorPrecio = precio && precioBs === null ? "Usa un número, con hasta 2 decimales (ej. 45 o 35,50)" : null;

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    if (precioBs === null) return;
    alGuardar({
      nombre: nombre.trim(),
      descripcion: descripcion.trim() || null,
      precio: precioBs,
      duracionMin: Number(duracion),
      ...(existente ? {} : { asignarATodos }),
    }, cambioMedia);
  };

  return (
    <form onSubmit={enviar} className="flex flex-col gap-4">
      <Campo etiqueta="Nombre" required minLength={2} maxLength={60} autoFocus value={nombre} onChange={(e) => setNombre(e.target.value)} />
      <AreaTexto etiqueta="Descripción" maxLength={200} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} placeholder="Opcional" />
      <div className="grid grid-cols-2 gap-4">
        <Campo etiqueta="Precio (Bs)" required inputMode="decimal" value={precio} onChange={(e) => setPrecio(e.target.value)} error={errorPrecio} />
        <Campo
          etiqueta="Duración (minutos)"
          required
          type="number"
          min={5}
          max={480}
          step={5}
          value={duracion}
          onChange={(e) => setDuracion(e.target.value)}
          ayuda="En bloques de 5"
        />
      </div>
      <SelectorMedia actual={existente?.media ?? null} cambio={cambioMedia} alCambiar={setCambioMedia} />
      {!existente && (
        <Interruptor activo={asignarATodos} alCambiar={setAsignarATodos} etiqueta="Lo hacen todos los barberos" descripcion="Si no, asígnalo luego a cada barbero." />
      )}
      <div className="flex justify-end gap-2 pt-2">
        <Boton variante="secundario" onClick={alCancelar} disabled={ocupado}>
          Cancelar
        </Boton>
        <Boton type="submit" cargando={ocupado} disabled={precioBs === null}>
          Guardar
        </Boton>
      </div>
    </form>
  );
}

/** Foto o portada del video, o un hueco si no tiene. */
function Miniatura({ servicio }: { servicio: ServicioAdmin }) {
  const m = servicio.media;
  const imagen = m ? (m.tipo === "foto" ? m.url : m.portadaUrl) : null;
  return (
    <span className="relative hidden size-11 shrink-0 overflow-hidden rounded-md border border-linea bg-papel min-[380px]:block" aria-hidden="true">
      {imagen && <img src={imagen} alt="" loading="lazy" className="size-full object-cover" />}
      {m?.tipo === "video" && (
        <span className="absolute right-0.5 bottom-0.5 rounded bg-black/60 px-1 text-[9px] font-semibold text-white">5s</span>
      )}
    </span>
  );
}
