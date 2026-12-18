import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { useBarberos, useCrearBarbero, useOrdenarBarberos } from "../../core/consultas/barberos";
import { moverEnLista } from "../../core/utilidades/listas";
import { useRutaBarberia } from "../../core/utilidades/ruta-barberia";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { BotonesOrden } from "../../ui/componentes/BotonesOrden";
import { Campo } from "../../ui/componentes/Campo";
import { Dialogo } from "../../ui/componentes/Dialogo";
import { Cargando, ErrorCarga, Vacio } from "../../ui/componentes/Estados";
import { Foto } from "../../ui/componentes/Foto";
import { Insignia } from "../../ui/componentes/Insignia";
import { useBarberiaActual } from "./MarcoBarberia";

export function PestanaBarberos() {
  const b = useBarberiaActual();
  const { data, isPending, error, refetch } = useBarberos(b.id);
  const ordenar = useOrdenarBarberos(b.id);
  const raiz = useRutaBarberia(b.id);
  const [creando, setCreando] = useState(false);

  if (isPending) return <Cargando />;
  if (error) return <ErrorCarga error={error} alReintentar={() => void refetch()} />;

  const nuevo = (
    <Boton onClick={() => setCreando(true)} pequeno={data.length > 0}>
      Agregar barbero
    </Boton>
  );

  return (
    <>
      {data.length === 0 ? (
        <Vacio titulo="Sin barberos" accion={nuevo}>
          Agrega a cada barbero con su foto, los servicios que hace y su horario.
        </Vacio>
      ) : (
        <div className="overflow-hidden rounded-xl border border-linea bg-tarjeta">
          <div className="flex items-center justify-between gap-3 border-b border-linea px-4 py-3 sm:px-5">
            <p className="text-xs text-tinta-tenue">Abre la ficha de un barbero para darle acceso al panel.</p>
            {nuevo}
          </div>
          <ul>
            {data.map((barbero, i) => (
              <li key={barbero.id} className={`flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-linea px-4 py-3 sm:flex-nowrap sm:px-5 last:border-0 ${barbero.activo ? "" : "bg-papel/60"}`}>
                <BotonesOrden
                  indice={i}
                  total={data.length}
                  deshabilitado={ordenar.isPending}
                  alMover={(paso) => ordenar.mutate(moverEnLista(data, i, paso).map((x) => x.id), { onError: avisarError })}
                />
                <Foto url={barbero.fotoUrl} nombre={barbero.nombre} tamano={44} />
                <Link to={`${raiz}/barberos/${barbero.id}`} className="min-w-0 flex-1 hover:text-acento">
                  <span className="block font-semibold">{barbero.nombre}</span>
                  <span className="block truncate text-xs text-tinta-tenue">{barbero.especialidad ?? "Sin especialidad"}</span>
                </Link>
                <div className="flex flex-wrap justify-end gap-1.5">
                  {!barbero.activo && <Insignia>Desactivado</Insignia>}
                  {barbero.activo && !barbero.tieneHorario && <Insignia tono="alerta">Sin horario: no aparece</Insignia>}
                  {barbero.activo && barbero.servicioIds.length === 0 && <Insignia tono="alerta">Sin servicios</Insignia>}
                  {!barbero.fotoUrl && <Insignia>Sin foto</Insignia>}
                </div>
                <span className="hidden w-24 text-right text-xs text-tinta-tenue tabular-nums sm:block">{barbero.reservasProximas} citas</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <DialogoNuevoBarbero barberiaId={b.id} abierto={creando} alCerrar={() => setCreando(false)} />
    </>
  );
}

function DialogoNuevoBarbero({ barberiaId, abierto, alCerrar }: { barberiaId: string; abierto: boolean; alCerrar: () => void }) {
  const crear = useCrearBarbero(barberiaId);
  const navegar = useNavigate();
  const raiz = useRutaBarberia(barberiaId);
  const [nombre, setNombre] = useState("");
  const [especialidad, setEspecialidad] = useState("");

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    crear.mutate(
      { nombre: nombre.trim(), especialidad: especialidad.trim() || null },
      {
        onSuccess: (nuevo) => {
          avisar(`${nuevo.nombre} agregado. Sube su foto y carga su horario.`);
          setNombre("");
          setEspecialidad("");
          alCerrar();
          navegar(`${raiz}/barberos/${nuevo.id}`);
        },
        onError: avisarError,
      },
    );
  };

  return (
    <Dialogo abierto={abierto} alCerrar={alCerrar} titulo="Nuevo barbero">
      <form onSubmit={enviar} className="flex flex-col gap-4">
        <Campo etiqueta="Nombre" required minLength={2} maxLength={40} autoFocus value={nombre} onChange={(e) => setNombre(e.target.value)} />
        <Campo
          etiqueta="Especialidad"
          maxLength={60}
          value={especialidad}
          onChange={(e) => setEspecialidad(e.target.value)}
          placeholder="Ej. Degradados"
          ayuda="Se muestra debajo del nombre en la web."
        />
        <p className="text-xs text-tinta-tenue">Hará todos los servicios activos; puedes cambiarlo después.</p>
        <div className="flex justify-end gap-2">
          <Boton variante="secundario" onClick={alCerrar} disabled={crear.isPending}>
            Cancelar
          </Boton>
          <Boton type="submit" cargando={crear.isPending}>
            Crear
          </Boton>
        </div>
      </form>
    </Dialogo>
  );
}
