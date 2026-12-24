import type { LiquidacionBarbero, MisPagos } from "@bar/shared";
import { useState } from "react";
import { Link } from "react-router";
import { useMiTrabajo, useMisPagos } from "../../core/consultas/pagos";
import { Cargando, ErrorCarga } from "../../ui/componentes/Estados";
import { Insignia } from "../../ui/componentes/Insignia";
import { PorServicio } from "./PaginaMiTrabajo";
import { diaCorto, diaDeInstante, estadoLiquidacion, LineasLiquidacion, TEXTO_METODO_PAGO } from "./LineasLiquidacion";

/** Lo que va ganando el barbero en el periodo y sus pagos anteriores. */
export function PaginaMisPagos() {
  const vista = useMisPagos();
  if (vista.isPending) return <Cargando />;
  if (vista.error) return <ErrorCarga error={vista.error} alReintentar={() => void vista.refetch()} />;
  const v = vista.data;
  return (
    <div className="flex flex-col gap-5">
      <header>
        <p className="text-xs font-bold tracking-[0.12em] text-acento-oscuro uppercase">{v.actual.acuerdoTexto}</p>
        <h1 className="panel-titulo">Mis pagos</h1>
      </header>
      <Actual vista={v} />
      <ServiciosDelPeriodo />
      <section className="flex flex-col gap-2.5">
        <h2 className="text-sm font-bold">Pagos anteriores</h2>
        {v.anteriores.length === 0 ? (
          <p className="rounded-2xl border border-linea bg-tarjeta px-4 py-3 text-sm text-tinta-suave">Cuando el dueño cierre un periodo, lo verás aquí.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {v.anteriores.map((l) => <Anterior key={l.id} liquidacion={l} />)}
          </ul>
        )}
      </section>
    </div>
  );
}

function Actual({ vista: v }: { vista: MisPagos }) {
  const a = v.actual;
  return (
    <>
      <section className="panel-destacado flex flex-col gap-1 rounded-3xl px-5 py-5">
        <p className="text-sm font-bold">{v.periodo.etiqueta} · {a.debe ? "vas debiendo" : "te toca hasta hoy"}</p>
        <p className="font-cifra text-5xl">{a.totalTexto}</p>
        <p className="text-xs font-semibold opacity-85">
          {a.servicios} {a.servicios === 1 ? "servicio" : "servicios"} · el periodo {v.periodo.terminado ? "terminó" : "termina"} el {diaCorto(v.periodo.hasta)}
        </p>
      </section>
      <section className="rounded-2xl border border-linea bg-tarjeta px-4 py-2">
        <h2 className="pt-2 text-sm font-bold">Cómo se calcula</h2>
        <LineasLiquidacion liquidacion={a} />
        <p className="border-t border-linea py-2.5 text-xs text-tinta-tenue">
          Las devoluciones que no fueron tu falla no te descuentan nada. El monto final queda fijo cuando el dueño cierra el periodo.
        </p>
      </section>
    </>
  );
}

function Anterior({ liquidacion: l }: { liquidacion: LiquidacionBarbero & { etiqueta: string } }) {
  const [abierta, setAbierta] = useState(false);
  const estado = estadoLiquidacion(l);
  return (
    <li className="overflow-hidden rounded-2xl border border-linea bg-tarjeta">
      <button type="button" aria-expanded={abierta} onClick={() => setAbierta(!abierta)} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left">
        <span className="min-w-0">
          <span className="block font-semibold">{l.etiqueta}</span>
          <span className="block text-xs text-tinta-tenue">
            {l.servicios} {l.servicios === 1 ? "servicio" : "servicios"}
            {l.pagadaEn && ` · pagado el ${diaDeInstante(l.pagadaEn)}${l.metodoPago ? ` ${TEXTO_METODO_PAGO[l.metodoPago]}` : ""}`}
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1">
          <span className={`font-cifra text-lg ${l.debe ? "text-peligro" : ""}`}>{l.totalTexto}</span>
          <Insignia tono={estado.tono}>{estado.texto}</Insignia>
        </span>
      </button>
      {abierta && (
        <div className="border-t border-linea px-4 pb-2">
          <LineasLiquidacion liquidacion={l} />
        </div>
      )}
    </li>
  );
}

/** Lo que va del periodo, por tipo de servicio, con un enlace al detalle servicio por servicio. */
function ServiciosDelPeriodo() {
  const trabajo = useMiTrabajo("periodo");
  if (!trabajo.data?.porServicio.length) return null;
  return (
    <div className="flex flex-col gap-2">
      <PorServicio trabajo={trabajo.data} />
      <Link to="/mis-citas/trabajo?rango=periodo" className="self-start text-sm font-semibold text-acento-oscuro underline-offset-2 hover:underline">
        Ver servicio por servicio →
      </Link>
    </div>
  );
}
