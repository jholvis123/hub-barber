import type { CajaPanel, CitaPorCobrar } from "@bar/shared";
import { useState, type FormEvent } from "react";
import { useAbrirCaja, useCaja, useReabrirCaja } from "../../core/consultas/caja";
import { entradaACentavos, formatearDinero } from "../../core/utilidades/dinero";
import { instanteALocal } from "../../core/utilidades/zona-horaria";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { Cargando, ErrorCarga } from "../../ui/componentes/Estados";
import { useBarberiaActual } from "../barberia/MarcoBarberia";
import { HojaCerrarCaja } from "./HojaCerrarCaja";
import { HojaCerrarCita, type CitaACerrar } from "./HojaCerrarCita";
import { HojaSalida } from "./HojaSalida";
import { PagosPorVerificar } from "../adelantos/PagosPorVerificar";

/** La caja de efectivo del día: lo que debe haber, lo que falta cobrar y cada movimiento. */
export function PaginaCaja() {
  const b = useBarberiaActual();
  const vista = useCaja(b.id);
  const [hoja, setHoja] = useState<"salida" | "cierre" | null>(null);
  const [cobrando, setCobrando] = useState<CitaACerrar | null>(null);

  if (vista.isPending) return <Cargando />;
  if (vista.error) return <ErrorCarga error={vista.error} alReintentar={() => void vista.refetch()} />;
  const { caja, porCobrar } = vista.data;
  const hora = (iso: string) => instanteALocal(iso, b.zonaHoraria).slice(11);
  const cobrar = (c: CitaPorCobrar) =>
    setCobrando({ reservaId: c.reservaId, cliente: c.cliente.nombre ?? "Cliente", servicio: c.servicio.nombre, hora: hora(c.inicio), precioCentavos: c.precioCentavos, barbero: c.barbero, adelantoCentavos: c.adelantoCentavos ?? 0 });

  return (
    <div className="flex flex-col gap-5">
      <header>
        <p className="text-xs font-bold tracking-[0.12em] text-acento-oscuro uppercase">
          {caja?.abierta ? `Abierta ${hora(caja.abiertaEn)}${caja.abiertaPor ? ` · ${caja.abiertaPor}` : ""}` : caja ? "Cerrada" : "Sin abrir"}
        </p>
        <h1 className="panel-titulo">Caja de hoy</h1>
      </header>

      <PagosPorVerificar barberiaId={b.id} />

      {caja?.abierta ? <CajaAbierta caja={caja} /> : caja ? <CajaCerrada caja={caja} hora={hora} /> : null}
      {!caja?.abierta && <AbrirCaja barberiaId={b.id} moneda={b.moneda} />}

      <ListaPorCobrar porCobrar={porCobrar} hora={hora} alCobrar={cobrar} />

      {caja && caja.movimientos.length > 0 && <Movimientos caja={caja} />}

      {caja?.abierta && (
        <div className="sticky bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-10 grid grid-cols-[1fr_1.4fr] gap-2.5">
          <Boton variante="secundario" onClick={() => setHoja("salida")} className="min-h-13 bg-tarjeta">Salida de caja</Boton>
          <Boton onClick={() => setHoja("cierre")} className="min-h-13">Cerrar caja</Boton>
        </div>
      )}

      {hoja === "salida" && caja && <HojaSalida barberiaId={b.id} caja={caja} moneda={b.moneda} alCerrar={() => setHoja(null)} />}
      {hoja === "cierre" && caja && (
        <HojaCerrarCaja barberiaId={b.id} caja={caja} moneda={b.moneda} pendientes={porCobrar.length} alCerrar={() => setHoja(null)} />
      )}
      {cobrando && <HojaCerrarCita barberiaId={b.id} moneda={b.moneda} cita={cobrando} alCerrar={() => setCobrando(null)} />}
    </div>
  );
}

