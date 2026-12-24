import type { ServicioAdmin } from "@bar/shared";
import { useState, type FormEvent } from "react";
import { type CambioMedia, useActualizarServicio, useCrearServicio, useEliminarServicio, useMediaServicio, useOrdenarServicios, useServicios } from "../../core/consultas/servicios";
import { useReglas } from "../../core/consultas/reglas";
import { useSesion } from "../../core/consultas/use-sesion";
import { centavosAEntrada, entradaAPrecio } from "../../core/utilidades/barberia";
import { formatearDinero } from "../../core/utilidades/dinero";
import { moverEnLista } from "../../core/utilidades/listas";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { AreaTexto, Campo } from "../../ui/componentes/Campo";
import { ConfirmarAccion } from "../../ui/componentes/ConfirmarAccion";
import { Dialogo } from "../../ui/componentes/Dialogo";
import { BotonEliminar, avisoEliminacion } from "../../ui/componentes/BotonEliminar";
import { Cargando, ErrorCarga, Vacio } from "../../ui/componentes/Estados";
import { Insignia } from "../../ui/componentes/Insignia";
import { Interruptor } from "../../ui/componentes/Interruptor";
import { BotonesOrden } from "../../ui/componentes/BotonesOrden";
import { useBarberiaActual } from "./MarcoBarberia";
import { SelectorMedia } from "./SelectorMedia";

export function PestanaServicios() {
  const b = useBarberiaActual();
  const { data, isPending, error, refetch } = useServicios(b.id);
  // Solo se marca el % que falta si la barbería paga "por servicio".
  const porServicio = useReglas(b.id).data?.pagos.modalidades.comisionServicio ?? false;
  const actualizar = useActualizarServicio(b.id);
  const ordenar = useOrdenarServicios(b.id);
  const eliminar = useEliminarServicio(b.id);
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
                    {s.activo && porServicio && s.comisionPorcentaje === null && <Insignia tono="alerta">Falta %</Insignia>}
                  </p>
                  {s.descripcion && <p className="truncate text-xs text-tinta-tenue">{s.descripcion}</p>}
                  <p className="text-xs text-tinta-suave tabular-nums sm:hidden">
                    {s.duracionMin} min · <span className="font-semibold">{s.precioTexto}</span>
                    {s.comisionPorcentaje !== null && ` · ${s.comisionPorcentaje} % barbero`}
                  </p>
                </div>
                <span className="hidden w-20 text-right text-sm tabular-nums sm:block">{s.duracionMin} min</span>
                <span className="hidden w-24 text-right text-sm font-semibold tabular-nums sm:block">{s.precioTexto}</span>
                <span className="hidden w-20 text-right text-sm tabular-nums text-tinta-suave sm:block" title="Comisión del barbero">
                  {s.comisionPorcentaje === null ? "—" : `${s.comisionPorcentaje} %`}
                </span>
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
                <ConfirmarAccion titulo={`Eliminar ${s.nombre}`} textoConfirmar="Eliminar servicio" peligro
                  mensaje="Desaparece del panel, de la web y del bot. Si ya tiene citas, esas citas y sus cobros se conservan; las citas próximas siguen en pie."
                  alConfirmar={() => eliminar.mutateAsync(s.id).then((r) => avisar(avisoEliminacion(s.nombre, r.resultado)), avisarError)}>
                  {(abrir) => <BotonEliminar etiqueta={`Eliminar ${s.nombre}`} onClick={abrir} disabled={eliminar.isPending} />}
                </ConfirmarAccion>
              </li>
            ))}
          </ul>
        </div>
      )}
      <DialogoServicio barberiaId={b.id} moneda={b.moneda} servicio={editando} alCerrar={() => setEditando(null)} />
    </>
  );
}

