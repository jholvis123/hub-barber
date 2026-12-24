import { diaSemana, etiquetaHora, fechaLocal, minutoLocal, sumarDias } from "../compartido/zona-horaria.js";

/** Lunes primero, como se lee un horario en Bolivia. */
export const DIAS_FICHA = ["lunes", "martes", "miercoles", "jueves", "viernes", "sabado", "domingo"] as const;
export type DiaFicha = typeof DIAS_FICHA[number];
export const NOMBRE_DIA: Record<DiaFicha, string> = {
  lunes: "lunes", martes: "martes", miercoles: "miércoles", jueves: "jueves", viernes: "viernes", sabado: "sábado", domingo: "domingo",
};

/** Horas "HH:MM" en que el local atiende un día. */
export interface TramoHorario {
  abre: string;
  cierra: string;
}

export interface PagosFicha {
  efectivo: boolean;
  qr: boolean;
  tarjeta: boolean;
  transferencia: boolean;
}

export interface PromocionFicha {
  titulo: string;
  detalle: string;
  /** "AAAA-MM-DD" inclusive; null = sin fecha de fin. */
  hasta: string | null;
}

/** Pregunta que solo tiene esta barbería («¿venden productos?»). */
export interface PreguntaPropia {
  pregunta: string;
  /** Otras formas de preguntarlo. */
  frases: string[];
  respuesta: string;
}

/**
 * Lo que el bot puede decir de una barbería, además de su catálogo y su agenda.
 * null en un dato = la barbería no lo cargó: el bot dice que no lo tiene, nunca lo inventa.
 */
export interface FichaBot {
  /** null si no cargó el horario; un día null = cerrado ese día. */
  horario: Record<DiaFicha, TramoHorario | null> | null;
  feriados: { fecha: string; nombre: string }[];
  pagos: PagosFicha | null;
  /** Adelanto para reservar. */
  adelanto: { pide: boolean; montoCentavos: number | null } | null;
  factura: boolean | null;
  /** Minutos que se espera a un cliente que llega tarde. */
  toleranciaMin: number | null;
  /** Atiende sin cita si hay un lugar libre. */
  sinCita: boolean | null;
  domicilio: boolean | null;
  parqueo: string | null;
  redes: { instagram: string | null; facebook: string | null; tiktok: string | null };
  /** Tras confirmar una cita, el bot invita al cliente a seguir las redes (como mucho una vez cada 30 días). */
  invitarRedes: boolean;
  /**
   * El día 1 de cada mes, recordatorio a los clientes que no reservaron el mes anterior. Es una plantilla de Marketing
   * (Meta cobra cada envío): viene apagado y lo enciende el dueño.
   */
  recordatorioRedes: boolean;
  promociones: PromocionFicha[];
  preguntas: PreguntaPropia[];
}

export const FICHA_VACIA: FichaBot = {
  horario: null, feriados: [], pagos: null, adelanto: null, factura: null, toleranciaMin: null, sinCita: null, domicilio: null,
  parqueo: null, redes: { instagram: null, facebook: null, tiktok: null }, invitarRedes: true, recordatorioRedes: false, promociones: [], preguntas: [],
};

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const texto = (v: unknown, max: number) => typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null;
const bool = (v: unknown) => typeof v === "boolean" ? v : null;
const objeto = (v: unknown): Record<string, unknown> | null => v && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : null;

/** Lee la ficha guardada (JSON) sin confiar en su forma: lo que no se entiende queda vacío. */
export function leerFicha(guardada: unknown): FichaBot {
  const f = objeto(guardada);
  if (!f) return FICHA_VACIA;
  const h = objeto(f.horario);
  const horario = h ? Object.fromEntries(DIAS_FICHA.map((dia) => {
    const t = objeto(h[dia]);
    return [dia, t && HORA.test(String(t.abre)) && HORA.test(String(t.cierra)) && String(t.abre) < String(t.cierra)
      ? { abre: String(t.abre), cierra: String(t.cierra) } : null];
  })) as Record<DiaFicha, TramoHorario | null> : null;
  const p = objeto(f.pagos);
  const a = objeto(f.adelanto);
  const r = objeto(f.redes) ?? {};
  const lista = (v: unknown) => Array.isArray(v) ? v : [];
  const tolerancia = Number(f.toleranciaMin);
  return {
    horario: horario && Object.values(horario).some(Boolean) ? horario : null,
    feriados: lista(f.feriados).map(objeto).filter((x): x is Record<string, unknown> => !!x && FECHA.test(String(x.fecha)))
      .map((x) => ({ fecha: String(x.fecha), nombre: texto(x.nombre, 60) ?? "Feriado" })).slice(0, 60),
    pagos: p ? { efectivo: p.efectivo === true, qr: p.qr === true, tarjeta: p.tarjeta === true, transferencia: p.transferencia === true } : null,
    adelanto: a && typeof a.pide === "boolean"
      ? { pide: a.pide, montoCentavos: Number.isInteger(a.montoCentavos) && Number(a.montoCentavos) > 0 ? Number(a.montoCentavos) : null } : null,
    factura: bool(f.factura),
    toleranciaMin: Number.isInteger(tolerancia) && tolerancia >= 0 && tolerancia <= 120 && f.toleranciaMin !== null ? tolerancia : null,
    sinCita: bool(f.sinCita),
    domicilio: bool(f.domicilio),
    parqueo: texto(f.parqueo, 300),
    redes: { instagram: texto(r.instagram, 60), facebook: texto(r.facebook, 120), tiktok: texto(r.tiktok, 60) },
    invitarRedes: f.invitarRedes !== false,
    recordatorioRedes: f.recordatorioRedes === true,
    promociones: lista(f.promociones).map(objeto).filter((x): x is Record<string, unknown> => !!x && !!texto(x.titulo, 80))
      .map((x) => ({ titulo: texto(x.titulo, 80)!, detalle: texto(x.detalle, 300) ?? "", hasta: FECHA.test(String(x.hasta)) ? String(x.hasta) : null }))
      .slice(0, 10),
    preguntas: lista(f.preguntas).map(objeto).filter((x): x is Record<string, unknown> => !!x && !!texto(x.pregunta, 120) && !!texto(x.respuesta, 600))
      .map((x) => ({ pregunta: texto(x.pregunta, 120)!, respuesta: texto(x.respuesta, 600)!,
        frases: lista(x.frases).map((y) => texto(y, 120)).filter((y): y is string => !!y).slice(0, 10) }))
      .slice(0, 20),
  };
}

