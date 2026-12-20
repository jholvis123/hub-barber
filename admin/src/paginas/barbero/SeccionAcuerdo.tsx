import { useEffect, useState } from "react";
import { useAcuerdo, useGuardarAcuerdo } from "../../core/consultas/acuerdos";
import { useReglas } from "../../core/consultas/reglas";
import { useServicios } from "../../core/consultas/servicios";
import { useSesion } from "../../core/consultas/use-sesion";
import { formatearDinero } from "../../core/utilidades/dinero";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { Cargando, ErrorCarga } from "../../ui/componentes/Estados";
import { Tarjeta } from "../../ui/componentes/Tarjeta";
import { borradorDe, CamposAcuerdo, datosDe, MODALIDADES, PERIODOS, type BorradorAcuerdo } from "./CamposAcuerdo";

const fecha = new Intl.DateTimeFormat("es-BO", { day: "numeric", month: "long" });

/** Cómo se le paga al barbero. La comisión de cada cita se calcula con esto al cobrarla. */
export function SeccionAcuerdo({ barberiaId, barberoId, moneda }: { barberiaId: string; barberoId: string; moneda: string }) {
  const acuerdos = useAcuerdo(barberiaId, barberoId);
  const reglas = useReglas(barberiaId);
  const servicios = useServicios(barberiaId);
  const guardar = useGuardarAcuerdo(barberiaId, barberoId);
  const { data: sesion } = useSesion();
  const [b, setB] = useState<BorradorAcuerdo | null>(null);

  // El borrador parte del último acuerdo (el programado si lo hay).
  const base = acuerdos.data?.programado ?? acuerdos.data?.vigente ?? null;
  useEffect(() => {
    if (!acuerdos.data) return;
    setB(borradorDe(base));
  }, [acuerdos.data, base]);

  if (acuerdos.isPending || reglas.isPending) return <Tarjeta titulo="Cómo se le paga"><Cargando /></Tarjeta>;
  if (acuerdos.error) return <Tarjeta titulo="Cómo se le paga"><ErrorCarga error={acuerdos.error} alReintentar={() => void acuerdos.refetch()} /></Tarjeta>;
  if (!b || !reglas.data) return null;

  const rol = sesion?.rol;
  const puedeCambiar = rol === "SUPERADMIN" || (rol === "DUENO" && reglas.data.permisos.cambiarAcuerdos.DUENO);
  const datos = datosDe(b);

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
    : "Falta definir cómo se le paga: sus citas no generan comisión.";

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
        <CamposAcuerdo borrador={b} alCambiar={setB} reglas={reglas.data} servicios={servicios.data ?? []} moneda={moneda} deshabilitado={!puedeCambiar} />
        {!puedeCambiar && <p className="text-xs text-tinta-tenue">Tu rol no puede cambiar los acuerdos de pago en esta barbería.</p>}
        {puedeCambiar && !reglas.data.pagos.cambiosMitadPeriodo && vigente && (
          <p className="text-xs text-tinta-tenue">Los cambios empiezan con el próximo periodo de pago.</p>
        )}
      </fieldset>
    </Tarjeta>
  );
}
