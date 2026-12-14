import type { HorarioDisponible } from "@bar/shared";

/** "AAAA-MM-DD" de hoy en la zona horaria de la barbería (no la del teléfono del cliente). */
export function hoyEnZona(zona: string, ahora = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: zona, year: "numeric", month: "2-digit", day: "2-digit" }).format(ahora);
}

export function sumarDias(fecha: string, dias: number): string {
  const [a, m, d] = fecha.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(a, m - 1, d + dias)).toISOString().slice(0, 10);
}

function comoFechaUtc(fecha: string): Date {
  const [a, m, d] = fecha.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(a, m - 1, d, 12));
}

const formato = (opciones: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("es-BO", { timeZone: "UTC", ...opciones });

export interface DiaCalendario {
  fecha: string;
  /** "jue" */
  diaCorto: string;
  /** 3 */
  numero: number;
  /** "diciembre" */
  mes: string;
  esHoy: boolean;
}

/** Los próximos N días a partir de hoy (en la zona de la barbería). */
export function proximosDias(zona: string, cantidad: number, ahora = new Date()): DiaCalendario[] {
  const hoy = hoyEnZona(zona, ahora);
  return Array.from({ length: cantidad }, (_, i) => {
    const fecha = sumarDias(hoy, i);
    const f = comoFechaUtc(fecha);
    return {
      fecha,
      diaCorto: formato({ weekday: "short" }).format(f).replace(".", ""),
      numero: f.getUTCDate(),
      mes: formato({ month: "long" }).format(f),
      esHoy: i === 0,
    };
  });
}

/** "jueves 3 de diciembre" */
export function fechaLarga(fecha: string): string {
  return formato({ weekday: "long", day: "numeric", month: "long" }).format(comoFechaUtc(fecha)).replace(",", "");
}

export type Momento = "Mañana" | "Tarde" | "Noche";

/** Agrupa horarios en Mañana (<12:00), Tarde (<18:00) y Noche. */
export function agruparPorMomento(horarios: HorarioDisponible[]): { momento: Momento; horarios: HorarioDisponible[] }[] {
  const momento = (hora: string): Momento => {
    const h = Number(hora.slice(0, 2));
    return h < 12 ? "Mañana" : h < 18 ? "Tarde" : "Noche";
  };
  const grupos: { momento: Momento; horarios: HorarioDisponible[] }[] = [];
  for (const horario of horarios) {
    const m = momento(horario.hora);
    const grupo = grupos.find((g) => g.momento === m);
    if (grupo) grupo.horarios.push(horario);
    else grupos.push({ momento: m, horarios: [horario] });
  }
  return grupos;
}

/** "10:30" -> "10:30 a. m." */
export function hora12(hora: string): string {
  const [h, m] = hora.split(":").map(Number) as [number, number];
  const sufijo = h < 12 ? "a. m." : "p. m.";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${sufijo}`;
}
