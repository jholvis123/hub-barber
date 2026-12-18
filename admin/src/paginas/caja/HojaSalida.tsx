import type { CajaPanel, MotivoSalidaManual } from "@bar/shared";
import { useState } from "react";
import { useBarberos } from "../../core/consultas/barberos";
import { useSalidaCaja } from "../../core/consultas/caja";
import { entradaACentavos, formatearDinero } from "../../core/utilidades/dinero";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { Dialogo } from "../../ui/componentes/Dialogo";
import { Opciones } from "../../ui/componentes/Opciones";

/** Sacar efectivo de la caja: adelanto a un barbero, insumos u otro gasto. */
export function HojaSalida({ barberiaId, caja, moneda, alCerrar }: { barberiaId: string; caja: CajaPanel; moneda: string; alCerrar: () => void }) {
  const salida = useSalidaCaja(barberiaId);
  const barberos = useBarberos(barberiaId);
  const [motivo, setMotivo] = useState<MotivoSalidaManual>("insumos");
  const [barberoId, setBarberoId] = useState<string | null>(null);
  const [monto, setMonto] = useState("");
  const [nota, setNota] = useState("");
  const centavos = entradaACentavos(monto);
  const activos = barberos.data?.filter((b) => b.activo) ?? [];
  const nombreBarbero = activos.find((b) => b.id === barberoId)?.nombre;
  const excede = centavos !== null && centavos > caja.esperadoCentavos;
  const valido = centavos !== null && centavos > 0 && !excede && (motivo !== "adelanto" || barberoId !== null);

  const enviar = () => {
    if (!valido) return;
    salida.mutate(
      { motivo, barberoId: motivo === "adelanto" ? barberoId : null, montoCentavos: centavos, nota: nota.trim() || null },
      { onSuccess: () => { avisar(`Salida de ${formatearDinero(centavos, moneda)} anotada.`); alCerrar(); }, onError: avisarError },
    );
  };

  return (
    <Dialogo
      hoja
      abierto
      alCerrar={alCerrar}
      titulo="Salida de caja"
      pie={
        <>
          <Boton variante="secundario" onClick={alCerrar} disabled={salida.isPending}>Cancelar</Boton>
          <Boton onClick={enviar} cargando={salida.isPending} disabled={!valido} className="flex-1 sm:flex-none">
            Sacar {centavos ? formatearDinero(centavos, moneda) : ""}
          </Boton>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <Opciones<MotivoSalidaManual>
          etiqueta="¿Para qué?"
          valor={motivo}
          alCambiar={setMotivo}
          opciones={[
            { valor: "adelanto", texto: "Adelanto a barbero" },
            { valor: "insumos", texto: "Compra de insumos" },
            { valor: "otro", texto: "Otro" },
          ]}
        />
        {motivo === "adelanto" && (
          <Opciones<string> etiqueta="¿A qué barbero?" valor={barberoId} alCambiar={setBarberoId} opciones={activos.map((b) => ({ valor: b.id, texto: b.nombre }))} />
        )}
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold text-tinta-suave">Monto ({moneda})</span>
          <input
            inputMode="decimal"
            placeholder="0"
            value={monto}
            onChange={(e) => setMonto(e.target.value)}
            className="min-h-12 rounded-xl border border-linea bg-papel px-3.5 text-xl font-bold tabular-nums"
          />
          {excede && <span className="text-xs text-peligro">En la caja hay {caja.textos.esperado}.</span>}
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold text-tinta-suave">Nota (opcional)</span>
          <input
            maxLength={120}
            placeholder={motivo === "insumos" ? "Navajas y talco" : ""}
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            className="min-h-11 rounded-xl border border-linea bg-papel px-3.5 text-sm"
          />
        </label>
        <p className="text-xs text-tinta-tenue">
          {motivo === "adelanto"
            ? `Se descuenta en la próxima liquidación${nombreBarbero ? ` de ${nombreBarbero}` : ""}.`
            : "Queda anotado en el resumen del día para el dueño."}
        </p>
      </div>
    </Dialogo>
  );
}
