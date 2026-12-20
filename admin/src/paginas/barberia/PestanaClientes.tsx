import type { ClienteResumen } from "@bar/shared";
import { useEffect, useState } from "react";
import { useCliente, useClientes } from "../../core/consultas/agenda";
import { useSumarSello } from "../../core/consultas/sellos";
import { enlaceWhatsapp, ESTADOS_CITA } from "../../core/utilidades/citas";
import { fechaCorta } from "../../core/utilidades/zona-horaria";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { Dialogo } from "../../ui/componentes/Dialogo";
import { Cargando, ErrorCarga, Vacio } from "../../ui/componentes/Estados";
import { Insignia } from "../../ui/componentes/Insignia";
import { ChipSellos, TarjetaSellosCliente } from "../clientes/TarjetaSellosCliente";
import { useBarberiaActual } from "./MarcoBarberia";

/** Clientes de la barbería: quién viene seguido y quién falta. */
export function PestanaClientes() {
  const b = useBarberiaActual();
  const [texto, setTexto] = useState("");
  const buscar = useDemorado(texto.trim(), 300);
  const clientes = useClientes(b.id, buscar);
  const [abierto, setAbierto] = useState<string | null>(null);

  return (
    <div className="flex flex-col gap-4">
      <input
        type="search"
        aria-label="Buscar cliente"
        placeholder="Buscar por nombre o teléfono…"
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        className="h-10 w-full max-w-sm rounded-lg border border-linea bg-tarjeta px-3 text-sm focus:border-acento focus:outline-none"
      />
      {clientes.isPending ? (
        <Cargando />
      ) : clientes.error ? (
        <ErrorCarga error={clientes.error} alReintentar={() => void clientes.refetch()} />
      ) : clientes.data.length === 0 ? (
        <Vacio titulo={buscar ? "Nadie coincide con la búsqueda" : "Aún no hay clientes"}>
          {!buscar && "Cada persona que reserva queda registrada aquí con su historial."}
        </Vacio>
      ) : (
        <div className={`overflow-hidden rounded-xl border border-linea bg-tarjeta ${clientes.isPlaceholderData ? "opacity-60" : ""}`}>
          <table className="w-full text-left text-sm">
            <thead className="border-b border-linea bg-papel/60 text-xs text-tinta-tenue">
              <tr>
                <th className="px-5 py-3 font-semibold">Cliente</th>
                <th className="px-3 py-3 text-right font-semibold">Vino</th>
                <th className="px-3 py-3 text-right font-semibold">Faltó</th>
                <th className="px-3 py-3 text-right font-semibold">Canceló</th>
                <th className="px-5 py-3 font-semibold">Próxima cita</th>
              </tr>
            </thead>
            <tbody>
              {clientes.data.map((c) => (
                <FilaCliente key={c.id} cliente={c} zona={b.zonaHoraria} alAbrir={() => setAbierto(c.id)} />
              ))}
            </tbody>
          </table>
        </div>
      )}
      <DetalleCliente barberiaId={b.id} zona={b.zonaHoraria} clienteId={abierto} alCerrar={() => setAbierto(null)} />
    </div>
  );
}

function FilaCliente({ cliente: c, zona, alAbrir }: { cliente: ClienteResumen; zona: string; alAbrir: () => void }) {
  return (
    <tr className="border-b border-linea last:border-0 hover:bg-papel/50">
      <td className="px-5 py-3">
        <button onClick={alAbrir} className="text-left font-semibold hover:text-acento">
          {c.nombre ?? "Sin nombre"}
        </button>
        <span className="block text-xs text-tinta-tenue">{c.telefono}</span>
        {c.tarjeta && (c.tarjeta.sellos > 0 || c.tarjeta.canjes > 0) && (
          <span className="mt-1 block">
            <ChipSellos tarjeta={c.tarjeta} />
          </span>
        )}
      </td>
      <td className="px-3 py-3 text-right tabular-nums">{c.citas.completadas}</td>
      <td className="px-3 py-3 text-right tabular-nums">
        {c.citas.noAsistio > 0 ? <Insignia tono="peligro">{c.citas.noAsistio}</Insignia> : 0}
      </td>
      <td className="px-3 py-3 text-right tabular-nums">{c.citas.canceladas}</td>
      <td className="px-5 py-3 text-xs">{c.proximaCita ? fechaCorta(c.proximaCita, zona) : <span className="text-tinta-tenue">—</span>}</td>
    </tr>
  );
}

function DetalleCliente({ barberiaId, zona, clienteId, alCerrar }: { barberiaId: string; zona: string; clienteId: string | null; alCerrar: () => void }) {
  const detalle = useCliente(barberiaId, clienteId);
  const sumar = useSumarSello(barberiaId);
  const c = detalle.data;
  const sumarSello = () =>
    sumar.mutate(c!.id, {
      onSuccess: ({ tarjeta: t }) =>
        avisar(t.premioListo ? `Sello sumado: ${t.sellos}/${t.meta}. ¡Premio listo!` : `Sello sumado: ${t.sellos}/${t.meta}.`),
      onError: avisarError,
    });
  return (
    <Dialogo abierto={clienteId !== null} alCerrar={alCerrar} titulo={c?.nombre ?? "Cliente"}>
      {detalle.isPending ? (
        <Cargando />
      ) : detalle.error ? (
        <ErrorCarga error={detalle.error} />
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="tabular-nums">{c!.telefono}</span>
            <a href={enlaceWhatsapp(c!.telefono)} target="_blank" rel="noreferrer" className="font-semibold text-acento hover:underline">
              Escribir por WhatsApp ↗
            </a>
          </div>
          <p className="text-sm text-tinta-suave">
            {c!.citas.total} citas: {c!.citas.completadas} atendidas, {c!.citas.noAsistio} faltas, {c!.citas.canceladas} canceladas
            {c!.citas.proximas > 0 && `, ${c!.citas.proximas} por venir`}.
          </p>
          {c!.tarjeta && (
            <TarjetaSellosCliente tarjeta={c!.tarjeta}>
              <Boton variante="secundario" onClick={sumarSello} cargando={sumar.isPending} className="self-start">
                Sumar sello a mano
              </Boton>
              <p className="-mt-1 text-xs text-tinta-tenue">Para una visita sin reserva. Las citas cobradas suman solas.</p>
            </TarjetaSellosCliente>
          )}
          <ul className="max-h-80 divide-y divide-linea overflow-y-auto rounded-lg border border-linea">
            {c!.historial.map((h) => (
              <li key={h.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                <span className="w-36 shrink-0 text-xs tabular-nums">{fechaCorta(h.inicio, zona)}</span>
                <span className="min-w-0 flex-1 truncate">
                  {h.servicio} <span className="text-tinta-tenue">con {h.barbero}</span>
                </span>
                <span className="text-xs tabular-nums">{h.precioTexto}</span>
                <Insignia tono={ESTADOS_CITA[h.estado].tono}>{ESTADOS_CITA[h.estado].texto}</Insignia>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Dialogo>
  );
}

/** Devuelve el valor después de que deja de cambiar por `ms` (para no buscar en cada tecla). */
function useDemorado<T>(valor: T, ms: number): T {
  const [demorado, setDemorado] = useState(valor);
  useEffect(() => {
    const t = setTimeout(() => setDemorado(valor), ms);
    return () => clearTimeout(t);
  }, [valor, ms]);
  return demorado;
}
