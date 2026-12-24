import type { MiTrabajo, RangoTrabajo, ServicioHecho } from "@bar/shared";
import { useState } from "react";
import { useSearchParams } from "react-router";
import { useMiTrabajo } from "../../core/consultas/pagos";
import { instanteALocal } from "../../core/utilidades/zona-horaria";
import { Boton } from "../../ui/componentes/Boton";
import { Dialogo } from "../../ui/componentes/Dialogo";
import { Cargando, ErrorCarga } from "../../ui/componentes/Estados";
import { Insignia } from "../../ui/componentes/Insignia";

const RANGOS: { id: RangoTrabajo; texto: string }[] = [
  { id: "hoy", texto: "Hoy" },
  { id: "semana", texto: "Semana" },
  { id: "periodo", texto: "Periodo" },
];

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/** «Mi trabajo»: cada servicio que hizo el barbero y cuánto le toca de cada uno. */
export function PaginaMiTrabajo() {
  const [params, setParams] = useSearchParams();
  const rango = RANGOS.find((r) => r.id === params.get("rango"))?.id ?? "hoy";
  const setRango = (r: RangoTrabajo) => setParams(r === "hoy" ? {} : { rango: r }, { replace: true });
  const trabajo = useMiTrabajo(rango);
  const [abierto, setAbierto] = useState<string | null>(null);
  const t = trabajo.data;
  const hecho = t?.hechos.find((h) => h.id === abierto);

  return (
    <div className="flex flex-col gap-4">
      <header>
        <p className="text-xs font-bold tracking-[0.12em] text-acento-oscuro uppercase">{t ? t.acuerdoTexto : " "}</p>
        <h1 className="panel-titulo">Mi trabajo</h1>
      </header>
      <div role="group" aria-label="Qué días ver" className="grid grid-cols-3 gap-1.5">
        {RANGOS.map((r) => (
          <button key={r.id} type="button" aria-pressed={rango === r.id} onClick={() => setRango(r.id)}
            className={`min-h-10 rounded-full border text-sm font-semibold transition-colors ${rango === r.id
              ? "border-tinta bg-tinta text-papel" : "border-linea bg-tarjeta text-tinta-suave"}`}>
            {r.texto}
          </button>
        ))}
      </div>
      {trabajo.isPending ? <Cargando /> : trabajo.error ? <ErrorCarga error={trabajo.error} alReintentar={() => void trabajo.refetch()} /> : t && (
        <>
          <Resumen trabajo={t} />
          <PorServicio trabajo={t} />
          <Lista trabajo={t} abrir={setAbierto} />
        </>
      )}
      <Dialogo abierto={!!hecho} hoja titulo="Detalle del servicio" alCerrar={() => setAbierto(null)}
        pie={<Boton variante="secundario" onClick={() => setAbierto(null)}>Cerrar</Boton>}>
        {hecho && t && <Detalle hecho={hecho} zona={t.zonaHoraria} />}
      </Dialogo>
    </div>
  );
}

