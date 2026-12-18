import type { CajaPanel } from "@bar/shared";
import { useState } from "react";
import { useCerrarCaja } from "../../core/consultas/caja";
import { entradaACentavos, formatearDinero } from "../../core/utilidades/dinero";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { Dialogo } from "../../ui/componentes/Dialogo";

interface Props {
  barberiaId: string;
  caja: CajaPanel;
  moneda: string;
  /** Citas atendidas sin cobrar. */
  pendientes: number;
  alCerrar: () => void;
}

/** Contar el efectivo y cerrar la caja; el dueño recibe el resumen por WhatsApp. */
export function HojaCerrarCaja({ barberiaId, caja, moneda, pendientes, alCerrar }: Props) {
  const cerrar = useCerrarCaja(barberiaId);
  const [contado, setContado] = useState("");
  const centavos = contado.trim() === "" ? null : entradaACentavos(contado);
  const dif = centavos === null ? null : centavos - caja.esperadoCentavos;
  const dinero = (c: number) => formatearDinero(Math.abs(c), moneda);
  const estado =
    dif === null
      ? { texto: "Escribe lo que contaste", monto: "—", clase: "bg-papel text-tinta-suave" }
      : dif === 0
        ? { texto: "Cuadra", monto: dinero(0), clase: "bg-exito-suave text-exito" }
        : dif < 0
          ? { texto: "Falta", monto: dinero(dif), clase: "bg-peligro-suave text-peligro" }
          : { texto: "Sobra", monto: dinero(dif), clase: "bg-alerta-suave text-alerta" };

  const enviar = () => {
    if (centavos === null) return;
    cerrar.mutate(centavos, {
      onSuccess: () => { avisar("Caja cerrada. Le enviamos el resumen al dueño por WhatsApp."); alCerrar(); },
      onError: avisarError,
    });
  };

  return (
    <Dialogo
      hoja
      abierto
      alCerrar={alCerrar}
      titulo="Cerrar caja"
      pie={
        <>
          <Boton variante="secundario" onClick={alCerrar} disabled={cerrar.isPending}>Cancelar</Boton>
          <Boton onClick={enviar} cargando={cerrar.isPending} disabled={centavos === null} className="flex-1 sm:flex-none">
            Cerrar y avisar al dueño
          </Boton>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {pendientes > 0 && (
          <p className="rounded-xl border border-peligro/40 bg-peligro-suave px-3 py-2.5 text-sm text-peligro">
            {pendientes === 1 ? "Queda 1 cita" : `Quedan ${pendientes} citas`} sin cobrar. Si cierras ahora, quedan para la próxima caja.
          </p>
        )}
        <div className="flex justify-between text-sm">
          <span className="text-tinta-suave">Debe haber en efectivo</span>
          <span className="font-bold tabular-nums">{caja.textos.esperado}</span>
        </div>
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold text-tinta-suave">¿Cuánto contaste? ({moneda})</span>
          <input
            autoFocus
            inputMode="decimal"
            placeholder="0"
            value={contado}
            onChange={(e) => setContado(e.target.value)}
            className="min-h-13 rounded-xl border border-acento/50 bg-papel px-3.5 text-2xl font-bold tabular-nums"
          />
        </label>
        <div className={`flex items-center justify-between rounded-xl px-3.5 py-3 ${estado.clase}`} aria-live="polite">
          <span className="text-sm font-bold">{estado.texto}</span>
          <span className="font-cifra text-2xl">{estado.monto}</span>
        </div>
        <p className="text-xs text-tinta-tenue">Los pagos con QR ({caja.textos.qr}) llegan a la cuenta de la barbería y no se cuentan aquí.</p>
      </div>
    </Dialogo>
  );
}
