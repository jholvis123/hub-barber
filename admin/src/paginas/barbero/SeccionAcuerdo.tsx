import type { AcuerdoPagoDatos, ModalidadPago } from "@bar/shared";
import { useEffect, useState } from "react";
import { useAcuerdo, useGuardarAcuerdo } from "../../core/consultas/acuerdos";
import { useReglas } from "../../core/consultas/reglas";
import { useServicios } from "../../core/consultas/servicios";
import { useSesion } from "../../core/consultas/use-sesion";
import { centavosAEntrada } from "../../core/utilidades/barberia";
import { entradaACentavos, formatearDinero } from "../../core/utilidades/dinero";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { Cargando, ErrorCarga } from "../../ui/componentes/Estados";
import { Opciones } from "../../ui/componentes/Opciones";
import { Tarjeta } from "../../ui/componentes/Tarjeta";

const MODALIDADES: { id: ModalidadPago; texto: string; detalle: string }[] = [
  { id: "sueldo", texto: "Sueldo fijo", detalle: "Un monto fijo por periodo, sin comisión." },
  { id: "comisionFija", texto: "Comisión fija", detalle: "El mismo % en todos los servicios." },
  { id: "comisionServicio", texto: "Por servicio", detalle: "Un % distinto para cada servicio." },
  { id: "mixta", texto: "Mixta", detalle: "Un sueldo base más comisión." },
];
const PERIODOS = { semanal: "por semana", quincenal: "por quincena", mensual: "por mes" } as const;

interface Borrador {
  modalidad: ModalidadPago;
  sueldo: string;
  porcentaje: string;
  porcentajes: Record<string, string>;
}

const fecha = new Intl.DateTimeFormat("es-BO", { day: "numeric", month: "long" });

