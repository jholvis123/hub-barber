import type { BarberoAdmin } from "@bar/shared";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { rutaAccesoBarbero } from "../../core/api/acceso-barbero";
import { useActualizarBarbero, useBarberos, useCrearBarbero, useEliminarBarbero, useOrdenarBarberos } from "../../core/consultas/barberos";
import { useReglas } from "../../core/consultas/reglas";
import { useServicios } from "../../core/consultas/servicios";
import { moverEnLista } from "../../core/utilidades/listas";
import { useRutaBarberia } from "../../core/utilidades/ruta-barberia";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { BotonesOrden } from "../../ui/componentes/BotonesOrden";
import { Campo } from "../../ui/componentes/Campo";
import { ConfirmarAccion } from "../../ui/componentes/ConfirmarAccion";
import { BotonEliminar, avisoEliminacion } from "../../ui/componentes/BotonEliminar";
import { Dialogo } from "../../ui/componentes/Dialogo";
import { Encabezado } from "../../ui/componentes/Encabezado";
import { Cargando, ErrorCarga, Vacio } from "../../ui/componentes/Estados";
import { Foto } from "../../ui/componentes/Foto";
import { Insignia } from "../../ui/componentes/Insignia";
import { FormularioAcceso } from "../barbero/SeccionAccesoBarbero";
import { borradorDe, CamposAcuerdo, datosDe, MODALIDADES, type BorradorAcuerdo } from "../barbero/CamposAcuerdo";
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
                  {!barbero.tieneAcuerdo && <Insignia tono="alerta">Falta forma de pago</Insignia>}
                  {barbero.activo && !barbero.tieneHorario && <Insignia tono="alerta">Sin horario: no aparece</Insignia>}
                  {barbero.activo && barbero.servicioIds.length === 0 && <Insignia tono="alerta">Sin servicios</Insignia>}
                  {!barbero.fotoUrl && <Insignia>Sin foto</Insignia>}
                </div>
                <span className="hidden min-w-12 shrink-0 text-right text-xs text-tinta-tenue tabular-nums sm:block">{barbero.reservasProximas} citas</span>
                <AccionesBarbero barberiaId={b.id} barbero={barbero} />
              </li>
            ))}
          </ul>
        </div>
      )}
      {creando && <DialogoNuevoBarbero barberiaId={b.id} moneda={b.moneda} alCerrar={() => setCreando(false)} />}
    </>
  );
}

function AccionesBarbero({ barberiaId, barbero }: { barberiaId: string; barbero: BarberoAdmin }) {
  const actualizar = useActualizarBarbero(barberiaId, barbero.id);
  const eliminar = useEliminarBarbero(barberiaId, barbero.id);
  const ocupado = actualizar.isPending || eliminar.isPending;
  const cambiarEstado = (activo: boolean) =>
    actualizar.mutateAsync({ activo }).then(() => avisar(`${barbero.nombre}: ${activo ? "activado" : "desactivado"}.`), avisarError);

  return (
    <div className="ml-auto flex shrink-0 justify-end gap-2" role="group" aria-label={`Acciones de ${barbero.nombre}`}>
      {barbero.activo ? (
        <ConfirmarAccion titulo={`Desactivar a ${barbero.nombre}`} textoConfirmar="Desactivar" peligro
          mensaje={
            <>
              Dejará de aparecer en la web y no recibirá nuevas reservas.
              {barbero.reservasProximas > 0 && <strong className="mt-2 block text-tinta">
                Sus citas próximas ({barbero.reservasProximas}) siguen en pie.
              </strong>}
            </>
          }
          alConfirmar={() => cambiarEstado(false)}>
          {(abrir) => <Boton pequeno variante="secundario" onClick={abrir} disabled={ocupado}>Desactivar</Boton>}
        </ConfirmarAccion>
      ) : (
        <Boton pequeno variante="secundario" onClick={() => void cambiarEstado(true)} disabled={ocupado} cargando={actualizar.isPending}>
          Activar
        </Boton>
      )}
      <ConfirmarAccion titulo={`Eliminar a ${barbero.nombre}`} textoConfirmar="Eliminar barbero" peligro
        mensaje={barbero.reservasProximas > 0
          ? <>Tiene {barbero.reservasProximas === 1 ? "1 cita próxima" : `${barbero.reservasProximas} citas próximas`}. Pásalas a otro barbero o cancélalas antes de eliminarlo.</>
          : "Desaparece del panel y de la web, y pierde su acceso al panel. Si ya atendió citas o tiene pagos, ese historial se conserva."}
        alConfirmar={() => eliminar.mutateAsync().then((r) => avisar(avisoEliminacion(barbero.nombre, r.resultado)), avisarError)}>
        {(abrir) => <BotonEliminar etiqueta={`Eliminar a ${barbero.nombre}`} onClick={abrir} disabled={ocupado} />}
      </ConfirmarAccion>
    </div>
  );
}

