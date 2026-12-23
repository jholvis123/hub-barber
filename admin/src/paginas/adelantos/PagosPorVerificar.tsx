import type { PagoAdelantoAdmin } from "@bar/shared";
import { useState } from "react";
import { usePagosAdelanto, useRevisarAdelanto } from "../../core/consultas/adelantos";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { Dialogo } from "../../ui/componentes/Dialogo";

const RESULTADO: Record<string, string> = {
  aprobado: "Pago confirmado: la cita quedó confirmada y avisamos al cliente.",
  rechazado: "Le pedimos al cliente otra foto del comprobante.",
  "ya-resuelto": "Ese comprobante ya se había revisado.",
  "cita-no-vigente": "La cita ya no está vigente (se canceló o pasó).",
};

/** Comprobantes de adelanto que mandaron los clientes por WhatsApp: el dueño o el cajero miran su banco y confirman. */
export function PagosPorVerificar({ barberiaId }: { barberiaId: string }) {
  const pagos = usePagosAdelanto(barberiaId, "por_verificar");
  const revisar = useRevisarAdelanto(barberiaId);
  const [viendo, setViendo] = useState<PagoAdelantoAdmin | null>(null);
  const lista = pagos.data ?? [];
  if (lista.length === 0) return null;

  const decidir = (p: PagoAdelantoAdmin, aprobado: boolean) =>
    revisar.mutate({ pagoId: p.id, aprobado }, {
      onSuccess: (r) => { avisar(RESULTADO[r.resultado] ?? "Listo", r.resultado === "aprobado" || r.resultado === "rechazado" ? "exito" : "error"); setViendo(null); },
      onError: avisarError,
    });

  return (
    <section className="flex flex-col gap-2.5 rounded-2xl border border-alerta/40 bg-alerta-suave/40 p-4">
      <header>
        <h2 className="text-base font-bold">Pagos por verificar ({lista.length})</h2>
        <p className="text-xs text-tinta-suave">Revisa en tu banco que el monto llegó antes de confirmar.</p>
      </header>
      <ul className="flex flex-col gap-2">
        {lista.map((p) => (
          <li key={p.id} className="flex items-center gap-3 rounded-xl bg-tarjeta p-2.5">
            <button type="button" onClick={() => setViendo(p)} className="size-16 shrink-0 overflow-hidden rounded-lg border border-linea bg-papel" aria-label="Ver comprobante">
              {p.comprobanteUrl && <img src={p.comprobanteUrl} alt="" className="size-full object-cover" />}
            </button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{p.cliente ?? p.telefono} · <span className="font-cifra">{p.montoTexto}</span></p>
              <p className="truncate text-xs text-tinta-suave">{p.servicio} con {p.barbero} · {p.fecha.slice(8, 10)}/{p.fecha.slice(5, 7)} {p.hora}</p>
              {p.rechazos > 0 && <p className="text-xs text-alerta">Segundo intento ({p.rechazos} rechazado{p.rechazos > 1 ? "s" : ""})</p>}
            </div>
            <Boton pequeno variante="secundario" onClick={() => setViendo(p)}>Revisar</Boton>
          </li>
        ))}
      </ul>
      {viendo && (
        <Dialogo abierto hoja titulo="Comprobante de adelanto" alCerrar={() => setViendo(null)}>
          <div className="flex flex-col gap-3">
            {viendo.comprobanteUrl && (
              <a href={viendo.comprobanteUrl} target="_blank" rel="noreferrer" className="block max-h-[55vh] overflow-auto rounded-lg border border-linea bg-papel">
                <img src={viendo.comprobanteUrl} alt="Comprobante enviado por el cliente" className="w-full" />
              </a>
            )}
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
              <dt className="text-tinta-tenue">Cliente</dt><dd>{viendo.cliente ?? "—"} · {viendo.telefono}</dd>
              <dt className="text-tinta-tenue">Cita</dt><dd>{viendo.servicio} con {viendo.barbero}, {viendo.fecha} {viendo.hora}</dd>
              <dt className="text-tinta-tenue">Adelanto</dt><dd className="font-semibold">{viendo.montoTexto} <span className="font-normal text-tinta-tenue">de {viendo.precioTexto}</span></dd>
            </dl>
            <div className="grid grid-cols-2 gap-2">
              <Boton variante="peligro" disabled={revisar.isPending} onClick={() => decidir(viendo, false)}>❌ No llegó</Boton>
              <Boton cargando={revisar.isPending} onClick={() => decidir(viendo, true)}>✅ Pago recibido</Boton>
            </div>
          </div>
        </Dialogo>
      )}
    </section>
  );
}
