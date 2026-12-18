import type { CobroCita } from "@bar/shared";
import { useState } from "react";
import { useDevolver } from "../../core/consultas/pagos";
import { entradaACentavos, formatearDinero } from "../../core/utilidades/dinero";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { Dialogo } from "../../ui/componentes/Dialogo";
import { Opciones } from "../../ui/componentes/Opciones";

export interface CitaADevolver {
  reservaId: string;
  cliente: string;
  servicio: string;
  cobro: CobroCita;
}

type Cuanto = "todo" | "parte";
type Culpa = "barbero" | "otra";

/** Devolver dinero de una cita ya cobrada: cuánto y si fue falla del barbero. */
export function HojaDevolucion({ barberiaId, moneda, cita, alCerrar }: { barberiaId: string; moneda: string; cita: CitaADevolver; alCerrar: () => void }) {
  const devolver = useDevolver(barberiaId);
  const disponible = cita.cobro.cobradoCentavos - cita.cobro.devueltoCentavos;
  const [cuanto, setCuanto] = useState<Cuanto>("todo");
  const [monto, setMonto] = useState("");
  const [culpa, setCulpa] = useState<Culpa | null>(null);
  const [nota, setNota] = useState("");
  const centavos = cuanto === "todo" ? disponible : entradaACentavos(monto);
  const excede = centavos !== null && centavos > disponible;
  const valido = centavos !== null && centavos > 0 && !excede && culpa !== null;
  const atendio = cita.cobro.atendio.nombre;
  const efectivo = cita.cobro.metodo === "EFECTIVO";

  const enviar = () => {
    if (!valido) return;
    devolver.mutate(
      { reservaId: cita.reservaId, datos: { montoCentavos: centavos, culpaBarbero: culpa === "barbero", nota: nota.trim() || null } },
      {
        onSuccess: (r) => {
          const comision = r.comisionPerdidaCentavos > 0 ? ` ${atendio} pierde ${r.comisionPerdidaTexto} de comisión.` : "";
          avisar(`Devolución de ${formatearDinero(centavos, moneda)} anotada${r.deCaja ? " (salió de la caja)" : ""}.${comision}`);
          alCerrar();
        },
        onError: avisarError,
      },
    );
  };

  return (
    <Dialogo
      hoja
      abierto
      alCerrar={alCerrar}
      titulo="Devolver dinero"
      pie={
        <>
          <Boton variante="secundario" onClick={alCerrar} disabled={devolver.isPending}>Cancelar</Boton>
          <Boton variante="peligro" onClick={enviar} cargando={devolver.isPending} disabled={!valido} className="flex-1 sm:flex-none">
            Devolver {centavos && !excede ? formatearDinero(centavos, moneda) : ""}
          </Boton>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="rounded-2xl border border-linea bg-papel px-4 py-3">
          <p className="font-semibold">{cita.cliente}</p>
          <p className="text-sm text-tinta-suave">
            {cita.servicio} · atendió {atendio} · cobrado {cita.cobro.cobradoTexto} {efectivo ? "en efectivo" : "por QR"}
          </p>
          {cita.cobro.devueltoTexto && <p className="mt-1 text-xs text-tinta-tenue">Ya se devolvió {cita.cobro.devueltoTexto}.</p>}
        </div>

        <Opciones<Cuanto>
          etiqueta="¿Cuánto se devuelve?"
          valor={cuanto}
          alCambiar={setCuanto}
          columnas={2}
          opciones={[
            { valor: "todo", texto: `Todo · ${formatearDinero(disponible, moneda)}` },
            { valor: "parte", texto: "Una parte" },
          ]}
        />
        {cuanto === "parte" && (
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-tinta-suave">Monto ({moneda})</span>
            <input
              inputMode="decimal"
              placeholder="0"
              value={monto}
              onChange={(e) => setMonto(e.target.value)}
              className="min-h-12 rounded-xl border border-linea bg-papel px-3.5 text-xl font-bold tabular-nums"
            />
            {excede && <span className="text-xs text-peligro">Se puede devolver hasta {formatearDinero(disponible, moneda)}.</span>}
          </label>
        )}

        <Opciones<Culpa>
          etiqueta="¿Fue falla del barbero?"
          valor={culpa}
          alCambiar={setCulpa}
          columnas={2}
          opciones={[
            { valor: "barbero", texto: `Sí, de ${atendio}` },
            { valor: "otra", texto: "No" },
          ]}
        />
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold text-tinta-suave">Motivo (opcional)</span>
          <input
            maxLength={120}
            placeholder="Se quejó del degradado"
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            className="min-h-11 rounded-xl border border-linea bg-papel px-3.5 text-sm"
          />
        </label>
        <p className="text-xs text-tinta-tenue">
          {culpa === "barbero"
            ? `${atendio} pierde la comisión de lo devuelto en su próxima liquidación.`
            : culpa === "otra"
              ? `${atendio} conserva su comisión.`
              : "Si fue su falla, pierde la comisión de lo devuelto; si no, la conserva."}{" "}
          {efectivo ? "El efectivo sale de la caja abierta." : "Por QR se devuelve fuera de la caja."}
        </p>
      </div>
    </Dialogo>
  );
}
