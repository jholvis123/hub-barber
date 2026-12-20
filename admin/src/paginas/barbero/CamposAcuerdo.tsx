import type { AcuerdoPagoDatos, ModalidadPago, ReglasBarberia, ServicioAdmin } from "@bar/shared";
import { centavosAEntrada } from "../../core/utilidades/barberia";
import { entradaACentavos } from "../../core/utilidades/dinero";
import { Opciones } from "../../ui/componentes/Opciones";

export const MODALIDADES: { id: ModalidadPago; texto: string; detalle: string }[] = [
  { id: "sueldo", texto: "Sueldo fijo", detalle: "Un monto fijo por periodo, sin comisión." },
  { id: "comisionFija", texto: "Comisión fija", detalle: "El mismo % en todos los servicios." },
  { id: "comisionServicio", texto: "Por servicio", detalle: "Cobra el % que tiene cada servicio. Puedes ajustar alguno solo para él." },
  { id: "mixta", texto: "Mixta", detalle: "Un sueldo base más comisión." },
];
export const PERIODOS = { semanal: "por semana", quincenal: "por quincena", mensual: "por mes" } as const;

/** Lo que se está escribiendo. En `porcentajes` solo están las excepciones de este barbero. */
export interface BorradorAcuerdo {
  modalidad: ModalidadPago;
  sueldo: string;
  porcentaje: string;
  porcentajes: Record<string, string>;
}

export function borradorDe(base: AcuerdoPagoDatos | null, modalidadInicial: ModalidadPago = "comisionFija"): BorradorAcuerdo {
  return {
    modalidad: base?.modalidad ?? modalidadInicial,
    sueldo: base?.sueldoCentavos ? centavosAEntrada(base.sueldoCentavos) : "",
    porcentaje: base?.porcentaje ? String(base.porcentaje) : "",
    porcentajes: Object.fromEntries(Object.entries(base?.porcentajes ?? {}).map(([id, p]) => [id, String(p)])),
  };
}

const pctValido = (t: string) => /^\d{1,3}$/.test(t) && Number(t) <= 100;

/** El acuerdo listo para enviar, o null si falta algo. */
export function datosDe(b: BorradorAcuerdo): AcuerdoPagoDatos | null {
  const conSueldo = b.modalidad === "sueldo" || b.modalidad === "mixta";
  const conPorcentaje = b.modalidad === "comisionFija" || b.modalidad === "mixta";
  const sueldo = entradaACentavos(b.sueldo);
  const porcentaje = Number(b.porcentaje);
  if (conSueldo && (sueldo === null || sueldo <= 0)) return null;
  if (conPorcentaje && !(Number.isInteger(porcentaje) && porcentaje >= 1 && porcentaje <= 100)) return null;
  const porcentajes: Record<string, number> = {};
  if (b.modalidad === "comisionServicio") {
    for (const [id, t] of Object.entries(b.porcentajes)) {
      if (!pctValido(t)) return null;
      porcentajes[id] = Number(t);
    }
  }
  return { modalidad: b.modalidad, sueldoCentavos: conSueldo ? sueldo ?? 0 : 0, porcentaje: conPorcentaje ? porcentaje : 0, porcentajes };
}

interface Props {
  borrador: BorradorAcuerdo;
  alCambiar: (b: BorradorAcuerdo) => void;
  reglas: ReglasBarberia;
  servicios: ServicioAdmin[];
  moneda: string;
  deshabilitado?: boolean;
}