function DialogoServicio({ barberiaId, moneda, servicio, alCerrar }: { barberiaId: string; moneda: string; servicio: ServicioAdmin | "nuevo" | null; alCerrar: () => void }) {
  const crear = useCrearServicio(barberiaId);
  const actualizar = useActualizarServicio(barberiaId);
  const existente = servicio && servicio !== "nuevo" ? servicio : null;
  const media = useMediaServicio(barberiaId);
  const ocupado = crear.isPending || actualizar.isPending || media.isPending;
  const reglas = useReglas(barberiaId).data;
  const rol = useSesion().data?.rol;
  // Poner el % es parte del pago al equipo: mismo permiso que los acuerdos.
  const puedeComision = rol === "SUPERADMIN" || (rol === "DUENO" && reglas?.permisos.cambiarAcuerdos.DUENO !== false);
  const comisionObligatoria = reglas?.pagos.modalidades.comisionServicio ?? false;

  return (
    <Dialogo abierto={servicio !== null} alCerrar={alCerrar} titulo={existente ? `Editar ${existente.nombre}` : "Nuevo servicio"}>
      {servicio !== null && (
        <FormularioServicio
          key={existente?.id ?? "nuevo"}
          existente={existente}
          ocupado={ocupado}
          moneda={moneda}
          puedeComision={puedeComision}
          comisionObligatoria={comisionObligatoria}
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
  comisionPorcentaje?: number | null;
  asignarATodos?: boolean;
}

function FormularioServicio({
  existente,
  ocupado,
  moneda,
  puedeComision,
  comisionObligatoria,
  alCancelar,
  alGuardar,
}: {
  existente: ServicioAdmin | null;
  ocupado: boolean;
  moneda: string;
  puedeComision: boolean;
  comisionObligatoria: boolean;
  alCancelar: () => void;
  alGuardar: (d: DatosFormulario, cambio: CambioMedia) => void;
}) {
  const [nombre, setNombre] = useState(existente?.nombre ?? "");
  const [descripcion, setDescripcion] = useState(existente?.descripcion ?? "");
  const [precio, setPrecio] = useState(existente ? centavosAEntrada(existente.precioCentavos) : "");
  const [duracion, setDuracion] = useState(String(existente?.duracionMin ?? 30));
  const [comision, setComision] = useState(existente?.comisionPorcentaje == null ? "" : String(existente.comisionPorcentaje));
  const [asignarATodos, setAsignarATodos] = useState(true);
  const [cambioMedia, setCambioMedia] = useState<CambioMedia>(null);
  const precioBs = entradaAPrecio(precio);
  const errorPrecio = precio && precioBs === null ? "Usa un número, con hasta 2 decimales (ej. 45 o 35,50)" : null;
  const comisionNum = comision.trim() === "" ? null : /^\d{1,3}$/.test(comision.trim()) && Number(comision) <= 100 ? Number(comision) : NaN;
  const errorComision = Number.isNaN(comisionNum) ? "Un número entero de 0 a 100" : null;
  const faltaComision = puedeComision && comisionObligatoria && comisionNum === null;
  const ejemplo =
    precioBs !== null && typeof comisionNum === "number" && !Number.isNaN(comisionNum)
      ? `${formatearDinero(Math.round(precioBs * 100), moneda)} · ${comisionNum} % → ${formatearDinero(Math.round(precioBs * comisionNum), moneda)} para el barbero`
      : "Lo cobran los barberos que se pagan “por servicio”. Puedes ajustarlo para alguno en su ficha.";
  const comisionCambio = existente ? comisionNum !== existente.comisionPorcentaje : comisionNum !== null;

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    if (precioBs === null || errorComision || faltaComision) return;
    alGuardar({
      nombre: nombre.trim(),
      descripcion: descripcion.trim() || null,
      precio: precioBs,
      duracionMin: Number(duracion),
      ...(puedeComision && comisionCambio ? { comisionPorcentaje: comisionNum } : {}),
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
      {puedeComision ? (
        <Campo
          etiqueta="Comisión del barbero (%)"
          required={comisionObligatoria}
          inputMode="numeric"
          placeholder="Ej. 40"
          value={comision}
          onChange={(e) => setComision(e.target.value)}
          error={errorComision}
          ayuda={ejemplo}
        />
      ) : (
        <p className="text-sm text-tinta-suave">
          Comisión del barbero: {existente?.comisionPorcentaje == null ? "sin definir" : `${existente.comisionPorcentaje} %`}. Tu rol no puede cambiarla.
        </p>
      )}
      <SelectorMedia actual={existente?.media ?? null} cambio={cambioMedia} alCambiar={setCambioMedia} />
      {!existente && (
        <Interruptor activo={asignarATodos} alCambiar={setAsignarATodos} etiqueta="Lo hacen todos los barberos" descripcion="Si no, asígnalo luego a cada barbero." />
      )}
      <div className="flex justify-end gap-2 pt-2">
        <Boton variante="secundario" onClick={alCancelar} disabled={ocupado}>
          Cancelar
        </Boton>
        <Boton type="submit" cargando={ocupado} disabled={precioBs === null || !!errorComision || faltaComision}>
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