function Resumen({ trabajo: t }: { trabajo: MiTrabajo }) {
  const r = t.resumen;
  return (
    <section className="panel-destacado flex flex-col gap-1 rounded-3xl px-5 py-5">
      <p className="text-sm font-bold">{t.rango === "hoy" ? "Me toca hoy" : `Me toca · ${t.etiqueta}`}</p>
      <p className="font-cifra text-5xl">{r.comisionTexto}</p>
      <p className="text-xs font-semibold opacity-85">{plural(r.servicios, "servicio", "servicios")} · cobrado a clientes {r.cobradoTexto}</p>
      <dl className="mt-3 grid grid-cols-3 gap-2">
        {[["Efectivo", r.efectivoTexto], ["QR", r.qrTexto], ["Por atender", String(r.porAtender)]].map(([k, v]) => (
          <div key={k} className="rounded-xl bg-black/10 px-3 py-2">
            <dt className="text-[11px] font-bold opacity-80">{k}</dt>
            <dd className="font-cifra text-lg">{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function PorServicio({ trabajo: t }: { trabajo: MiTrabajo }) {
  if (!t.porServicio.length) return null;
  const mayor = Math.max(1, ...t.porServicio.map((s) => s.comisionCentavos));
  const r = t.resumen;
  return (
    <section className="rounded-2xl border border-linea bg-tarjeta px-4 py-3">
      <h2 className="text-sm font-bold">Por tipo de servicio</h2>
      <ul className="mt-1 flex flex-col">
        {t.porServicio.map((s) => (
          <li key={s.servicio} className="border-b border-linea py-2.5 last:border-0">
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 font-semibold break-words">{s.servicio}</span>
              <span className="shrink-0 font-cifra text-base tabular-nums">{s.comisionTexto}</span>
            </div>
            <p className="text-xs text-tinta-tenue">
              {plural(s.cantidad, "servicio", "servicios")}{s.rapidas > 0 && ` · ${s.rapidas} por registro rápido`} · cobrado {s.cobradoTexto}
            </p>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-papel" aria-hidden>
              <div className="h-full rounded-full bg-acento" style={{ width: `${Math.max(4, (s.comisionCentavos / mayor) * 100)}%` }} />
            </div>
          </li>
        ))}
      </ul>
      <p className="border-t border-linea pt-2.5 text-xs text-tinta-suave">
        {plural(r.conCita, "con cita", "con cita")} · {plural(r.rapidas, "registro rápido", "registros rápidos")}
        {r.noVinieron > 0 && ` · ${plural(r.noVinieron, "cliente no vino", "clientes no vinieron")}`}
      </p>
    </section>
  );
}

function Lista({ trabajo: t, abrir }: { trabajo: MiTrabajo; abrir: (id: string) => void }) {
  const varios = t.rango !== "hoy";
  const hora = (iso: string) => {
    const local = instanteALocal(iso, t.zonaHoraria);
    return varios ? `${local.slice(8, 10)}/${local.slice(5, 7)} ${local.slice(11)}` : local.slice(11);
  };
  if (!t.hechos.length && !t.porAtender.length) {
    return <p className="rounded-2xl border border-linea bg-tarjeta px-4 py-3 text-sm text-tinta-suave">
      {t.rango === "hoy" ? "Hoy todavía no hay servicios." : "No hay servicios en estos días."}
    </p>;
  }
  return (
    <section className="rounded-2xl border border-linea bg-tarjeta px-4 py-2">
      <h2 className="pt-2 text-sm font-bold">Servicio por servicio</h2>
      <ul className="flex flex-col">
        {t.hechos.map((h) => (
          <li key={h.id} className="border-b border-linea last:border-0">
            <button type="button" onClick={() => abrir(h.id)} className="flex w-full items-center gap-3 py-2.5 text-left">
              <span className={`shrink-0 text-xs font-bold text-tinta-suave tabular-nums ${varios ? "w-20" : "w-11"}`}>{hora(h.inicio)}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold break-words">{h.servicio}</span>
                <span className="block text-xs text-tinta-tenue">{h.cliente ?? "Cliente de paso"}</span>
                <span className="mt-1 flex flex-wrap gap-1">
                  {h.rapida && <Insignia tono="acento">Registro rápido</Insignia>}
                  <Insignia tono={h.metodo === "QR" ? "neutro" : "exito"}>{h.metodo === "QR" ? "QR" : "Efectivo"}</Insignia>
                  {h.adelantoCentavos > 0 && <Insignia tono="neutro">Adelanto {h.adelantoTexto}</Insignia>}
                  {h.perdidaCentavos > 0 && <Insignia tono="peligro">Devuelto</Insignia>}
                </span>
              </span>
              <span className="shrink-0 text-right">
                <span className="block font-cifra text-base text-exito tabular-nums">+{h.comisionTexto}</span>
                <span className="block text-[11px] text-tinta-tenue">de {h.cobradoTexto}</span>
              </span>
            </button>
          </li>
        ))}
        {t.porAtender.map((c) => (
          <li key={c.id} className="flex items-center gap-3 border-b border-linea py-2.5 last:border-0">
            <span className={`shrink-0 text-xs font-bold text-tinta-suave tabular-nums ${varios ? "w-20" : "w-11"}`}>{hora(c.inicio)}</span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold break-words">{c.servicio}</span>
              <span className="block text-xs text-tinta-tenue">{c.cliente ?? "Cliente"}</span>
              <span className="mt-1 flex"><Insignia tono="alerta">Por atender</Insignia></span>
            </span>
            <span className="shrink-0 text-xs text-tinta-tenue">{c.precioTexto}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Detalle({ hecho: h, zona }: { hecho: ServicioHecho; zona: string }) {
  const local = instanteALocal(h.inicio, zona);
  const filas: [string, string, boolean?][] = [
    ["Precio del servicio", h.precioTexto],
    ...(h.descuentoCentavos > 0 ? [["Descuento", `− ${h.descuentoTexto}`] as [string, string]] : []),
    ["Pagó el cliente", `${h.cobradoTexto} ${h.metodo === "QR" ? "por QR" : "en efectivo"}`],
    ...(h.adelantoCentavos > 0 ? [["De eso, adelanto por QR", h.adelantoTexto] as [string, string]] : []),
    ["Tu comisión", `${h.porcentajeComision} %`],
    ...(h.perdidaCentavos > 0 ? [["Perdiste por devolución", `− ${h.perdidaTexto}`] as [string, string]] : []),
    ["Te toca", h.comisionTexto, true],
  ];
  return (
    <div className="flex flex-col gap-3">
      <div>
        <p className="text-xs font-bold tracking-[0.12em] text-acento-oscuro uppercase">
          {h.rapida ? "Registro rápido" : "Con cita"} · {local.slice(8, 10)}/{local.slice(5, 7)} {local.slice(11)}
        </p>
        <p className="mt-1 text-lg font-bold">{h.servicio} · {h.cliente ?? "Cliente de paso"}</p>
      </div>
      <dl className="rounded-xl border border-linea px-3">
        {filas.map(([k, v, fuerte]) => (
          <div key={k} className="flex justify-between gap-3 border-b border-linea py-2 text-sm last:border-0">
            <dt className="text-tinta-suave">{k}</dt>
            <dd className={fuerte ? "font-cifra text-base text-exito" : "font-semibold"}>{v}</dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-tinta-tenue">Se suma a tu pago del periodo. El monto final queda fijo cuando el dueño cierra el periodo.</p>
    </div>
  );
}
