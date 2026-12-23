import type { ReactNode } from "react";
import { sumarDias } from "../../core/utilidades/citas";
import { Boton } from "../../ui/componentes/Boton";
import { Insignia } from "../../ui/componentes/Insignia";

export const vistasAgenda = [{ id: "semana", texto: "Semana" }, { id: "dia", texto: "Día" }, { id: "lista", texto: "Lista" }] as const;
export type VistaAgenda = typeof vistasAgenda[number]["id"];
export const fechaUTC = (fecha: string) => new Date(`${fecha}T12:00:00Z`);
export const formatoDiaAgenda = new Intl.DateTimeFormat("es-BO", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const formatoMes = new Intl.DateTimeFormat("es-BO", { month: "long", year: "numeric", timeZone: "UTC" });
const formatoSemana = new Intl.DateTimeFormat("es-BO", { day: "numeric", month: "short", timeZone: "UTC" });

interface Props {
  tituloId: string;
  nivel?: "h2" | "h3";
  fecha: string;
  hoy: string;
  dias: string[];
  vista: VistaAgenda;
  cambiarFecha: (fecha?: string) => void;
  cambiarVista: (vista: VistaAgenda) => void;
  children?: ReactNode;
}

export function BarraAgenda({ tituloId, nivel: Titulo = "h2", fecha, hoy, dias, vista, cambiarFecha, cambiarVista, children }: Props) {
  const semanal = vista === "semana";
  const salto = semanal ? 7 : 1;
  return (
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-2xl border border-linea bg-tarjeta px-3 py-3 sm:px-4">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <Boton variante="secundario" className="min-h-11" onClick={() => cambiarFecha()}>Hoy</Boton>
        <Boton variante="secundario" className="min-h-11 min-w-11 px-2" onClick={() => cambiarFecha(sumarDias(fecha, -salto))}
          aria-label={semanal ? "Semana anterior" : "Día anterior"}>←</Boton>
        <Boton variante="secundario" className="min-h-11 min-w-11 px-2" onClick={() => cambiarFecha(sumarDias(fecha, salto))}
          aria-label={semanal ? "Semana siguiente" : "Día siguiente"}>→</Boton>
        <div className="min-w-0 max-sm:w-full sm:ml-2">
          <Titulo id={tituloId} className="font-editorial text-xl first-letter:uppercase sm:text-2xl">
            {(semanal ? formatoMes : formatoDiaAgenda).format(fechaUTC(fecha))}
          </Titulo>
          {semanal ? (
            <p className="text-xs text-tinta-suave">{formatoSemana.formatRange(fechaUTC(dias[0] ?? fecha), fechaUTC(dias.at(-1) ?? fecha))}</p>
          ) : fecha === hoy && <Insignia tono="acento">Hoy</Insignia>}
        </div>
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {children}
        <div role="group" aria-label="Vista de la agenda" className="flex flex-wrap gap-1 rounded-xl bg-papel p-1">
          {vistasAgenda.map(({ id, texto }) => (
            <button key={id} type="button" aria-pressed={vista === id} onClick={() => cambiarVista(id)}
              className="inline-flex min-h-10 items-center rounded-lg px-3 text-sm font-medium text-tinta-suave hover:bg-tarjeta aria-pressed:bg-tarjeta aria-pressed:font-bold aria-pressed:text-acento-oscuro">
              {texto}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