/** Forma de pago, sueldo o % y, si es por servicio, el % de cada servicio con sus ajustes. */
export function CamposAcuerdo({ borrador: b, alCambiar, reglas, servicios, moneda, deshabilitado }: Props) {
  const permitidas = MODALIDADES.filter((m) => reglas.pagos.modalidades[m.id] || m.id === b.modalidad);
  const conSueldo = b.modalidad === "sueldo" || b.modalidad === "mixta";
  const conPorcentaje = b.modalidad === "comisionFija" || b.modalidad === "mixta";
  const activos = servicios.filter((s) => s.activo);
  const sinPorcentaje = activos.filter((s) => s.comisionPorcentaje === null && b.porcentajes[s.id] === undefined);

  const ajustar = (id: string, valor: string | undefined) => {
    const porcentajes = { ...b.porcentajes };
    if (valor === undefined) delete porcentajes[id];
    else porcentajes[id] = valor;
    alCambiar({ ...b, porcentajes });
  };

  return (
    <div className="flex flex-col gap-4">
      <Opciones<ModalidadPago>
        etiqueta="Forma de pago"
        valor={b.modalidad}
        alCambiar={(modalidad) => alCambiar({ ...b, modalidad })}
        opciones={permitidas.map((m) => ({ valor: m.id, texto: m.texto }))}
        deshabilitado={deshabilitado}
      />
      <p className="-mt-2 text-xs text-tinta-tenue">{MODALIDADES.find((m) => m.id === b.modalidad)?.detalle}</p>

      {(conSueldo || conPorcentaje) && (
        <div className="flex flex-wrap gap-3">
          {conSueldo && (
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-tinta-suave">Sueldo {PERIODOS[reglas.pagos.periodo]} ({moneda})</span>
              <input inputMode="decimal" value={b.sueldo} onChange={(e) => alCambiar({ ...b, sueldo: e.target.value })} className="min-h-11 w-40 rounded-lg border border-linea bg-papel px-3 tabular-nums" />
            </label>
          )}
          {conPorcentaje && (
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-tinta-suave">Comisión (%)</span>
              <input inputMode="numeric" value={b.porcentaje} onChange={(e) => alCambiar({ ...b, porcentaje: e.target.value })} className="min-h-11 w-28 rounded-lg border border-linea bg-papel px-3 tabular-nums" />
            </label>
          )}
        </div>
      )}

      {b.modalidad === "comisionServicio" && (
        <div className="flex flex-col gap-2">
          {activos.length === 0 && <p className="text-sm text-tinta-suave">Aún no hay servicios. El % se pone al crear cada servicio.</p>}
          <ul className="grid gap-2 sm:grid-cols-2">
            {activos.map((s) => {
              const ajuste = b.porcentajes[s.id];
              return (
                <li key={s.id} className="flex min-h-14 items-center gap-3 rounded-lg border border-linea px-3 py-2">
                  <span className="min-w-0 flex-1 text-sm">
                    {s.nombre}
                    <span className="block text-xs text-tinta-tenue">
                      {s.precioTexto} ·{" "}
                      {s.comisionPorcentaje === null ? <span className="text-peligro">el servicio no tiene %</span> : `${s.comisionPorcentaje} % de la barbería`}
                    </span>
                  </span>
                  {ajuste === undefined ? (
                    <button type="button" onClick={() => ajustar(s.id, String(s.comisionPorcentaje ?? ""))} className="shrink-0 text-xs font-semibold text-acento hover:underline disabled:opacity-50" disabled={deshabilitado}>
                      Ajustar para él
                    </button>
                  ) : (
                    <span className="flex shrink-0 items-center gap-1.5">
                      <input
                        inputMode="numeric"
                        aria-label={`Comisión de ${s.nombre} solo para este barbero, en %`}
                        value={ajuste}
                        autoFocus
                        onChange={(e) => ajustar(s.id, e.target.value)}
                        className={`min-h-10 w-16 rounded-lg border bg-papel px-2 text-right tabular-nums ${pctValido(ajuste) ? "border-acento" : "border-peligro"}`}
                      />
                      <span className="text-sm text-tinta-suave">%</span>
                      <button type="button" onClick={() => ajustar(s.id, undefined)} aria-label={`Quitar el ajuste de ${s.nombre}`} className="px-1 text-tinta-tenue hover:text-peligro">
                        ✕
                      </button>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
          {sinPorcentaje.length > 0 && (
            <p className="text-xs text-peligro">
              {sinPorcentaje.map((s) => s.nombre).join(", ")} no {sinPorcentaje.length === 1 ? "tiene" : "tienen"} % todavía: cobra 0 % ahí hasta que se lo pongas en Servicios o lo ajustes aquí.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
