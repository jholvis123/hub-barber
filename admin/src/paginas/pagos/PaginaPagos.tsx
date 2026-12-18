import type { LiquidacionBarbero, MetodoPagoBarbero, PagosEquipo } from "@bar/shared";
import { useState } from "react";
import { useMarcarPagada, usePagosEquipo } from "../../core/consultas/pagos";
import { instanteALocal } from "../../core/utilidades/zona-horaria";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { Cargando, ErrorCarga } from "../../ui/componentes/Estados";
import { Insignia } from "../../ui/componentes/Insignia";
import { Opciones } from "../../ui/componentes/Opciones";
import { useBarberiaActual } from "../barberia/MarcoBarberia";
import { HojaCerrarPeriodo } from "./HojaCerrarPeriodo";
import { diaCorto, diaDeInstante, estadoLiquidacion, LineasLiquidacion, TEXTO_METODO_PAGO } from "./LineasLiquidacion";

const NOMBRE_PERIODO = { mensual: "periodo mensual", quincenal: "periodo quincenal", semanal: "periodo semanal" };

/** Pagos del equipo: lo que lleva cada barbero en el periodo, el cierre y el pago de cada liquidación. */
export function PaginaPagos() {
  const b = useBarberiaActual();
  const [desde, setDesde] = useState<string>();
  const vista = usePagosEquipo(b.id, desde);
  const [cerrando, setCerrando] = useState(false);

  if (vista.isPending) return <Cargando />;
  if (vista.error) return <ErrorCarga error={vista.error} alReintentar={() => void vista.refetch()} />;
  const v = vista.data;
  const p = v.periodo;

  return (
    <div className="flex flex-col gap-5">
      <header>
        <p className="text-xs font-bold tracking-[0.12em] text-acento-oscuro uppercase">
          {p.etiqueta} · {NOMBRE_PERIODO[p.periodo]}
        </p>
        <h1 className="panel-titulo">Pagos del equipo</h1>
      </header>

      {v.periodos.length > 1 && (
        <div role="tablist" aria-label="Periodos" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {v.periodos.map((x) => {
            const activo = x.desde === p.desde;
            return (
              <button
                key={x.desde}
                role="tab"
                aria-selected={activo}
                onClick={() => setDesde(x.cerrado ? x.desde : undefined)}
                className={`shrink-0 rounded-full border px-3.5 py-2 text-sm font-semibold ${activo ? "border-acento bg-acento-suave text-acento-oscuro" : "border-linea bg-tarjeta text-tinta-suave"}`}
              >
                {x.etiqueta}
                {x.cerrado ? (x.pagadas === x.liquidaciones ? " · pagado" : ` · ${x.pagadas}/${x.liquidaciones} pagados`) : " · en curso"}
              </button>
            );
          })}
        </div>
      )}

      <Resumen vista={v} zona={b.zonaHoraria} />

      {v.liquidaciones.length === 0 ? (
        <p className="rounded-2xl border border-linea bg-tarjeta px-5 py-4 text-sm text-tinta-suave">No hay barberos activos en este periodo.</p>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {v.liquidaciones.map((l) => (
            <FilaLiquidacion key={l.barbero.id} barberiaId={b.id} liquidacion={l} cerrado={p.cerrado} />
          ))}
        </ul>
      )}

      {!p.cerrado && (
        <div className="sticky bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-10 flex flex-col gap-1.5">
          <Boton onClick={() => setCerrando(true)} disabled={!p.puedeCerrar} className="min-h-13">
            Cerrar periodo y generar liquidaciones
          </Boton>
          {!p.puedeCerrar && (
            <p className="rounded-lg bg-papel/90 px-2 py-1 text-center text-xs text-tinta-suave">Podrás cerrarlo desde su último día, el {diaCorto(p.cierraDesde)}.</p>
          )}
        </div>
      )}

      {cerrando && <HojaCerrarPeriodo barberiaId={b.id} vista={v} alCerrar={() => setCerrando(false)} />}
    </div>
  );
}

