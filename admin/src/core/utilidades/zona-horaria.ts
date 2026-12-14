/** Partes de fecha y hora de un instante, vistas en una zona horaria. */
function partes(instante: Date, zona: string) {
  const f = new Intl.DateTimeFormat("en-US", {
    timeZone: zona,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
  const p = Object.fromEntries(f.formatToParts(instante).map((x) => [x.type, x.value]));
  return { anio: Number(p.year), mes: Number(p.month), dia: Number(p.day), hora: Number(p.hour), minuto: Number(p.minute) };
}

/**
 * "2026-12-20T09:00" escrito en la hora de la barbería -> instante ISO.
 * Funciona con cualquier zona (no depende de la del navegador de quien usa el panel).
 */
export function localAInstante(fechaHora: string, zona: string): string {
  const [fecha, hora = "00:00"] = fechaHora.split("T");
  const [anio, mes, dia] = (fecha ?? "").split("-").map(Number);
  const [h, m] = hora.split(":").map(Number);
  const comoUtc = Date.UTC(anio!, mes! - 1, dia!, h!, m!);
  // Diferencia entre lo que esa zona muestra para ese instante y lo que queríamos; se corrige dos veces por los cambios de horario.
  let instante = comoUtc;
  for (let i = 0; i < 2; i++) {
    const v = partes(new Date(instante), zona);
    const visto = Date.UTC(v.anio, v.mes - 1, v.dia, v.hora, v.minuto);
    instante += comoUtc - visto;
  }
  return new Date(instante).toISOString();
}

/** Instante -> "2026-12-20T09:00" en la hora de la barbería (para inputs datetime-local). */
export function instanteALocal(iso: string, zona: string): string {
  const v = partes(new Date(iso), zona);
  const d2 = (n: number) => String(n).padStart(2, "0");
  return `${v.anio}-${d2(v.mes)}-${d2(v.dia)}T${d2(v.hora)}:${d2(v.minuto)}`;
}

/** "sáb 20 dic, 09:00" en la zona de la barbería. */
export function fechaCorta(iso: string, zona: string): string {
  return new Intl.DateTimeFormat("es-BO", { timeZone: zona, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .format(new Date(iso))
    .replace(/\./g, "");
}
