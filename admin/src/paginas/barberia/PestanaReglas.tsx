import type { AccionEquipo, BaseComision, ModalidadPago, PeriodoPago, ReglasBarberia, RolEquipo } from "@bar/shared";
import { useEffect, useState, type ReactNode } from "react";
import { useGuardarReglas, useReglas } from "../../core/consultas/reglas";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { Cargando, ErrorCarga } from "../../ui/componentes/Estados";
import { Interruptor } from "../../ui/componentes/Interruptor";
import { Tarjeta } from "../../ui/componentes/Tarjeta";
import { useBarberiaActual } from "./MarcoBarberia";
import { SeccionAdelantoQr } from "../adelantos/SeccionAdelantoQr";

const MODALIDADES: { id: ModalidadPago; texto: string; detalle: string }[] = [
  { id: "sueldo", texto: "Sueldo fijo", detalle: "Monto fijo por periodo, sin importar los cortes." },
  { id: "comisionFija", texto: "Comisión fija", detalle: "Mismo porcentaje en todos los servicios." },
  { id: "comisionServicio", texto: "Comisión por servicio", detalle: "Cada servicio con su propio porcentaje." },
  { id: "mixta", texto: "Mixta", detalle: "Un sueldo base más comisión." },
];

const BASES: { id: BaseComision; texto: string; detalle: string }[] = [
  { id: "cobrado", texto: "Lo cobrado", detalle: "Si hubo descuento, el barbero también lo absorbe." },
  { id: "precioNormal", texto: "Precio normal", detalle: "El descuento lo asume la barbería." },
  { id: "segunQuien", texto: "Según quién descuenta", detalle: "Lo absorbe quien hizo el descuento." },
];

const PERIODOS: { id: PeriodoPago; texto: string }[] = [
  { id: "semanal", texto: "Semanal" },
  { id: "quincenal", texto: "Quincenal" },
  { id: "mensual", texto: "Mensual" },
];

const ACCIONES: { id: AccionEquipo; texto: string }[] = [
  { id: "cerrarCita", texto: "Cerrar citas (atendida / no vino)" },
  { id: "aplicarDescuento", texto: "Aplicar descuentos" },
  { id: "registrarDevolucion", texto: "Registrar devoluciones" },
  { id: "verGananciasPropias", texto: "Ver sus propias ganancias" },
  { id: "verGananciasTodos", texto: "Ver ganancias de todos" },
  { id: "cambiarAcuerdos", texto: "Cambiar acuerdos de pago" },
  { id: "verClientes", texto: "Ver clientes" },
];

const ROLES: { id: RolEquipo; texto: string }[] = [
  { id: "DUENO", texto: "Dueño" },
  { id: "CAJERO", texto: "Cajero" },
  { id: "BARBERO", texto: "Barbero" },
];

