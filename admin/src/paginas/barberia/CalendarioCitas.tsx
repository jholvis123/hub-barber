import type { BarberoAdmin, CitaAgenda } from "@bar/shared";
import { useLayoutEffect, useMemo, useRef, type CSSProperties } from "react";
import { intervaloLocal, repartirBloques } from "../../core/utilidades/calendario-agenda";
import { ESTADOS_CITA } from "../../core/utilidades/citas";

const ALTO_HORA = 64;
const ANCHO_HORA = 56;
const horas = Array.from({ length: 24 }, (_, hora) => hora);
const nombreDia = new Intl.DateTimeFormat("es-BO", { weekday: "short", timeZone: "UTC" });
const diaCompleto = new Intl.DateTimeFormat("es-BO", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

const tonos = {
  PENDIENTE: "border-alerta/30 bg-alerta-suave text-alerta",
  CONFIRMADA: "border-acento/30 bg-acento-suave text-acento-oscuro",
  COMPLETADA: "border-exito/30 bg-exito-suave text-exito",
  NO_ASISTIO: "border-peligro/25 bg-peligro-suave text-peligro",
  CANCELADA: "border-linea bg-papel text-tinta-suave",
};

type CitaCalendario = Pick<CitaAgenda, "id" | "inicio" | "fin" | "estado"> & {
  cliente: Pick<CitaAgenda["cliente"], "nombre">;
  servicio: Pick<CitaAgenda["servicio"], "nombre">;
  barbero?: Pick<CitaAgenda["barbero"], "id" | "nombre">;
};
type CitaLocal = ReturnType<typeof intervaloLocal> & { cita: CitaCalendario };
const sinBarberos: BarberoAdmin[] = [];
interface Props {
  citas: CitaCalendario[];
  barberos?: BarberoAdmin[];
  barberoId?: string;
  agendaPersonal?: string;
  dias: string[];
  fecha: string;
  hoy: string;
  zona: string;
  abrirCita: (id: string, origen: HTMLButtonElement) => void;
  abrirDia: (fecha: string) => void;
}

export function CalendarioCitas({ citas, barberos = sinBarberos, barberoId, agendaPersonal, dias, fecha, hoy, zona, abrirCita, abrirDia }: Props) {
  const semana = dias.length > 1;
  const contenedor = useRef<HTMLDivElement>(null);
  const diaSeleccionado = useRef<HTMLButtonElement>(null);
  const colocado = useRef(false);
  const locales = useMemo(() => citas.map((cita) => ({ ...intervaloLocal(cita, zona), cita })), [citas, zona]);
  const columnas = useMemo(() => {
    const columnas = new Map<string, { nombre: string; citas: CitaLocal[] }>();
    if (semana) {
      for (const dia of dias) columnas.set(dia, { nombre: dia, citas: [] });
    } else if (agendaPersonal) {
      columnas.set("", { nombre: agendaPersonal, citas: [] });
    } else {
      for (const barbero of barberos) {
        if (barberoId ? barbero.id === barberoId : barbero.activo) {
          columnas.set(barbero.id, { nombre: barbero.nombre, citas: [] });
        }
      }
    }

    for (const local of locales) {
      const barbero = local.cita.barbero;
      const clave = semana ? local.fecha : barbero?.id ?? "";
      if (!semana && barbero && !columnas.has(clave)) columnas.set(clave, { nombre: barbero.nombre, citas: [] });
      columnas.get(clave)?.citas.push(local);
    }
    if (!columnas.size) columnas.set("", { nombre: barberoId ? "Barbero seleccionado" : "Citas", citas: [] });
    return [...columnas.entries()];
  }, [agendaPersonal, barberoId, barberos, dias, locales, semana]);

  const primera = locales.find((c) => c.fecha === fecha) ?? locales[0];
  const saltoInicial = primera ? Math.max(0, Math.floor(primera.desde / 60) - 1) : 8;

  useLayoutEffect(() => {
    if (!contenedor.current || colocado.current) return;
    colocado.current = true;
    contenedor.current.scrollTop = saltoInicial * ALTO_HORA;
    if (diaSeleccionado.current) {
      const diferencia = diaSeleccionado.current.getBoundingClientRect().left - contenedor.current.getBoundingClientRect().left;
      contenedor.current.scrollLeft = Math.max(0, diferencia - ANCHO_HORA);
    }
  }, [saltoInicial]);

  const columnasCSS = `${ANCHO_HORA}px repeat(${columnas.length}, minmax(${semana ? "6.75rem" : "9.5rem"}, 1fr))`;
  const cuadrilla = {
    height: horas.length * ALTO_HORA,
    backgroundImage: "linear-gradient(to bottom, var(--color-linea) 1px, transparent 1px)",
    backgroundSize: `100% ${ALTO_HORA}px`,
  };

  return (
    <div ref={contenedor} role="region" aria-label={semana ? "Calendario semanal con horas" : agendaPersonal ? "Calendario diario con horas" : "Calendario diario por barbero"}
      tabIndex={0} className="isolate max-h-[min(67dvh,52rem)] overflow-auto overscroll-x-contain rounded-2xl border border-linea bg-tarjeta [scrollbar-gutter:stable]">
      <div className="grid w-full min-w-min" style={{ gridTemplateColumns: columnasCSS }}>
        <div aria-hidden="true" className="sticky top-0 left-0 z-30 grid min-h-15 place-items-center border-r border-b border-linea bg-papel text-xs font-semibold text-tinta-suave">Hora</div>
        {columnas.map(([clave, columna]) => (
          semana ? (
            <button key={clave} type="button" ref={clave === fecha ? diaSeleccionado : undefined} aria-current={clave === hoy ? "date" : undefined}
              aria-label={`Abrir ${diaCompleto.format(new Date(`${clave}T12:00:00Z`))}`}
              onClick={() => abrirDia(clave)}
              className="sticky top-0 z-20 flex min-h-18 flex-col items-center justify-center gap-1 border-r border-b border-linea bg-papel px-2 py-2 text-tinta hover:bg-acento-suave">
              <span className="text-[0.65rem] font-semibold tracking-wide text-tinta-suave uppercase">{nombreDia.format(new Date(`${clave}T12:00:00Z`))}</span>
              <span className={`grid size-9 place-items-center rounded-full text-xl leading-none tabular-nums ${clave === hoy ? "bg-acento font-semibold text-sobre-acento" : clave === fecha ? "bg-acento-suave font-semibold text-acento-oscuro" : ""}`}>
                {Number(clave.slice(-2))}
              </span>
            </button>
          ) : (
            <div key={clave} className="sticky top-0 z-20 flex min-h-15 min-w-0 items-center justify-between gap-2 border-b border-linea bg-papel px-3">
              <span className="truncate text-sm font-semibold" title={columna.nombre}>{columna.nombre}</span>
              <span className="shrink-0 rounded-md bg-tarjeta px-1.5 py-0.5 text-xs font-semibold text-tinta-suave"
                aria-label={`${columna.citas.length} citas`}>{columna.citas.length}</span>
            </div>
          )
        ))}
        <div aria-hidden="true" className="sticky left-0 z-10 border-r border-linea bg-tarjeta text-right text-[0.65rem] text-tinta-suave tabular-nums">
          {horas.map((hora) => <div key={hora} style={{ height: ALTO_HORA }} className="border-t border-linea px-1.5 pt-1">{String(hora).padStart(2, "0")}:00</div>)}
        </div>
        {columnas.map(([clave, columna]) => (
          <div key={clave} className="relative min-w-0 border-r border-linea/65 last:border-r-0" style={cuadrilla}>
            {repartirBloques(columna.citas, 20).map(({ cita: local, carril, carriles, hastaVisual }) => (
              <BloqueCita key={local.cita.id} local={local} carril={carril} carriles={carriles}
                hastaVisual={hastaVisual} mostrarBarbero={semana} abrirCita={abrirCita} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function BloqueCita({ local, carril, carriles, hastaVisual, mostrarBarbero, abrirCita }: {
  local: CitaLocal;
  carril: number;
  carriles: number;
  hastaVisual: number;
  mostrarBarbero: boolean;
  abrirCita: Props["abrirCita"];
}) {
  const { cita, desde, horaInicio, horaFin } = local;
  const nombre = cita.cliente.nombre ?? "Cliente sin nombre";
  const alto = (hastaVisual - desde) * ALTO_HORA / 60;
  const detalle = `${horaInicio} a ${horaFin}, ${nombre}, ${cita.servicio.nombre}${cita.barbero ? `, con ${cita.barbero.nombre}` : ""}, ${ESTADOS_CITA[cita.estado].texto}`;
  const posicion: CSSProperties = {
    insetBlockStart: desde * ALTO_HORA / 60,
    blockSize: alto - 1,
    insetInlineStart: `calc(${carril * 100 / carriles}% + 2px)`,
    inlineSize: `calc(${100 / carriles}% - 4px)`,
  };

  return (
    <button type="button" aria-label={detalle} title={detalle} onClick={(e) => abrirCita(cita.id, e.currentTarget)} style={posicion}
      className={`absolute flex min-w-0 flex-col justify-center overflow-hidden rounded-md border px-1.5 text-left text-xs leading-tight hover:brightness-95 focus-visible:z-2 ${tonos[cita.estado]}`}>
      <span className={`w-full truncate font-semibold ${cita.estado === "CANCELADA" ? "line-through" : ""}`}>{nombre}</span>
      {alto >= 27 && <span className="w-full truncate text-[0.63rem] tabular-nums">{horaInicio} · {(mostrarBarbero && cita.barbero?.nombre) || cita.servicio.nombre}</span>}
      {alto >= 54 && <span className="w-full truncate text-[0.63rem]">{ESTADOS_CITA[cita.estado].texto}</span>}
    </button>
  );
}
