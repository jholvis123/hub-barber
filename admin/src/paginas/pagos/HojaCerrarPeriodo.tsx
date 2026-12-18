import type { PagosEquipo } from "@bar/shared";
import { useState } from "react";
import { useCerrarPeriodo } from "../../core/consultas/pagos";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { Dialogo } from "../../ui/componentes/Dialogo";

/** Confirmar el cierre del periodo: se anotan las faltas de quien cobra sueldo y se congela todo. */
export function HojaCerrarPeriodo({ barberiaId, vista, alCerrar }: { barberiaId: string; vista: PagosEquipo; alCerrar: () => void }) {
  const cerrar = useCerrarPeriodo(barberiaId);
  const [faltas, setFaltas] = useState<Record<string, number>>({});
  const conSueldo = vista.liquidaciones.filter((l) => l.conSueldo);
  const cambiar = (id: string, paso: number) => setFaltas((f) => ({ ...f, [id]: Math.min(31, Math.max(0, (f[id] ?? 0) + paso)) }));

  const enviar = () =>
    cerrar.mutate(
      { desde: vista.periodo.desde, faltas: Object.fromEntries(Object.entries(faltas).filter(([, n]) => n > 0)) },
      { onSuccess: () => { avisar(`${vista.periodo.etiqueta} cerrado. Ya puedes marcar cada pago.`); alCerrar(); }, onError: avisarError },
    );

  return (
    <Dialogo
      hoja
      abierto
      alCerrar={alCerrar}
      titulo={`Cerrar ${vista.periodo.etiqueta}`}
      pie={
        <>
          <Boton variante="secundario" onClick={alCerrar} disabled={cerrar.isPending}>Cancelar</Boton>
          <Boton onClick={enviar} cargando={cerrar.isPending} className="flex-1 sm:flex-none">Cerrar periodo</Boton>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <p className="text-sm text-tinta-suave">
          Las liquidaciones quedan congeladas. Lo que se cobre o devuelva después entra en el periodo siguiente.
        </p>

        {conSueldo.length > 0 && (
          <section className="flex flex-col gap-2">
            <h3 className="text-xs font-semibold text-tinta-suave">Faltas sin permiso (cobran sueldo)</h3>
            <ul className="flex flex-col gap-2">
              {conSueldo.map((l) => (
                <li key={l.barbero.id} className="flex items-center justify-between gap-3 rounded-xl border border-linea bg-papel px-3 py-2">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{l.barbero.nombre}</span>
                    <span className="block text-xs text-tinta-tenue">{l.acuerdoTexto}</span>
                  </span>
                  <span className="flex items-center gap-2">
                    <button type="button" aria-label={`Una falta menos de ${l.barbero.nombre}`} onClick={() => cambiar(l.barbero.id, -1)}
                      className="grid size-10 place-items-center rounded-full border border-linea bg-tarjeta text-lg font-bold">−</button>
                    <output aria-live="polite" className="w-8 text-center font-cifra text-xl tabular-nums">{faltas[l.barbero.id] ?? 0}</output>
                    <button type="button" aria-label={`Una falta más de ${l.barbero.nombre}`} onClick={() => cambiar(l.barbero.id, 1)}
                      className="grid size-10 place-items-center rounded-full border border-linea bg-tarjeta text-lg font-bold">+</button>
                  </span>
                </li>
              ))}
            </ul>
            <p className="text-xs text-tinta-tenue">Si las reglas lo piden, cada falta descuenta un día de sueldo. Con comisión no se descuentan: solo deja de ganar ese día.</p>
          </section>
        )}

        <ul className="flex flex-col rounded-xl border border-linea">
          {vista.liquidaciones.map((l) => (
            <li key={l.barbero.id} className="flex items-center justify-between gap-3 border-b border-linea px-3 py-2 text-sm last:border-0">
              <span className="truncate">{l.barbero.nombre}</span>
              <span className={`font-cifra tabular-nums ${l.debe ? "text-peligro" : ""}`}>{l.totalTexto}</span>
            </li>
          ))}
        </ul>
        {conSueldo.length > 0 && <p className="-mt-3 text-xs text-tinta-tenue">Totales antes de descontar faltas.</p>}
      </div>
    </Dialogo>
  );
}