/** Superadmin: cómo paga, quién puede qué y la tarjeta de sellos de esta barbería. */
export function PestanaReglas() {
  const b = useBarberiaActual();
  const consulta = useReglas(b.id);
  const guardar = useGuardarReglas(b.id);
  const [r, setR] = useState<ReglasBarberia | null>(null);
  useEffect(() => { if (consulta.data) setR(consulta.data); }, [consulta.data]);

  if (consulta.isPending) return <Cargando />;
  if (consulta.error) return <ErrorCarga error={consulta.error} alReintentar={() => void consulta.refetch()} />;
  if (!r) return <Cargando />;

  const sinModalidad = !Object.values(r.pagos.modalidades).some(Boolean);
  const premioMal = r.fidelidad.premio.trim().length < 3 || r.fidelidad.premio.length > 60;
  const cambiado = JSON.stringify(r) !== JSON.stringify(consulta.data);
  const pagos = (p: Partial<ReglasBarberia["pagos"]>) => setR({ ...r, pagos: { ...r.pagos, ...p } });
  const fidelidad = (f: Partial<ReglasBarberia["fidelidad"]>) => setR({ ...r, fidelidad: { ...r.fidelidad, ...f } });

  const enviar = () =>
    guardar.mutate(r, { onSuccess: () => avisar("Reglas guardadas. Se aplican desde ahora."), onError: avisarError });

  return (
    <div className="flex flex-col gap-6">
      <SeccionAdelantoQr barberiaId={b.id} />
      <Tarjeta titulo="Pagos al equipo" descripcion="Qué formas de pago puede usar el dueño al acordar con cada barbero.">
        <div className="flex flex-col gap-5">
          <div className="grid gap-3 sm:grid-cols-2">
            {MODALIDADES.map((m) => (
              <Interruptor
                key={m.id}
                activo={r.pagos.modalidades[m.id]}
                etiqueta={m.texto}
                descripcion={m.detalle}
                alCambiar={(v) => pagos({ modalidades: { ...r.pagos.modalidades, [m.id]: v } })}
              />
            ))}
          </div>
          {sinModalidad && <p className="text-sm text-peligro">Deja al menos una forma de pago activa.</p>}

          <Grupo titulo="La comisión se calcula sobre">
            <div role="radiogroup" aria-label="Base de la comisión" className="grid gap-2 sm:grid-cols-3">
              {BASES.map((base, i) => (
                <button
                  key={base.id}
                  type="button"
                  role="radio"
                  aria-checked={r.pagos.baseComision === base.id}
                  onClick={() => pagos({ baseComision: base.id })}
                  className={`flex flex-col items-start gap-1 rounded-xl border p-3 text-left ${
                    r.pagos.baseComision === base.id ? "border-acento ring-1 ring-acento" : "border-linea hover:border-tinta/40"
                  }`}
                >
                  <span className="text-sm font-semibold"><span className="text-tinta-tenue">{"ABC"[i]}.</span> {base.texto}</span>
                  <span className="text-xs text-tinta-tenue">{base.detalle}</span>
                </button>
              ))}
            </div>
          </Grupo>

          <Grupo titulo="Periodo de pago">
            <Segmentos opciones={PERIODOS} valor={r.pagos.periodo} alCambiar={(periodo) => pagos({ periodo })} etiqueta="Periodo de pago" />
          </Grupo>

          <div className="flex flex-col gap-3 border-t border-linea pt-4">
            <Interruptor activo={r.pagos.sueldoProporcional} alCambiar={(v) => pagos({ sueldoProporcional: v })} etiqueta="Sueldo proporcional" descripcion="Si entra o sale a mitad de periodo, se paga solo lo trabajado." />
            <Interruptor activo={r.pagos.descontarFaltas} alCambiar={(v) => pagos({ descontarFaltas: v })} etiqueta="Descontar faltas" descripcion="Los días sin venir se restan del sueldo fijo." />
            <Interruptor activo={r.pagos.cambiosMitadPeriodo} alCambiar={(v) => pagos({ cambiosMitadPeriodo: v })} etiqueta="Permitir cambios a mitad de periodo" descripcion="Si no, un acuerdo nuevo empieza en el siguiente periodo." />
          </div>
        </div>
      </Tarjeta>

      <Tarjeta titulo="Permisos" descripcion="Qué puede hacer cada rol en esta barbería. Por ahora se aplica a cerrar citas; el resto llega con el cobro y los pagos." sinRelleno>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[30rem] text-sm">
            <thead>
              <tr className="border-b border-linea text-left text-xs text-tinta-suave">
                <th scope="col" className="px-5 py-3 font-semibold">Acción</th>
                {ROLES.map((rol) => <th key={rol.id} scope="col" className="w-24 px-3 py-3 text-center font-semibold">{rol.texto}</th>)}
              </tr>
            </thead>
            <tbody>
              {ACCIONES.map((a) => (
                <tr key={a.id} className="border-b border-linea last:border-0">
                  <th scope="row" className="px-5 py-3 text-left font-medium">{a.texto}</th>
                  {ROLES.map((rol) => (
                    <td key={rol.id} className="px-3 py-3 text-center">
                      <input
                        type="checkbox"
                        aria-label={`${rol.texto}: ${a.texto}`}
                        checked={r.permisos[a.id][rol.id]}
                        onChange={(e) => setR({ ...r, permisos: { ...r.permisos, [a.id]: { ...r.permisos[a.id], [rol.id]: e.target.checked } } })}
                        className="size-5 cursor-pointer accent-[var(--color-acento)]"
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Tarjeta>

      <Tarjeta titulo="Tarjeta de sellos" descripcion="Cada visita atendida suma un sello; al completar la tarjeta el cliente gana su premio.">
        <div className="flex flex-col gap-4">
          <Interruptor activo={r.fidelidad.activa} alCambiar={(v) => fidelidad({ activa: v })} etiqueta="Tarjeta activa" />
          <fieldset disabled={!r.fidelidad.activa} className="flex flex-col gap-4 disabled:opacity-50">
            <Grupo titulo="Sellos para el premio">
              <div className="flex items-center gap-3">
                <Boton variante="secundario" pequeno aria-label="Un sello menos" disabled={r.fidelidad.sellosMeta <= 3} onClick={() => fidelidad({ sellosMeta: r.fidelidad.sellosMeta - 1 })}>−</Boton>
                <span className="w-8 text-center font-editorial text-2xl tabular-nums" aria-live="polite">{r.fidelidad.sellosMeta}</span>
                <Boton variante="secundario" pequeno aria-label="Un sello más" disabled={r.fidelidad.sellosMeta >= 12} onClick={() => fidelidad({ sellosMeta: r.fidelidad.sellosMeta + 1 })}>+</Boton>
                <span className="text-xs text-tinta-tenue">Entre 3 y 12</span>
              </div>
            </Grupo>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-tinta-suave">Premio</span>
              <input
                value={r.fidelidad.premio}
                maxLength={60}
                onChange={(e) => fidelidad({ premio: e.target.value })}
                className="min-h-11 rounded-lg border border-linea bg-tarjeta px-3 text-sm"
              />
              {premioMal && <span className="text-xs text-peligro">Escribe el premio (3 a 60 caracteres).</span>}
            </label>
            <Interruptor activo={r.fidelidad.enviarWhatsapp} alCambiar={(v) => fidelidad({ enviarWhatsapp: v })} etiqueta="Avisar por WhatsApp" descripcion="Tras cada visita se envía cuántos sellos lleva." />
            <Interruptor activo={r.fidelidad.sellosVencen} alCambiar={(v) => fidelidad({ sellosVencen: v })} etiqueta="Los sellos vencen" descripcion="Si pasan 6 meses sin volver, la tarjeta empieza de cero." />
          </fieldset>
        </div>
      </Tarjeta>

      <div className="sticky bottom-4 flex justify-end gap-2">
        {cambiado && <Boton variante="secundario" onClick={() => setR(consulta.data)} disabled={guardar.isPending}>Descartar</Boton>}
        <Boton onClick={enviar} cargando={guardar.isPending} disabled={!cambiado || sinModalidad || premioMal}>Guardar reglas</Boton>
      </div>
    </div>
  );
}

function Grupo({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-xs font-semibold text-tinta-suave">{titulo}</span>
      {children}
    </div>
  );
}

function Segmentos<T extends string>({ opciones, valor, alCambiar, etiqueta }: { opciones: { id: T; texto: string }[]; valor: T; alCambiar: (v: T) => void; etiqueta: string }) {
  return (
    <div role="radiogroup" aria-label={etiqueta} className="inline-flex w-fit gap-1 rounded-xl bg-papel p-1">
      {opciones.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={valor === o.id}
          onClick={() => alCambiar(o.id)}
          className={`min-h-10 rounded-lg px-4 text-sm font-semibold ${valor === o.id ? "bg-tarjeta text-tinta shadow-sm ring-1 ring-linea" : "text-tinta-suave"}`}
        >
          {o.texto}
        </button>
      ))}
    </div>
  );
}