function CajaAbierta({ caja }: { caja: CajaPanel }) {
  return (
    <section className="panel-destacado flex flex-col gap-3 rounded-3xl px-5 py-5">
      <div>
        <p className="text-sm font-bold">Efectivo que debe haber en caja</p>
        <p className="mt-1 font-cifra text-5xl">{caja.textos.esperado}</p>
        <p className="mt-1 text-xs font-semibold opacity-85">Incluye {caja.textos.inicial} de cambio con el que se abrió.</p>
      </div>
      <dl className="grid grid-cols-3 gap-2">
        {[
          ["Efectivo", caja.textos.efectivo],
          ["QR", caja.textos.qr],
          ["Salidas", caja.textos.salidas],
        ].map(([titulo, valor]) => (
          <div key={titulo} className="min-w-0 rounded-2xl bg-black/15 px-3 py-2">
            <dt className="text-xs font-bold">{titulo}</dt>
            <dd className="mt-0.5 font-cifra text-xl">{valor}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function CajaCerrada({ caja, hora }: { caja: CajaPanel; hora: (iso: string) => string }) {
  const dif = caja.diferenciaCentavos ?? 0;
  const titulo = dif === 0 ? "Cuadra" : `${dif < 0 ? "Faltan" : "Sobran"} ${caja.textos.diferencia}`;
  const color = dif === 0 ? "text-exito" : dif < 0 ? "text-peligro" : "text-alerta";
  return (
    <section className="flex flex-col gap-3 rounded-3xl border border-linea bg-tarjeta px-5 py-5">
      <p className="text-sm font-semibold text-tinta-suave">
        Cerrada a las {caja.cerradaEn ? hora(caja.cerradaEn) : "—"}{caja.cerradaPor ? ` · ${caja.cerradaPor}` : ""}
      </p>
      <p className={`font-cifra text-4xl ${color}`}>{titulo}</p>
      <dl className="flex flex-col text-sm">
        {[
          ["Cobros", String(caja.cobros)],
          ["Efectivo cobrado", caja.textos.efectivo],
          ["QR", caja.textos.qr],
          ["Salidas", `− ${caja.textos.salidas}`],
          ["Debía haber", caja.textos.esperado],
          ["Contaron", caja.textos.contado ?? "—"],
        ].map(([k, v]) => (
          <div key={k} className="flex justify-between gap-3 border-b border-linea py-2.5 last:border-0">
            <dt className="text-tinta-suave">{k}</dt>
            <dd className="font-bold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <BotonReabrir />
    </section>
  );
}

function BotonReabrir() {
  const b = useBarberiaActual();
  const reabrir = useReabrirCaja(b.id);
  return (
    <Boton
      variante="secundario"
      cargando={reabrir.isPending}
      onClick={() => reabrir.mutate(undefined, { onSuccess: () => avisar("La caja se abrió otra vez."), onError: avisarError })}
    >
      Volver a abrir esta caja
    </Boton>
  );
}

function AbrirCaja({ barberiaId, moneda }: { barberiaId: string; moneda: string }) {
  const abrir = useAbrirCaja(barberiaId);
  const [inicial, setInicial] = useState("");
  const centavos = inicial.trim() === "" ? 0 : entradaACentavos(inicial);
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    if (centavos === null) return;
    abrir.mutate(centavos, { onSuccess: () => avisar(`Caja abierta con ${formatearDinero(centavos, moneda)} de cambio.`), onError: avisarError });
  };
  return (
    <form onSubmit={enviar} className="flex flex-col gap-3 rounded-3xl border border-linea bg-tarjeta px-5 py-5">
      <h2 className="text-base font-bold">Abrir caja</h2>
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold text-tinta-suave">¿Con cuánto cambio empiezas? ({moneda})</span>
        <input
          inputMode="decimal"
          placeholder="0"
          value={inicial}
          onChange={(e) => setInicial(e.target.value)}
          className="min-h-12 rounded-xl border border-linea bg-papel px-3.5 text-xl font-bold tabular-nums"
        />
      </label>
      {centavos === null && <p className="text-xs text-peligro">Escribe un monto válido, por ejemplo 100 o 50,50.</p>}
      <Boton type="submit" cargando={abrir.isPending} disabled={centavos === null} className="min-h-12">Abrir caja</Boton>
    </form>
  );
}

function ListaPorCobrar({ porCobrar, hora, alCobrar }: { porCobrar: CitaPorCobrar[]; hora: (iso: string) => string; alCobrar: (c: CitaPorCobrar) => void }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-base font-bold">Por cobrar · {porCobrar.length}</h2>
      {porCobrar.length === 0 ? (
        <p className="rounded-2xl bg-tarjeta px-4 py-3 text-center text-sm text-tinta-suave">
          Todo cobrado. Aquí aparecen las citas marcadas como atendidas que aún no se cobran.
        </p>
      ) : (
        porCobrar.map((c) => (
          <article key={c.reservaId} className="flex items-center gap-3 rounded-2xl border border-acento/40 bg-tarjeta px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold">{c.cliente.nombre ?? "Cliente"}</p>
              <p className="truncate text-sm text-tinta-suave">{c.servicio.nombre} · {c.barbero.nombre} · {hora(c.inicio)} · {c.precioTexto}</p>
            </div>
            <Boton onClick={() => alCobrar(c)}>Cobrar</Boton>
          </article>
        ))
      )}
    </section>
  );
}

function Movimientos({ caja }: { caja: CajaPanel }) {
  const chip = (m: CajaPanel["movimientos"][number]) =>
    m.tipo === "salida"
      ? { texto: "SALIDA", clase: "bg-peligro-suave text-peligro" }
      : m.metodo === "QR"
        ? { texto: "QR", clase: "bg-tinta/10 text-tinta-suave" }
        : { texto: "EFECTIVO", clase: "bg-acento-suave text-acento-oscuro" };
  return (
    <section className="rounded-2xl border border-linea bg-tarjeta px-4 py-1.5">
      <h2 className="py-2 text-base font-bold">Movimientos</h2>
      <ul>
        {caja.movimientos.map((m) => {
          const c = chip(m);
          return (
            <li key={`${m.tipo}-${m.id}`} className="flex items-center gap-3 border-t border-linea py-2.5">
              <span className={`min-w-16 rounded-lg px-2 py-1 text-center text-[0.68rem] font-extrabold tracking-wide ${c.clase}`}>{c.texto}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold">{m.titulo}</p>
                <p className="truncate text-xs text-tinta-suave">{m.detalle}</p>
              </div>
              <span className={`text-sm font-extrabold tabular-nums ${m.tipo === "salida" ? "text-peligro" : ""}`}>
                {m.tipo === "salida" ? "− " : "+ "}{m.montoTexto}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