export type RedSocial = "instagram" | "tiktok" | "facebook";
export interface EnlaceRed { red: RedSocial; nombre: string; url: string }

const USUARIO = /^[A-Za-z0-9._]{1,30}$/;
const PAGINA_FACEBOOK = /^[A-Za-z0-9.\-]{1,100}$/;

/** Toma «@usuario», «usuario» o el enlace del perfil y devuelve solo el usuario, o null si no es válido. */
function usuarioDe(valor: string, dominio: RegExp): string | null {
  const limpio = valor.trim().replace(dominio, "").replace(/^@/, "").replace(/[/?#].*$/, "");
  return USUARIO.test(limpio) ? limpio : null;
}

/**
 * Enlaces a las redes de la barbería, armados por el sistema (nunca por la IA).
 * Lo que no parece un usuario o una página válida se omite en lugar de enviarse.
 */
export function enlacesRedes(redes: FichaBot["redes"]): EnlaceRed[] {
  const enlaces: EnlaceRed[] = [];
  const instagram = redes.instagram && usuarioDe(redes.instagram, /^https?:\/\/(www\.)?instagram\.com\//i);
  if (instagram) enlaces.push({ red: "instagram", nombre: "Instagram", url: `https://instagram.com/${instagram}` });
  const tiktok = redes.tiktok && usuarioDe(redes.tiktok, /^https?:\/\/(www\.)?tiktok\.com\/@?/i);
  if (tiktok) enlaces.push({ red: "tiktok", nombre: "TikTok", url: `https://www.tiktok.com/@${tiktok}` });
  if (redes.facebook) {
    const valor = redes.facebook.trim();
    let url: string | null = null;
    if (/^https?:\/\//i.test(valor)) {
      try {
        const u = new URL(valor);
        if (/^(www\.|m\.|web\.)?(facebook\.com|fb\.com|fb\.me)$/i.test(u.hostname) && u.pathname.length > 1) {
          url = `https://${u.hostname.toLowerCase()}${u.pathname}${u.search}`;
        }
      } catch { url = null; }
    } else {
      const pagina = valor.replace(/^@/, "").replace(/^(www\.)?facebook\.com\//i, "").replace(/\/$/, "");
      if (PAGINA_FACEBOOK.test(pagina)) url = `https://facebook.com/${pagina}`;
    }
    if (url) enlaces.push({ red: "facebook", nombre: "Facebook", url });
  }
  return enlaces;
}

/** Datos que hacen falta para activar el bot en una barbería nueva. */
export const DATOS_OBLIGATORIOS = ["horario", "direccion", "pagos"] as const;
export const DATOS_OPCIONALES = ["feriados", "adelanto", "factura", "tolerancia", "sinCita", "domicilio", "referencias", "parqueo", "redes", "promociones"] as const;
export type DatoFicha = typeof DATOS_OBLIGATORIOS[number] | typeof DATOS_OPCIONALES[number];

/** Qué le falta a la ficha. La dirección vive en los datos de la barbería. */
/** `direccion` y `referencias` son de la barbería (tarjeta Ubicación del panel), no de la ficha. */
export function datosFaltantes(ficha: FichaBot, direccion: string | null, referencias: string | null = null): { obligatorios: DatoFicha[]; opcionales: DatoFicha[] } {
  const obligatorios: DatoFicha[] = [];
  if (!ficha.horario) obligatorios.push("horario");
  if (!direccion?.trim()) obligatorios.push("direccion");
  if (!ficha.pagos || !Object.values(ficha.pagos).some(Boolean)) obligatorios.push("pagos");
  const opcionales: DatoFicha[] = [];
  if (!ficha.feriados.length) opcionales.push("feriados");
  if (!ficha.adelanto) opcionales.push("adelanto");
  if (ficha.factura === null) opcionales.push("factura");
  if (ficha.toleranciaMin === null) opcionales.push("tolerancia");
  if (ficha.sinCita === null) opcionales.push("sinCita");
  if (ficha.domicilio === null) opcionales.push("domicilio");
  if (!referencias?.trim()) opcionales.push("referencias");
  if (!ficha.parqueo) opcionales.push("parqueo");
  if (!Object.values(ficha.redes).some(Boolean)) opcionales.push("redes");
  if (!ficha.promociones.length) opcionales.push("promociones");
  return { obligatorios, opcionales };
}

/** Día de la ficha para una fecha "AAAA-MM-DD". */
export function diaFicha(fecha: string): DiaFicha {
  return DIAS_FICHA[(diaSemana(fecha) + 6) % 7]!;
}

const minutos = (hora: string) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5));

export interface EstadoHorario {
  /** El local tiene su horario cargado. */
  cargado: boolean;
  hoy: string;
  tramoHoy: TramoHorario | null;
  feriadoHoy: string | null;
  abiertoAhora: boolean;
  /** Minutos que faltan para cerrar, si está abierto. */
  cierraEnMin: number | null;
  /** Próxima apertura (hoy más tarde o un día siguiente). */
  proxima: { fecha: string; dia: DiaFicha; abre: string; esHoy: boolean; esManana: boolean } | null;
}

/** Feriado cargado para esa fecha, si hay. */
export function feriadoDe(ficha: FichaBot, fecha: string): string | null {
  return ficha.feriados.find((f) => f.fecha === fecha)?.nombre ?? null;
}

/** Tramo de atención de una fecha: null si cierra (por el día o por feriado). */
export function tramoDe(ficha: FichaBot, fecha: string): TramoHorario | null {
  if (!ficha.horario || feriadoDe(ficha, fecha)) return null;
  return ficha.horario[diaFicha(fecha)];
}

export function estadoHorario(ficha: FichaBot, ahora: Date, zona: string): EstadoHorario {
  const hoy = fechaLocal(ahora, zona);
  const minuto = minutoLocal(ahora, zona);
  const tramoHoy = tramoDe(ficha, hoy);
  const abiertoAhora = !!tramoHoy && minuto >= minutos(tramoHoy.abre) && minuto < minutos(tramoHoy.cierra);
  let proxima: EstadoHorario["proxima"] = null;
  if (ficha.horario) {
    for (let i = 0; i < 15 && !proxima; i++) {
      const fecha = sumarDias(hoy, i);
      const tramo = tramoDe(ficha, fecha);
      if (tramo && (i > 0 || minuto < minutos(tramo.abre))) {
        proxima = { fecha, dia: diaFicha(fecha), abre: tramo.abre, esHoy: i === 0, esManana: i === 1 };
      }
    }
  }
  return {
    cargado: !!ficha.horario, hoy, tramoHoy, feriadoHoy: feriadoDe(ficha, hoy), abiertoAhora,
    cierraEnMin: abiertoAhora ? minutos(tramoHoy!.cierra) - minuto : null, proxima,
  };
}

/** «lunes a sábado: 09:00 a 20:00 · domingo: cerrado», agrupando días seguidos iguales. */
export function horarioSemanal(ficha: FichaBot): string[] {
  if (!ficha.horario) return [];
  const grupos: { desde: DiaFicha; hasta: DiaFicha; tramo: TramoHorario | null }[] = [];
  for (const dia of DIAS_FICHA) {
    const tramo = ficha.horario[dia];
    const ultimo = grupos.at(-1);
    if (ultimo && ultimo.tramo?.abre === tramo?.abre && ultimo.tramo?.cierra === tramo?.cierra) ultimo.hasta = dia;
    else grupos.push({ desde: dia, hasta: dia, tramo });
  }
  return grupos.map((g) => {
    const dias = g.desde === g.hasta ? NOMBRE_DIA[g.desde] : `${NOMBRE_DIA[g.desde]} a ${NOMBRE_DIA[g.hasta]}`;
    const nombre = dias.charAt(0).toUpperCase() + dias.slice(1);
    return `${nombre}: ${g.tramo ? `${g.tramo.abre} a ${g.tramo.cierra}` : "cerrado"}`;
  });
}

/** «QR, efectivo y transferencia». */
export function listaPagos(pagos: PagosFicha): string[] {
  return [pagos.qr && "QR", pagos.efectivo && "efectivo", pagos.transferencia && "transferencia", pagos.tarjeta && "tarjeta"]
    .filter((x): x is string => !!x);
}

/** Promociones que siguen vigentes ese día. */
export function promocionesVigentes(ficha: FichaBot, hoy: string): PromocionFicha[] {
  return ficha.promociones.filter((p) => !p.hasta || p.hasta >= hoy);
}

/** Minutos a "HH:MM" sumados a una hora "HH:MM" (sin pasar de 23:59). */
export function sumarMinutos(hora: string, cantidad: number): string {
  return etiquetaHora(Math.min(23 * 60 + 59, minutos(hora) + cantidad));
}
