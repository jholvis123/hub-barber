import { useState, type FormEvent } from "react";
import { useOpcionesCitaRapida, useRegistrarCitaRapida } from "../../core/consultas/citas-rapidas";
import { centavosAEntrada, entradaAPrecio } from "../../core/utilidades/barberia";
import { formatearDinero } from "../../core/utilidades/dinero";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { Campo, Selector } from "../../ui/componentes/Campo";
import { Dialogo } from "../../ui/componentes/Dialogo";
import { Cargando, ErrorCarga } from "../../ui/componentes/Estados";

/**
 * Registro rápido: un cliente que llegó sin cita y ya fue atendido.
 * Servicio, cuánto pagó y quién lo hizo; la comisión se reparte según el acuerdo del barbero.
 */
export function DialogoCitaRapida({ barberiaId, abierto, alCerrar }: { barberiaId: string; abierto: boolean; alCerrar: () => void }) {
  const opciones = useOpcionesCitaRapida(barberiaId, abierto);
  return (
    <Dialogo abierto={abierto} alCerrar={alCerrar} titulo="Registro rápido">
      {abierto && (opciones.isPending ? <Cargando /> : opciones.error ? <ErrorCarga error={opciones.error} alReintentar={() => void opciones.refetch()} />
        : <Formulario key={String(abierto)} barberiaId={barberiaId} opciones={opciones.data} alCerrar={alCerrar} />)}
    </Dialogo>
  );
}

function Formulario({ barberiaId, opciones, alCerrar }: {
  barberiaId: string;
  opciones: NonNullable<ReturnType<typeof useOpcionesCitaRapida>["data"]>;
  alCerrar: () => void;
}) {
  const registrar = useRegistrarCitaRapida(barberiaId);
  const [servicioId, setServicioId] = useState("");
  const [monto, setMonto] = useState("");
  const [barberoId, setBarberoId] = useState("");
  const montoBs = entradaAPrecio(monto);
  const montoCentavos = montoBs === null ? null : Math.round(montoBs * 100);
  const errorMonto = monto && (montoCentavos === null || montoCentavos <= 0) ? "Usa un número, con hasta 2 decimales (ej. 30 o 35,50)" : null;
  const servicio = opciones.servicios.find((s) => s.id === servicioId);
  const listo = !!servicio && !!barberoId && montoCentavos !== null && montoCentavos > 0;

  if (!opciones.servicios.length || !opciones.barberos.length) {
    return <p className="text-sm text-tinta-suave">Para registrar, la barbería necesita al menos un servicio y un barbero activos.</p>;
  }

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    if (!listo) return;
    registrar.mutate({ servicioId, barberoId, montoCentavos: montoCentavos! }, {
      onSuccess: (r) => {
        const comision = r.comisionCentavos > 0 ? ` A ${r.barbero} le toca ${r.comisionTexto}.` : "";
        avisar(`Registrado: ${r.servicio} · ${r.cobradoTexto} · ${r.barbero}.${comision}${r.enCaja ? "" : " La caja está cerrada: entra en la próxima que abras."}`);
        alCerrar();
      },
      onError: avisarError,
    });
  };

  return (
    <form onSubmit={enviar} className="flex flex-col gap-4">
      <p className="text-sm text-tinta-suave">Para un cliente que llegó sin cita y ya fue atendido. Se guarda como «cliente de paso».</p>
      <Selector etiqueta="¿Qué servicio fue?" value={servicioId} required onChange={(e) => {
        setServicioId(e.target.value);
        const elegido = opciones.servicios.find((s) => s.id === e.target.value);
        // El precio de lista como punto de partida; se cambia si pagó otro monto.
        if (elegido && !monto) setMonto(centavosAEntrada(elegido.precioCentavos));
      }}>
        <option value="" disabled>Elige el servicio</option>
        {opciones.servicios.map((s) => <option key={s.id} value={s.id}>{s.nombre} · {formatearDinero(s.precioCentavos, opciones.moneda)}</option>)}
      </Selector>
      <Campo etiqueta={`¿Cuánto pagó? (${opciones.moneda === "BOB" ? "Bs" : opciones.moneda})`} inputMode="decimal" value={monto} required
        onChange={(e) => setMonto(e.target.value)} error={errorMonto ?? undefined}
        ayuda={servicio && montoCentavos !== null && montoCentavos !== servicio.precioCentavos
          ? `Precio de lista ${formatearDinero(servicio.precioCentavos, opciones.moneda)}: se guarda lo que pagó, sin descuento.` : undefined} />
      <Selector etiqueta="¿Con quién?" value={barberoId} required onChange={(e) => setBarberoId(e.target.value)}>
        <option value="" disabled>Elige el barbero</option>
        {opciones.barberos.map((b) => <option key={b.id} value={b.id}>{b.nombre}</option>)}
      </Selector>
      <div className="flex justify-end gap-2">
        <Boton type="button" variante="secundario" onClick={alCerrar} disabled={registrar.isPending}>Cancelar</Boton>
        <Boton type="submit" cargando={registrar.isPending} disabled={!listo}>Guardar</Boton>
      </div>
    </form>
  );
}
