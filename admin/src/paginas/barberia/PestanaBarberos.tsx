import type { BarberoAdmin } from "@bar/shared";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { rutaAccesoBarbero } from "../../core/api/acceso-barbero";
import { useBarberos, useCrearBarbero, useOrdenarBarberos } from "../../core/consultas/barberos";
import { moverEnLista } from "../../core/utilidades/listas";
import { useRutaBarberia } from "../../core/utilidades/ruta-barberia";
import { avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { BotonesOrden } from "../../ui/componentes/BotonesOrden";
import { Campo } from "../../ui/componentes/Campo";
import { Dialogo } from "../../ui/componentes/Dialogo";
import { Encabezado } from "../../ui/componentes/Encabezado";
import { Cargando, ErrorCarga, Vacio } from "../../ui/componentes/Estados";
import { Foto } from "../../ui/componentes/Foto";
import { Insignia } from "../../ui/componentes/Insignia";
import { FormularioAcceso } from "../barbero/SeccionAccesoBarbero";
import { useBarberiaActual } from "./MarcoBarberia";

export function PestanaBarberos() {
  const b = useBarberiaActual();
  const { data, error, refetch } = useBarberos(b.id);
  const ordenar = useOrdenarBarberos(b.id);
  const raiz = useRutaBarberia(b.id);
  const [creando, setCreando] = useState(false);

  if (!data) return error ? <ErrorCarga error={error} alReintentar={() => void refetch()} /> : <Cargando />;

  const nuevo = (
    <Boton onClick={() => setCreando(true)} className="min-h-11 shrink-0 whitespace-nowrap">
      Agregar barbero
    </Boton>
  );

  return (
    <>
      <Encabezado nivel={raiz === "/mi" ? "h1" : "h2"} titulo="Equipo"
        subtitulo="Organiza a tus barberos y gestiona su acceso al panel." acciones={nuevo} />
      <Link to={`${raiz}/barberos/pagos`} className="panel-destacado mb-4 flex items-center justify-between gap-3 rounded-2xl px-5 py-4">
        <span>
          <span className="block font-bold">Pagos del equipo</span>
          <span className="block text-xs font-semibold opacity-85">Lo que lleva cada barbero, cierre del periodo y pagos</span>
        </span>
        <span aria-hidden="true" className="text-2xl">›</span>
      </Link>
      {data.length === 0 ? (
        <Vacio titulo="Sin barberos">
          Agrega un barbero y asígnale una cuenta para que pueda consultar sus citas.
        </Vacio>
      ) : (
        <div className="overflow-hidden rounded-xl border border-linea bg-tarjeta">
          <div className="flex items-center justify-between gap-3 border-b border-linea px-4 py-3 sm:px-5">
            <p className="text-sm font-semibold">{data.length} {data.length === 1 ? "barbero" : "barberos"}</p>
            <p className="text-xs text-tinta-suave">Abre una ficha para gestionar el acceso.</p>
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
                <Foto url={barbero.fotoUrl} nombre={barbero.nombre} tamano={44} diferida={i >= 4} />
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
      {creando && <DialogoNuevoBarbero barberiaId={b.id} alCerrar={() => setCreando(false)} />}
    </>
  );
}

function DialogoNuevoBarbero({ barberiaId, alCerrar }: { barberiaId: string; alCerrar: () => void }) {
  const crear = useCrearBarbero(barberiaId);
  const navegar = useNavigate();
  const raiz = useRutaBarberia(barberiaId);
  const [nombre, setNombre] = useState("");
  const [especialidad, setEspecialidad] = useState("");
  const [barberoCreado, setBarberoCreado] = useState<BarberoAdmin | null>(null);
  const tituloAcceso = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (barberoCreado) tituloAcceso.current?.focus();
  }, [barberoCreado]);

  function enviar(e: FormEvent) {
    e.preventDefault();
    if (crear.isPending || barberoCreado) return;
    crear.mutate(
      { nombre: nombre.trim(), especialidad: especialidad.trim() || null },
      { onSuccess: setBarberoCreado },
    );
  }

  function abrirFicha() {
    if (!barberoCreado) return;
    alCerrar();
    navegar(`${raiz}/barberos/${barberoCreado.id}`);
  }

  return (
    <Dialogo abierto alCerrar={alCerrar} titulo="Agregar barbero">
      <ol aria-label="Pasos del alta" className="mb-5 flex flex-wrap gap-x-4 gap-y-1 border-b border-linea pb-3 text-xs text-tinta-suave">
        <li aria-current={barberoCreado ? undefined : "step"} className="aria-[current=step]:font-semibold aria-[current=step]:text-tinta">
          {barberoCreado ? "1. Ficha creada" : "1. Datos del barbero"}
        </li>
        <li aria-current={barberoCreado ? "step" : undefined} className="aria-[current=step]:font-semibold aria-[current=step]:text-tinta">
          2. Acceso al panel
        </li>
      </ol>
      {barberoCreado ? (
        <>
          <div className="mb-4">
            <h3 ref={tituloAcceso} tabIndex={-1} className="break-words text-sm font-semibold">Configura el acceso de {barberoCreado.nombre}</h3>
            <p className="mt-1 text-sm text-tinta-suave">Con este correo y contraseña podrá entrar al panel y ver sus propias citas.</p>
          </div>
          <FormularioAcceso ruta={rutaAccesoBarbero(barberiaId, barberoCreado.id)} alCerrar={abrirFicha} textoCancelar="Configurar después" />
        </>
      ) : (
        <form method="post" onSubmit={enviar} className="flex flex-col gap-4">
          <Campo etiqueta="Nombre" name="nombre" required minLength={2} maxLength={40} autoFocus value={nombre} onChange={(e) => setNombre(e.target.value)} />
          <Campo
            etiqueta="Especialidad"
            name="especialidad"
            maxLength={60}
            value={especialidad}
            onChange={(e) => setEspecialidad(e.target.value)}
            placeholder="Ej. Degradados"
            ayuda="Se muestra debajo del nombre en la web."
          />
          {crear.error && <p role="alert" className="text-sm text-peligro">{crear.error.message}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <Boton variante="secundario" onClick={alCerrar} disabled={crear.isPending}>Cancelar</Boton>
            <Boton type="submit" cargando={crear.isPending}>Guardar ficha y continuar</Boton>
          </div>
        </form>
      )}
    </Dialogo>
  );
}