type PasoAlta = "datos" | "pago" | "acceso";

function DialogoNuevoBarbero({ barberiaId, moneda, alCerrar }: { barberiaId: string; moneda: string; alCerrar: () => void }) {
  const crear = useCrearBarbero(barberiaId);
  const reglas = useReglas(barberiaId);
  const servicios = useServicios(barberiaId);
  const [paso, setPaso] = useState<PasoAlta>("datos");
  const [pago, setPago] = useState<BorradorAcuerdo | null>(null);
  const navegar = useNavigate();
  const raiz = useRutaBarberia(barberiaId);
  const [nombre, setNombre] = useState("");
  const [especialidad, setEspecialidad] = useState("");
  const [barberoCreado, setBarberoCreado] = useState<BarberoAdmin | null>(null);
  const tituloAcceso = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (barberoCreado) tituloAcceso.current?.focus();
  }, [barberoCreado]);

  // Por defecto, la primera forma de pago que la barbería tiene habilitada.
  useEffect(() => {
    if (pago || !reglas.data) return;
    const primera = MODALIDADES.find((m) => reglas.data.pagos.modalidades[m.id])?.id ?? "comisionFija";
    setPago(borradorDe(null, primera));
  }, [pago, reglas.data]);

  const acuerdo = pago ? datosDe(pago) : null;

  function seguir(e: FormEvent) {
    e.preventDefault();
    setPaso("pago");
  }

  function enviar(e: FormEvent) {
    e.preventDefault();
    if (crear.isPending || barberoCreado || !acuerdo) return;
    crear.mutate(
      { nombre: nombre.trim(), especialidad: especialidad.trim() || null, acuerdo },
      {
        onSuccess: (b) => {
          setBarberoCreado(b);
          setPaso("acceso");
        },
      },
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
        <li aria-current={paso === "datos" ? "step" : undefined} className="aria-[current=step]:font-semibold aria-[current=step]:text-tinta">
          1. Datos del barbero
        </li>
        <li aria-current={paso === "pago" ? "step" : undefined} className="aria-[current=step]:font-semibold aria-[current=step]:text-tinta">
          {barberoCreado ? "2. Ficha y pago guardados" : "2. Cómo se le paga"}
        </li>
        <li aria-current={paso === "acceso" ? "step" : undefined} className="aria-[current=step]:font-semibold aria-[current=step]:text-tinta">
          3. Acceso al panel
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
      ) : paso === "pago" ? (
        <form method="post" onSubmit={enviar} className="flex flex-col gap-4">
          <p className="-mt-1 text-sm text-tinta-suave">¿Cómo se le paga a {nombre.trim()}? La comisión de cada cita se calcula con esto al cobrarla.</p>
          {!pago || !reglas.data || !servicios.data ? (
            <Cargando />
          ) : (
            <CamposAcuerdo borrador={pago} alCambiar={setPago} reglas={reglas.data} servicios={servicios.data} moneda={moneda} />
          )}
          {crear.error && <p role="alert" className="text-sm text-peligro">{crear.error.message}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <Boton variante="secundario" onClick={() => setPaso("datos")} disabled={crear.isPending}>Atrás</Boton>
            <Boton type="submit" cargando={crear.isPending} disabled={!acuerdo}>Guardar y continuar</Boton>
          </div>
        </form>
      ) : (
        <form method="post" onSubmit={seguir} className="flex flex-col gap-4">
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
          <div className="flex flex-wrap justify-end gap-2">
            <Boton variante="secundario" onClick={alCerrar}>Cancelar</Boton>
            <Boton type="submit">Continuar</Boton>
          </div>
        </form>
      )}
    </Dialogo>
  );
}