/** Cómo se le paga al barbero. La comisión de cada cita se calcula con esto al cobrarla. */
export function SeccionAcuerdo({ barberiaId, barberoId, moneda }: { barberiaId: string; barberoId: string; moneda: string }) {
  const acuerdos = useAcuerdo(barberiaId, barberoId);
  const reglas = useReglas(barberiaId);
  const servicios = useServicios(barberiaId);
  const guardar = useGuardarAcuerdo(barberiaId, barberoId);
  const { data: sesion } = useSesion();
  const [b, setB] = useState<Borrador | null>(null);

  // El borrador parte del último acuerdo (el programado si lo hay).
  const base = acuerdos.data?.programado ?? acuerdos.data?.vigente ?? null;
  useEffect(() => {
    if (!acuerdos.data) return;
    setB({
      modalidad: base?.modalidad ?? "comisionFija",
      sueldo: base?.sueldoCentavos ? centavosAEntrada(base.sueldoCentavos) : "",
      porcentaje: base?.porcentaje ? String(base.porcentaje) : "",
      porcentajes: Object.fromEntries(Object.entries(base?.porcentajes ?? {}).map(([id, p]) => [id, String(p)])),
    });
  }, [acuerdos.data, base]);

  if (acuerdos.isPending || reglas.isPending) return <Tarjeta titulo="Cómo se le paga"><Cargando /></Tarjeta>;
  if (acuerdos.error) return <Tarjeta titulo="Cómo se le paga"><ErrorCarga error={acuerdos.error} alReintentar={() => void acuerdos.refetch()} /></Tarjeta>;
  if (!b || !reglas.data) return null;

  const rol = sesion?.rol;
  const puedeCambiar = rol === "SUPERADMIN" || (rol === "DUENO" && reglas.data.permisos.cambiarAcuerdos.DUENO);
  const permitidas = MODALIDADES.filter((m) => reglas.data.pagos.modalidades[m.id] || m.id === b.modalidad);
  const conSueldo = b.modalidad === "sueldo" || b.modalidad === "mixta";
  const conPorcentaje = b.modalidad === "comisionFija" || b.modalidad === "mixta";
  const sueldo = entradaACentavos(b.sueldo);
  const porcentaje = Number(b.porcentaje);
  const pctValido = (t: string) => t === "" || (/^\d{1,3}$/.test(t) && Number(t) <= 100);

  const datos: AcuerdoPagoDatos | null = (() => {
    if (conSueldo && (sueldo === null || sueldo <= 0)) return null;
    if (conPorcentaje && !(Number.isInteger(porcentaje) && porcentaje >= 1 && porcentaje <= 100)) return null;
    const porcentajes: Record<string, number> = {};
    if (b.modalidad === "comisionServicio") {
      for (const [id, t] of Object.entries(b.porcentajes)) {
        if (!pctValido(t)) return null;
        if (t !== "" && Number(t) > 0) porcentajes[id] = Number(t);
      }
      if (Object.keys(porcentajes).length === 0) return null;
    }
    return { modalidad: b.modalidad, sueldoCentavos: conSueldo ? sueldo ?? 0 : 0, porcentaje: conPorcentaje ? porcentaje : 0, porcentajes };
  })();

  const enviar = () => {
    if (!datos) return;
    guardar.mutate(datos, {
      onSuccess: (r) =>
        avisar(r.programado ? `Guardado. Empieza el ${fecha.format(new Date(r.programado.desde))}, con el próximo periodo.` : "Acuerdo guardado. Rige desde ahora."),
      onError: avisarError,
    });
  };

  const vigente = acuerdos.data.vigente;
  const resumen = vigente
    ? `${MODALIDADES.find((m) => m.id === vigente.modalidad)?.texto}${vigente.sueldoCentavos ? ` · ${formatearDinero(vigente.sueldoCentavos, moneda)} ${PERIODOS[reglas.data.pagos.periodo]}` : ""}${vigente.porcentaje ? ` · ${vigente.porcentaje} %` : ""}`
    : "Sin acuerdo: sus citas no generan comisión.";

  return (
    <Tarjeta
      titulo="Cómo se le paga"
      descripcion={`Ahora: ${resumen}`}
      acciones={
        puedeCambiar && (
          <Boton pequeno disabled={!datos} cargando={guardar.isPending} onClick={enviar}>Guardar</Boton>
        )
      }
    >
      <fieldset disabled={!puedeCambiar} className="flex flex-col gap-4">
        {acuerdos.data.programado && (
          <p className="rounded-lg bg-acento-suave px-3 py-2 text-sm text-acento-oscuro">
            Hay un cambio que empieza el {fecha.format(new Date(acuerdos.data.programado.desde))}. Si guardas otro, lo reemplaza.
          </p>
        )}
        <Opciones<ModalidadPago>
          etiqueta="Forma de pago"
          valor={b.modalidad}
          alCambiar={(modalidad) => setB({ ...b, modalidad })}
          opciones={permitidas.map((m) => ({ valor: m.id, texto: m.texto }))}
          deshabilitado={!puedeCambiar}
        />
        <p className="-mt-2 text-xs text-tinta-tenue">{MODALIDADES.find((m) => m.id === b.modalidad)?.detalle}</p>

        <div className="flex flex-wrap gap-3">
          {conSueldo && (
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-tinta-suave">Sueldo {PERIODOS[reglas.data.pagos.periodo]} ({moneda})</span>
              <input inputMode="decimal" value={b.sueldo} onChange={(e) => setB({ ...b, sueldo: e.target.value })} className="min-h-11 w-40 rounded-lg border border-linea bg-papel px-3 tabular-nums" />
            </label>
          )}
          {conPorcentaje && (
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-tinta-suave">Comisión (%)</span>
              <input inputMode="numeric" value={b.porcentaje} onChange={(e) => setB({ ...b, porcentaje: e.target.value })} className="min-h-11 w-28 rounded-lg border border-linea bg-papel px-3 tabular-nums" />
            </label>
          )}
        </div>

        {b.modalidad === "comisionServicio" && (
          <div className="grid gap-2 sm:grid-cols-2">
            {servicios.data?.filter((s) => s.activo).map((s) => (
              <label key={s.id} className="flex items-center gap-3 rounded-lg border border-linea px-3 py-2">
                <span className="flex-1 text-sm">{s.nombre}<span className="block text-xs text-tinta-tenue">{s.precioTexto}</span></span>
                <input
                  inputMode="numeric"
                  aria-label={`Comisión de ${s.nombre} en %`}
                  placeholder="0"
                  value={b.porcentajes[s.id] ?? ""}
                  onChange={(e) => setB({ ...b, porcentajes: { ...b.porcentajes, [s.id]: e.target.value } })}
                  className={`min-h-10 w-16 rounded-lg border bg-papel px-2 text-right tabular-nums ${pctValido(b.porcentajes[s.id] ?? "") ? "border-linea" : "border-peligro"}`}
                />
                <span className="text-sm text-tinta-suave">%</span>
              </label>
            ))}
          </div>
        )}
        {!puedeCambiar && <p className="text-xs text-tinta-tenue">Tu rol no puede cambiar los acuerdos de pago en esta barbería.</p>}
        {puedeCambiar && !reglas.data.pagos.cambiosMitadPeriodo && vigente && (
          <p className="text-xs text-tinta-tenue">Los cambios empiezan con el próximo periodo de pago.</p>
        )}
      </fieldset>
    </Tarjeta>
  );
}