function Resumen({ vista: v, zona }: { vista: PagosEquipo; zona: string }) {
  const p = v.periodo;
  const pagadas = v.liquidaciones.filter((l) => l.pagadaEn).length;
  const porPagar = v.liquidaciones.filter((l) => l.totalCentavos > 0).length;
  return (
    <section className="panel-destacado flex flex-col gap-1 rounded-3xl px-5 py-5">
      <p className="text-sm font-bold">{p.cerrado ? "Total del periodo" : "Total a pagar este periodo"}</p>
      <p className="font-cifra text-5xl">{v.totalTexto}</p>
      <p className="text-xs font-semibold opacity-85">
        {p.cerrado
          ? `Cerrado el ${p.cerradoEn ? diaCorto(instanteALocal(p.cerradoEn, zona).slice(0, 10)) : ""} · ${pagadas} de ${porPagar} pagados`
          : `${p.terminado ? "Terminó" : "Cierra"} el ${diaCorto(p.hasta)} · ${v.servicios} ${v.servicios === 1 ? "servicio atendido" : "servicios atendidos"}`}
      </p>
    </section>
  );
}

function FilaLiquidacion({ barberiaId, liquidacion: l, cerrado }: { barberiaId: string; liquidacion: LiquidacionBarbero; cerrado: boolean }) {
  const [abierta, setAbierta] = useState(false);
  const estado = estadoLiquidacion(l);
  return (
    <li className="overflow-hidden rounded-2xl border border-linea bg-tarjeta">
      <button type="button" aria-expanded={abierta} onClick={() => setAbierta(!abierta)} className="flex w-full items-center gap-3 px-4 py-3.5 text-left">
        <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-acento-suave font-bold text-acento-oscuro">
          {l.barbero.nombre.charAt(0).toUpperCase()}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{l.barbero.nombre}</span>
          <span className="block truncate text-xs text-tinta-tenue">
            {l.acuerdoTexto} · {l.servicios} {l.servicios === 1 ? "servicio" : "servicios"}
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1">
          <span className={`font-cifra text-lg tabular-nums ${l.debe ? "text-peligro" : ""}`}>{l.totalTexto}</span>
          {cerrado && <Insignia tono={estado.tono}>{estado.texto}</Insignia>}
        </span>
      </button>
      {abierta && (
        <div className="flex flex-col gap-3 border-t border-linea px-4 pt-1 pb-4">
          <LineasLiquidacion liquidacion={l} />
          <div className="flex items-center justify-between border-t border-linea pt-3">
            <span className="text-sm font-bold">{l.debe ? "Queda debiendo" : "Total a pagar"}</span>
            <span className={`font-cifra text-xl ${l.debe ? "text-peligro" : ""}`}>{l.totalTexto}</span>
          </div>
          {l.debe && <p className="text-xs text-tinta-tenue">Se descuenta de lo que gane el periodo siguiente.</p>}
          {cerrado && l.id && !l.debe && l.totalCentavos > 0 && <Pago barberiaId={barberiaId} liquidacion={l} />}
        </div>
      )}
    </li>
  );
}

function Pago({ barberiaId, liquidacion: l }: { barberiaId: string; liquidacion: LiquidacionBarbero }) {
  const marcar = useMarcarPagada(barberiaId);
  const [metodo, setMetodo] = useState<MetodoPagoBarbero | null>(null);
  if (l.pagadaEn) {
    return (
      <p className="rounded-xl bg-exito-suave px-3 py-2 text-sm font-semibold text-exito">
        Pagado el {diaDeInstante(l.pagadaEn)} {l.metodoPago ? TEXTO_METODO_PAGO[l.metodoPago] : ""}
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-linea bg-papel p-3">
      <Opciones<MetodoPagoBarbero>
        etiqueta={`¿Cómo le pagaste a ${l.barbero.nombre}?`}
        valor={metodo}
        alCambiar={setMetodo}
        columnas={3}
        opciones={[
          { valor: "efectivo", texto: "Efectivo" },
          { valor: "transferencia", texto: "Transferencia" },
          { valor: "qr", texto: "QR" },
        ]}
      />
      <Boton
        disabled={!metodo}
        cargando={marcar.isPending}
        onClick={() =>
          metodo &&
          marcar.mutate({ liquidacionId: l.id!, metodo }, { onSuccess: () => avisar(`Pago a ${l.barbero.nombre} anotado.`), onError: avisarError })
        }
      >
        Marcar pagado · {l.totalTexto}
      </Boton>
    </div>
  );
}
