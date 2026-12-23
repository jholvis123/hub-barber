import { Dinero } from "../../../domain/compartido/dinero.js";
import { fechaLocal, minutoLocal, sumarDias } from "../../../domain/compartido/zona-horaria.js";
import {
  NOMBRE_DIA, diaFicha, estadoHorario, feriadoDe, horarioSemanal, listaPagos, promocionesVigentes, sumarMinutos, tramoDe,
  type DiaFicha, type EstadoHorario, type FichaBot,
} from "../../../domain/guion-bot/ficha-bot.js";
import {
  detectarOtraSituacion, detectarSituacion, normalizarFrase, preguntaPropia, renderizar, resolverGuion, situacionPorId,
  type AccionGuion, type BotonGuion, type ContenidoGuion, type SituacionResuelta, type TipoEnlace, type VarianteGuion,
} from "../../../domain/guion-bot/guion.js";
import type { BarberiaPublicaDto } from "../../barberias/dto/barberia-publica.dto.js";
import type { ConsultarDisponibilidad } from "../../disponibilidad/casos/consultar-disponibilidad.js";
import type { BotonRespuesta, ImagenAlmacen, MensajeSaliente } from "../mensajes/mensaje-saliente.js";
import type { AjustesWhatsapp } from "../puertos/conexiones-whatsapp.js";
import type { ContextoGuionBarberia, DatosGuion, VisitaCliente } from "../puertos/datos-guion.js";
import type { TarjetaClienteAviso } from "../puertos/tarjetas-clientes.js";
import type { CitaConversacion } from "./conversar-whatsapp.js";

/** Un lugar libre en la agenda. */
export interface Hueco {
  fecha: string;
  hora: string;
  inicio: Date;
  barberoId: string;
  barbero: string;
}

export interface PreseleccionReserva {
  servicioId?: string;
  barberoId?: string;
}

/** De dónde saca el guion los datos de una respuesta: reales en el bot, inventados en las pruebas del superadmin. */
export interface FuentesGuion {
  contenido: ContenidoGuion;
  contexto: ContextoGuionBarberia;
  citas(): Promise<CitaConversacion[]>;
  ultimaVisita(): Promise<VisitaCliente | null>;
  sellos(): Promise<TarjetaClienteAviso | null>;
  /** Lugares libres desde ahora, día por día; se detiene en el primer día con lugares salvo `todos`. */
  huecos(dias: number, todos?: boolean): Promise<Hueco[]>;
  /** URL de la web de reservas (personal y firmada en el bot). */
  enlaceReserva(pre?: PreseleccionReserva): Promise<string>;
  /** URL del panel, para los mensajes al equipo. */
  urlPanel?: string;
  /** Página «Cómo llegar» de la web; sin ella, el mapa abre Google Maps. */
  enlaceComoLlegar?: string;
}

export type MensajeNoTexto = "audio" | "imagen" | "otro";

export interface EntradaGuion {
  barberia: BarberiaPublicaDto;
  ajustes: AjustesWhatsapp;
  ahora: Date;
  nombre: string | null;
  texto: string | null;
  /** Botón `g:` tocado. */
  botonId?: string | null;
  noTexto?: MensajeNoTexto;
  /** Insultos previos en esta conversación. */
  respeto?: number;
  /** Primer mensaje de la conversación (para «cliente que vuelve»). */
  nueva?: boolean;
  colorPrimario?: string | null;
  fuentes: FuentesGuion;
}

export interface SalidaGuion {
  situacion: string;
  variante: string;
  /** Texto ya llenado; vacío si el bot calla. */
  texto: string;
  /** null: no se responde (el bot calla y avisa al equipo). */
  mensaje: MensajeSaliente | null;
  accion?: AccionGuion;
  /** Cita a la que se refiere la acción (llego tarde, foto de referencia). */
  reservaId?: string;
  /** Variables que quedaron sin dato: las pruebas lo marcan como error. */
  vacias: string[];
}

interface Eleccion {
  variante: string;
  valores?: Record<string, string | null | undefined>;
  preseleccion?: PreseleccionReserva;
  reservaId?: string;
  /** Texto fijo (preguntas propias). */
  texto?: string;
}

const FECHA_CORTA = new Intl.DateTimeFormat("es-BO", { day: "numeric", month: "numeric", timeZone: "UTC" });

function primerNombre(nombre: string | null): string | null {
  return nombre?.trim().split(/\s+/)[0] || null;
}

function cuandoAbre(p: EstadoHorario["proxima"]): string | null {
  if (!p) return null;
  return p.esHoy ? `hoy a las ${p.abre}` : p.esManana ? `mañana a las ${p.abre}` : `el ${NOMBRE_DIA[p.dia]} a las ${p.abre}`;
}

function nombreDia(fecha: string, hoy: string): string {
  if (fecha === hoy) return "hoy";
  if (fecha === sumarDias(hoy, 1)) return "mañana";
  return `${NOMBRE_DIA[diaFicha(fecha)]} ${Number(fecha.slice(8, 10))}`;
}

/** Próxima apertura desde una fecha (sin contar ese día). */
function aperturaDespuesDe(ficha: FichaBot, fecha: string, hoy: string): string | null {
  for (let i = 1; i < 15; i++) {
    const f = sumarDias(fecha, i);
    const tramo = tramoDe(ficha, f);
    if (tramo) {
      const dia = f === sumarDias(hoy, 1) ? "mañana" : `el ${NOMBRE_DIA[diaFicha(f)]}`;
      return `${dia} a las ${tramo.abre}`;
    }
  }
  return null;
}

const PAGOS_PEDIDOS: [RegExp, keyof NonNullable<FichaBot["pagos"]>, string][] = [
  [/\bqr\b/, "qr", "QR"], [/\btarjeta\b/, "tarjeta", "tarjeta"], [/\btransferencia\b/, "transferencia", "transferencia"],
  [/\befectivo\b/, "efectivo", "efectivo"],
];

const DIAS_TEXTO: [RegExp, DiaFicha | "manana" | "pasado"][] = [
  [/\bpasado manana\b/, "pasado"], [/\blunes\b/, "lunes"], [/\bmartes\b/, "martes"], [/\bmiercoles\b/, "miercoles"], [/\bjueves\b/, "jueves"],
  [/\bviernes\b/, "viernes"], [/\bsabados?\b/, "sabado"], [/\bdomingos?\b/, "domingo"], [/\bmanana\b/, "manana"],
];

function urlRed(r: FichaBot["redes"]): string | null {
  if (r.instagram) return `https://instagram.com/${r.instagram.replace(/^@/, "").replace(/^https?:\/\/(www\.)?instagram\.com\//, "")}`;
  if (r.tiktok) return `https://www.tiktok.com/@${r.tiktok.replace(/^@/, "")}`;
  if (r.facebook) return /^https?:\/\//.test(r.facebook) ? r.facebook : `https://facebook.com/${r.facebook}`;
  return null;
}

function textoRedes(r: FichaBot["redes"]): string | null {
  const partes = [r.instagram && `Instagram ${r.instagram.startsWith("@") ? r.instagram : `@${r.instagram}`}`,
    r.tiktok && `TikTok ${r.tiktok.startsWith("@") ? r.tiktok : `@${r.tiktok}`}`, r.facebook && `Facebook ${r.facebook}`].filter(Boolean);
  return partes.length ? partes.join(" · ") : null;
}

/**
 * Responde las situaciones del guion general con los datos de cada barbería.
 * Devuelve null cuando el mensaje no es del guion (lo sigue el motor de citas).
 */
export class ResponderGuion {
  async responder(e: EntradaGuion): Promise<SalidaGuion | null> {
    const guion = resolverGuion(e.fuentes.contenido);
    let situacion: SituacionResuelta | null = null;
    if (e.noTexto) situacion = situacionPorId(guion, e.noTexto === "imagen" ? "foto_referencia" : "no_texto");
    else if (e.botonId?.startsWith("g:")) situacion = situacionPorId(guion, e.botonId.slice(2));
    else if (e.texto) {
      const propia = preguntaPropia(e.texto, e.fuentes.contexto.ficha.preguntas);
      if (propia) return this.propia(e, propia.respuesta);
      situacion = detectarSituacion(e.texto, guion);
    }
    if (!situacion) return null;
    const primera = await this.situacion(e, situacion);
    const otra = e.texto && primera ? detectarOtraSituacion(e.texto, situacion, guion) : null;
    return otra ? combinarSalidas(primera!, await this.situacion(e, otra)) : primera;
  }

  /**
   * Temas que la IA puede elegir cuando el guion no reconoce la frase: las situaciones del cliente
   * y las preguntas propias de la barbería. `id` es lo que se pasa a `responderTema`.
   */
  temas(contenido: ContenidoGuion, ficha: FichaBot): { id: string; titulo: string }[] {
    // Las preguntas propias van primero: si la entrada de la IA se recorta, se pierden las generales.
    return [
      ...ficha.preguntas.map((p, i) => ({ id: `propia:${i}`, titulo: `Pregunta del local: ${p.pregunta}` })),
      ...resolverGuion(contenido).filter((s) => s.activa && !s.motor && !s.soloBoton && !s.equipo)
        .map((s) => ({ id: s.id, titulo: s.titulo })),
    ];
  }

  /** Responde el tema que eligió la IA. */
  async responderTema(e: EntradaGuion, tema: string): Promise<SalidaGuion | null> {
    const propia = /^propia:(\d+)$/.exec(tema);
    if (propia) {
      const p = e.fuentes.contexto.ficha.preguntas[Number(propia[1])];
      return p ? this.propia(e, p.respuesta) : null;
    }
    const s = situacionPorId(resolverGuion(e.fuentes.contenido), tema);
    return s && !s.soloBoton && !s.equipo ? this.situacion(e, s) : null;
  }

  private propia(e: EntradaGuion, respuesta: string): Promise<SalidaGuion | null> {
    return this.componer(e, { id: "pregunta_propia", variables: [] } as unknown as SituacionResuelta,
      { id: "propia", nombre: "", cuando: "", texto: respuesta, botones: [{ id: "m:web", titulo: "Reservar en la web" }] }, { variante: "propia" });
  }

  /** Responde una situación concreta (también la usa la vista previa del superadmin con `forzar`). */
  async situacion(e: EntradaGuion, s: SituacionResuelta, forzar?: string): Promise<SalidaGuion | null> {
    const eleccion = forzar ? await this.forzada(e, s, forzar) : await this.elegir(e, s);
    if (!eleccion) return null;
    const variante = s.variantes.find((v) => v.id === eleccion.variante);
    if (!variante) return null;
    return this.componer(e, s, variante, eleccion);
  }

  /** Vista previa de una variante: se llenan los datos que haya, aunque no se cumpla su condición. */
  private async forzada(e: EntradaGuion, s: SituacionResuelta, variante: string): Promise<Eleccion> {
    const natural = await this.elegir(e, s).catch(() => null);
    const valores = { ...await this.valoresDePrueba(e), ...natural?.valores };
    return { ...natural, variante, valores };
  }

  /** Todos los datos que se pueden mostrar sin condición, para la vista previa. */
  private async valoresDePrueba(e: EntradaGuion): Promise<Record<string, string | null>> {
    const { ficha } = e.fuentes.contexto;
    const h = estadoHorario(ficha, e.ahora, e.barberia.zonaHoraria);
    const hoy = h.hoy;
    const [citas, visita, huecos] = await Promise.all([e.fuentes.citas(), e.fuentes.ultimaVisita(), e.fuentes.huecos(7)]);
    const cita = citas[0];
    const hueco = huecos[0];
    return {
      "horario.cierraHoy": h.tramoHoy?.cierra ?? null, "horario.cierraEn": h.cierraEnMin !== null ? String(h.cierraEnMin) : "25",
      "horario.proxima": cuandoAbre(h.proxima), "horario.semana": horarioSemanal(ficha).join("\n") || null,
      "horario.atencion": horarioSemanal(ficha).join(" · ") || null,
      "feriado.nombre": ficha.feriados[0]?.nombre ?? null,
      "cita.servicio": cita?.servicio.nombre ?? null, "cita.barbero": cita?.barbero.nombre ?? null,
      "cita.hora": cita ? this.hora(cita.inicio, e) : null, "cita.dia": cita ? nombreDia(fechaLocal(cita.inicio, e.barberia.zonaHoraria), hoy) : null,
      "cita.limite": cita && ficha.toleranciaMin !== null ? sumarMinutos(this.hora(cita.inicio, e), ficha.toleranciaMin) : null,
      "tolerancia.minutos": ficha.toleranciaMin !== null ? String(ficha.toleranciaMin) : null,
      "hueco.hora": hueco?.hora ?? null, "hueco.barbero": hueco?.barbero ?? null, "hueco.dia": hueco ? nombreDia(hueco.fecha, hoy) : null,
      "hueco.minutos": hueco ? String(Math.max(0, Math.round((+hueco.inicio - +e.ahora) / 60_000))) : null,
      "ultima.servicio": visita?.servicio ?? null, "ultima.barbero": visita?.barbero ?? null,
      "pagos.lista": ficha.pagos ? this.lista(listaPagos(ficha.pagos)) : null, "pagos.pedido": "tarjeta",
      "dia.nombre": "domingo", "dia.abre": ficha.horario?.domingo?.abre ?? ficha.horario?.sabado?.abre ?? null,
      "dia.cierra": ficha.horario?.domingo?.cierra ?? ficha.horario?.sabado?.cierra ?? null,
      "feriados.lista": ficha.feriados.map((f) => `• ${f.nombre} (${FECHA_CORTA.format(new Date(`${f.fecha}T12:00:00Z`))})`).join("\n") || null,
      "promociones.lista": promocionesVigentes(ficha, hoy).map((p) => `• *${p.titulo}*${p.detalle ? `: ${p.detalle}` : ""}`).join("\n") || null,
      "redes.texto": textoRedes(ficha.redes), parqueo: ficha.parqueo, referencias: e.barberia.referencias,
      "adelanto.monto": ficha.adelanto?.montoCentavos ? Dinero.deCentavos(ficha.adelanto.montoCentavos, e.barberia.moneda).formatear() : null,
      "sellos.tengo": "3", "sellos.meta": "6", "sellos.faltan": "3", "sellos.premio": "un corte gratis",
    };
  }

  private hora(instante: Date, e: EntradaGuion): string {
    const m = minutoLocal(instante, e.barberia.zonaHoraria);
    return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  }

  private lista(items: string[]): string {
    return new Intl.ListFormat("es-BO", { type: "conjunction" }).format(items);
  }

  private async elegir(e: EntradaGuion, s: SituacionResuelta): Promise<Eleccion | null> {
    const { ficha } = e.fuentes.contexto;
    const zona = e.barberia.zonaHoraria;
    const h = estadoHorario(ficha, e.ahora, zona);
    const hoy = h.hoy;
    const texto = normalizarFrase(e.texto ?? "");
    const proxima = cuandoAbre(h.proxima);
    switch (s.id) {
      case "queja":
      case "olvido":
      case "preguntar":
      case "es_bot":
      case "cierre":
        return { variante: "unica" };
      case "insulto":
        return { variante: (e.respeto ?? 0) >= 1 ? "silencio" : "aviso" };
      case "persona":
        if (!h.cargado) return { variante: "sin_horario" };
        return h.abiertoAhora
          ? { variante: "abierto", valores: { "horario.atencion": horarioSemanal(ficha).join(" · ") } }
          : { variante: "cerrado", valores: { "horario.proxima": proxima ?? "apenas abramos" } };
      case "llego_tarde": {
        const citas = await e.fuentes.citas();
        const cita = citas.filter((c) => fechaLocal(c.inicio, zona) === hoy && +c.inicio > +e.ahora - 90 * 60_000)
          .sort((a, b) => +a.inicio - +b.inicio)[0];
        if (!cita) return { variante: "sin_cita" };
        const hora = this.hora(cita.inicio, e);
        const valores = { "cita.barbero": cita.barbero.nombre, "cita.hora": hora, "cita.servicio": cita.servicio.nombre };
        return ficha.toleranciaMin !== null
          ? { variante: "con_tolerancia", reservaId: cita.id, valores: { ...valores, "cita.limite": sumarMinutos(hora, ficha.toleranciaMin), "tolerancia.minutos": String(ficha.toleranciaMin) } }
          : { variante: "sin_tolerancia", reservaId: cita.id, valores };
      }
      case "sin_cita": {
        if (h.cargado && !h.abiertoAhora) return { variante: "cerrado", valores: { "horario.proxima": proxima } };
        const huecos = await e.fuentes.huecos(ficha.sinCita === false ? 7 : 1);
        const hueco = huecos[0];
        if (!hueco || (ficha.sinCita !== false && hueco.fecha !== hoy)) return { variante: "lleno" };
        const valores = { "hueco.hora": hueco.hora, "hueco.barbero": hueco.barbero, "hueco.dia": nombreDia(hueco.fecha, hoy),
          "hueco.minutos": String(Math.max(0, Math.round((+hueco.inicio - +e.ahora) / 60_000))) };
        const preseleccion = { barberoId: hueco.barberoId };
        if (ficha.sinCita === true) return { variante: "libre", valores, preseleccion };
        if (ficha.sinCita === false) return { variante: "solo_cita", valores, preseleccion };
        return { variante: "sin_dato", valores, preseleccion };
      }
      case "varias_personas": {
        const huecos = await e.fuentes.huecos(7, true);
        const porHora = new Map<string, Hueco[]>();
        for (const x of huecos) {
          const clave = `${x.fecha} ${x.hora}`;
          const lista = porHora.get(clave) ?? [];
          if (!lista.some((y) => y.barberoId === x.barberoId)) lista.push(x);
          porHora.set(clave, lista);
        }
        const par = [...porHora.entries()].sort(([a], [b]) => a.localeCompare(b)).find(([, l]) => l.length >= 2);
        if (!par) return { variante: "sin_lugar" };
        const [primero, segundo] = par[1];
        return { variante: "juntos", valores: { "par.dia": nombreDia(primero!.fecha, hoy).replace(/^./, (c) => c.toUpperCase()),
          "par.hora": primero!.hora, "par.barberos": `${primero!.barbero} y ${segundo!.barbero}` } };
      }
      case "domicilio":
        return { variante: ficha.domicilio === null ? "sin_dato" : ficha.domicilio ? "si" : "no" };
      case "factura":
        return { variante: ficha.factura === null ? "sin_dato" : ficha.factura ? "si" : "no" };
      case "horario_dia": {
        if (!ficha.horario) return { variante: "sin_dato" };
        if (/\bferiados?\b/.test(texto) && !DIAS_TEXTO.some(([p]) => p.test(texto))) {
          const proximos = ficha.feriados.filter((f) => f.fecha >= hoy).slice(0, 5);
          if (!proximos.length) return { variante: "sin_dato" };
          return { variante: "feriados", valores: { "feriados.lista": proximos.map((f) => `• ${f.nombre} (${FECHA_CORTA.format(new Date(`${f.fecha}T12:00:00Z`))})`).join("\n") } };
        }
        const pedido = DIAS_TEXTO.find(([p]) => p.test(texto))?.[1];
        let fecha = hoy;
        if (pedido === "manana") fecha = sumarDias(hoy, 1);
        else if (pedido === "pasado") fecha = sumarDias(hoy, 2);
        else if (pedido) for (let i = 0; i < 7; i++) if (diaFicha(sumarDias(hoy, i)) === pedido) { fecha = sumarDias(hoy, i); break; }
        const nombre = pedido === "manana" ? "mañana" : pedido === "pasado" ? "pasado mañana" : NOMBRE_DIA[diaFicha(fecha)];
        const feriado = feriadoDe(ficha, fecha);
        const despues = aperturaDespuesDe(ficha, fecha, hoy);
        if (feriado) return { variante: "feriado", valores: { "feriado.nombre": feriado, "horario.proxima": despues } };
        const tramo = tramoDe(ficha, fecha);
        return tramo
          ? { variante: "abre", valores: { "dia.nombre": nombre, "dia.abre": tramo.abre, "dia.cierra": tramo.cierra } }
          : { variante: "cerrado", valores: { "dia.nombre": nombre, "horario.proxima": despues } };
      }
      case "horario_local":
        if (!h.cargado) return { variante: "sin_dato" };
        if (h.feriadoHoy) return { variante: "feriado", valores: { "feriado.nombre": h.feriadoHoy, "horario.proxima": proxima } };
        if (h.abiertoAhora) {
          const valores = { "horario.cierraHoy": h.tramoHoy!.cierra, "horario.cierraEn": String(h.cierraEnMin), "horario.proxima": aperturaDespuesDe(ficha, hoy, hoy) };
          return { variante: h.cierraEnMin! <= 30 ? "cierra_pronto" : "abierto", valores };
        }
        return { variante: "cerrado", valores: { "horario.proxima": proxima } };
      case "horario_semana":
        return ficha.horario ? { variante: "con_horario", valores: { "horario.semana": horarioSemanal(ficha).join("\n") } } : { variante: "sin_dato" };
      case "espera": {
        if (h.cargado && !h.abiertoAhora) return { variante: "cerrado", valores: { "horario.proxima": proxima } };
        const hueco = (await e.fuentes.huecos(1))[0];
        if (!hueco || hueco.fecha !== hoy) return { variante: "lleno" };
        const minutos = Math.max(0, Math.round((+hueco.inicio - +e.ahora) / 60_000));
        const valores = { "hueco.hora": hueco.hora, "hueco.barbero": hueco.barbero, "hueco.minutos": String(minutos) };
        return { variante: minutos <= 5 ? "ya" : "hueco", valores, preseleccion: { barberoId: hueco.barberoId } };
      }
      case "promociones": {
        const vigentes = promocionesVigentes(ficha, hoy);
        if (!vigentes.length) return { variante: "ninguna" };
        return { variante: "hay", valores: { "promociones.lista": vigentes.map((p) =>
          `• *${p.titulo}*${p.detalle ? `: ${p.detalle}` : ""}${p.hasta ? ` (hasta el ${FECHA_CORTA.format(new Date(`${p.hasta}T12:00:00Z`))})` : ""}`).join("\n") } };
      }
      case "fotos_redes": {
        const fotos = e.fuentes.contexto.fotosTrabajos.length > 0;
        const redes = textoRedes(ficha.redes);
        if (fotos && redes) return { variante: "redes", valores: { "redes.texto": redes } };
        if (redes) return { variante: "solo_redes", valores: { "redes.texto": redes } };
        return { variante: fotos ? "solo_fotos" : "sin_dato" };
      }
      case "ubicacion": {
        const b = e.barberia;
        if (!b.direccion) return { variante: "sin_dato" };
        const valores = { direccion: b.direccion, referencias: b.referencias ? `\n${b.referencias}` : null };
        return { variante: b.ubicacion ? "con_mapa" : "sin_mapa", valores };
      }
      case "parqueo":
        return ficha.parqueo ? { variante: "con_dato", valores: { parqueo: ficha.parqueo } } : { variante: "sin_dato" };
      case "referencias":
        return e.barberia.referencias ? { variante: "con_dato", valores: { referencias: e.barberia.referencias } } : { variante: "sin_dato" };
      case "sellos": {
        const t = await e.fuentes.sellos();
        if (!t) return { variante: "sin_tarjeta" };
        const valores = { "sellos.tengo": String(t.sellos), "sellos.meta": String(t.meta), "sellos.faltan": String(t.faltan), "sellos.premio": t.premio };
        return { variante: t.premioListo ? "premio" : "con_sellos", valores };
      }
      case "adelanto": {
        const a = ficha.adelanto;
        if (!a) return { variante: "sin_dato" };
        if (!a.pide) return { variante: "no_pide" };
        return a.montoCentavos
          ? { variante: "pide", valores: { "adelanto.monto": Dinero.deCentavos(a.montoCentavos, e.barberia.moneda).formatear() } }
          : { variante: "pide_sin_monto" };
      }
      case "pagos": {
        const p = ficha.pagos;
        if (!p || !listaPagos(p).length) return { variante: "sin_dato" };
        const valores = { "pagos.lista": this.lista(listaPagos(p)) };
        const pedido = PAGOS_PEDIDOS.find(([re]) => re.test(texto));
        if (pedido && !p[pedido[1]]) return { variante: "no_acepta", valores: { ...valores, "pagos.pedido": pedido[2] } };
        return { variante: "acepta", valores };
      }
      case "volver": {
        if (!e.nueva) return null;
        const visita = await e.fuentes.ultimaVisita();
        if (!visita || !e.barberia.servicios.some((x) => x.id === visita.servicioId)) return null;
        return { variante: "con_ultima", valores: { "ultima.servicio": visita.servicio, "ultima.barbero": visita.barbero } };
      }
      case "lo_de_siempre": {
        const visita = await e.fuentes.ultimaVisita();
        if (!visita) return null;
        const sigue = e.barberia.barberos.find((b) => b.id === visita.barberoId && b.servicioIds.includes(visita.servicioId));
        return { variante: "unica", valores: { "ultima.servicio": visita.servicio, "ultima.barbero": visita.barbero },
          preseleccion: sigue ? { servicioId: visita.servicioId, barberoId: visita.barberoId } : { servicioId: visita.servicioId } };
      }
      case "no_texto":
        return { variante: e.noTexto === "audio" ? "audio" : "otro" };
      case "foto_referencia": {
        const cita = (await e.fuentes.citas()).filter((c) => +c.inicio > +e.ahora - 30 * 60_000).sort((a, b) => +a.inicio - +b.inicio)[0];
        if (!cita) return { variante: "sin_cita" };
        return { variante: "guardada", reservaId: cita.id, valores: { "cita.dia": nombreDia(fechaLocal(cita.inicio, zona), hoy),
          "cita.hora": this.hora(cita.inicio, e), "cita.barbero": cita.barbero.nombre } };
      }
      default:
        return null;
    }
  }

  /** Arma el mensaje de WhatsApp de una variante. */
  private async componer(e: EntradaGuion, s: SituacionResuelta, v: VarianteGuion, eleccion: Eleccion): Promise<SalidaGuion> {
    const nombre = primerNombre(e.nombre);
    const valores = { barberia: e.barberia.nombre, cliente: nombre ? `, ${nombre}` : null, direccion: e.barberia.direccion, ...eleccion.valores };
    const cuerpo = renderizar(eleccion.texto ?? v.texto, valores);
    const pie = v.pie ? renderizar(v.pie, valores) : null;
    const vacias = [...cuerpo.vacias, ...pie?.vacias ?? []];
    const base = { situacion: s.id, variante: v.id, texto: cuerpo.texto, accion: v.accion, vacias,
      ...(eleccion.reservaId && { reservaId: eleccion.reservaId }) };
    if (!cuerpo.texto) return { ...base, mensaje: null };
    const imagen = this.imagen(e, v, eleccion);
    const piePuesto = pie?.texto ? { pie: pie.texto } : {};
    const url = v.enlace ? await this.url(e, v.enlace.tipo, eleccion.preseleccion) : null;
    let mensaje: MensajeSaliente;
    if (v.enlace && url) {
      mensaje = { tipo: "enlace", cuerpo: cuerpo.texto, textoBoton: v.enlace.titulo, url, ...piePuesto, ...(imagen && { imagen }) };
    } else {
      const botones = this.botones(e, v.botones);
      mensaje = botones.length
        ? { tipo: "botones", cuerpo: cuerpo.texto, botones, ...piePuesto, ...(imagen && { imagen }) }
        : { tipo: "texto", texto: pie?.texto ? `${cuerpo.texto}\n\n_${pie.texto}_` : cuerpo.texto };
    }
    return { ...base, mensaje };
  }

  /** Quita o cambia botones de funciones que la barbería apagó. */
  private botones(e: EntradaGuion, botones: BotonGuion[]): BotonRespuesta[] {
    const f = e.ajustes.funciones;
    return botones.flatMap((b): BotonRespuesta[] => {
      if (b.id === "m:reservar" && !f.reservas) return [{ id: "m:web", titulo: "Reservar en la web" }];
      if (b.id === "m:servicios" && !f.servicios) return [];
      if (b.id === "m:cancelar" && !f.cancelaciones) return [];
      if (b.id === "m:reprogramar" && !f.reservas) return [];
      if (b.id === "m:barberos" && !f.barberos) return [];
      return [{ id: b.id, titulo: b.titulo }];
    }).filter((b, i, todos) => todos.findIndex((x) => x.id === b.id) === i);
  }

  private imagen(e: EntradaGuion, v: VarianteGuion, eleccion: Eleccion): ImagenAlmacen | undefined {
    if (!v.foto || (e.ajustes.presentacion?.imagenes ?? "todas") !== "todas") return undefined;
    const c = e.fuentes.contexto;
    const fondo = e.colorPrimario ? { fondo: e.colorPrimario } : {};
    if (v.foto === "local") return c.fotoLocal ? { clave: c.fotoLocal } : undefined;
    if (v.foto === "trabajos" || v.foto === "servicio") return c.fotosTrabajos[0] ? { clave: c.fotosTrabajos[0] } : undefined;
    const barbero = eleccion.preseleccion?.barberoId ?? e.barberia.barberos.find((b) => b.nombre === eleccion.valores?.["ultima.barbero"])?.id;
    return barbero && c.fotosBarbero[barbero] ? { clave: c.fotosBarbero[barbero], ...fondo } : undefined;
  }

  private async url(e: EntradaGuion, tipo: TipoEnlace, pre?: PreseleccionReserva): Promise<string | null> {
    switch (tipo) {
      case "reserva": return e.fuentes.enlaceReserva(pre);
      // La misma página «Cómo llegar» de la web (mapa y ruta) que ve el cliente al reservar.
      case "mapa": return e.barberia.ubicacion
        ? e.fuentes.enlaceComoLlegar ?? `https://www.google.com/maps/search/?api=1&query=${e.barberia.ubicacion.lat},${e.barberia.ubicacion.lng}` : null;
      case "instagram": return urlRed(e.fuentes.contexto.ficha.redes);
      case "agenda": return e.fuentes.urlPanel ?? null;
    }
  }

  /** Mensaje para el equipo (resumen del día, ¿llegó?, bloqueo) con los textos del guion vigente. `sufijo` se agrega a los ids de los botones. */
  equipo(contenido: ContenidoGuion, situacionId: string, varianteId: string, valores: Record<string, string | null>, opciones: { urlPanel?: string; sufijo?: string; extra?: string } = {}): MensajeSaliente | null {
    const s = resolverGuion(contenido).find((x) => x.id === situacionId);
    const v = s?.variantes.find((x) => x.id === varianteId);
    if (!s || !v) return null;
    const lleno = renderizar(v.texto, valores).texto;
    const cuerpo = opciones.extra ? `${lleno}\n\n${opciones.extra}` : lleno;
    const pieLeido = v.pie ? renderizar(v.pie, valores) : null;
    // Un pie sin su dato (p. ej. sin horario cargado) no se manda a medias.
    const pie = pieLeido && !pieLeido.vacias.length ? pieLeido.texto : "";
    if (v.enlace?.tipo === "agenda" && opciones.urlPanel) return { tipo: "enlace", cuerpo, textoBoton: v.enlace.titulo, url: opciones.urlPanel, ...(pie && { pie }) };
    if (v.botones.length) return { tipo: "botones", cuerpo, botones: v.botones.map((b) => ({ id: `${b.id}${opciones.sufijo ?? ""}`, titulo: b.titulo })), ...(pie && { pie }) };
    return { tipo: "texto", texto: pie ? `${cuerpo}\n\n_${pie}_` : cuerpo };
  }
}

/** Fuentes reales a partir de los puertos del bot. */
export function fuentesReales(d: {
  datos: DatosGuion;
  disponibilidad: Pick<ConsultarDisponibilidad, "ejecutar">;
  listar: (barberiaId: string, telefono: string, ahora: Date) => Promise<CitaConversacion[]>;
}, barberia: BarberiaPublicaDto, telefono: string, ahora: Date, contenido: ContenidoGuion, contexto: ContextoGuionBarberia,
enlaceReserva: (pre?: PreseleccionReserva) => Promise<string>, enlaceComoLlegar?: string): FuentesGuion {
  let citas: Promise<CitaConversacion[]> | null = null;
  return {
    contenido, contexto, enlaceReserva, enlaceComoLlegar,
    citas: () => citas ??= d.listar(barberia.id, telefono, ahora),
    ultimaVisita: () => d.datos.ultimaVisita(barberia.id, telefono),
    sellos: () => d.datos.sellos(barberia.id, telefono),
    huecos: (dias, todos) => buscarHuecos(d.disponibilidad, barberia, ahora, dias, todos),
  };
}

/** Lugares libres por barbero, con su servicio más corto. */
export async function buscarHuecos(disponibilidad: Pick<ConsultarDisponibilidad, "ejecutar">, barberia: BarberiaPublicaDto, ahora: Date,
  dias: number, todos = false): Promise<Hueco[]> {
  const hoy = fechaLocal(ahora, barberia.zonaHoraria);
  const servicios = new Map(barberia.servicios.map((s) => [s.id, s]));
  const barberos = barberia.barberos.slice(0, 12).flatMap((b) => {
    const servicio = b.servicioIds.map((id) => servicios.get(id)).filter((s) => !!s).sort((x, y) => x!.duracionMin - y!.duracionMin)[0];
    return servicio ? [{ barbero: b, servicioId: servicio.id }] : [];
  });
  const encontrados: Hueco[] = [];
  for (let i = 0; i < Math.min(dias, 14); i++) {
    const fecha = sumarDias(hoy, i);
    const respuestas = await Promise.all(barberos.map(({ barbero, servicioId }) =>
      disponibilidad.ejecutar({ barberiaId: barberia.id, barberoId: barbero.id, servicioId, fecha })
        .then((r) => r.horarios.filter((h) => h.disponible && Date.parse(h.inicio) > +ahora)
          .map((h) => ({ fecha, hora: h.hora, inicio: new Date(h.inicio), barberoId: barbero.id, barbero: barbero.nombre })))
        .catch(() => [] as Hueco[])));
    const delDia = respuestas.flat().sort((a, b) => +a.inicio - +b.inicio);
    encontrados.push(...delDia);
    if (delDia.length && !todos) break;
  }
  return encontrados;
}

/**
 * Dos respuestas del guion en un solo mensaje: los textos uno debajo del otro. Un botón de enlace (mapa, web)
 * no se junta con botones de respuesta en WhatsApp: si alguna trae enlace, se conserva ese enlace; si no, se
 * suman los botones de ambas, sin repetir y hasta tres.
 */
function combinarSalidas(a: SalidaGuion, b: SalidaGuion | null): SalidaGuion {
  if (!b?.mensaje || !a.mensaje || b.accion || a.accion) return a;
  const texto = `${a.texto}\n\n${b.texto}`;
  const imagen = ("imagen" in a.mensaje && a.mensaje.imagen) || ("imagen" in b.mensaje && b.mensaje.imagen) || undefined;
  const pie = ("pie" in a.mensaje && a.mensaje.pie) || undefined;
  const enlace = a.mensaje.tipo === "enlace" ? a.mensaje : b.mensaje.tipo === "enlace" ? b.mensaje : null;
  const botones = [a.mensaje, b.mensaje].flatMap((m) => m.tipo === "botones" ? m.botones : [])
    .filter((boton, i, todos) => todos.findIndex((x) => x.id === boton.id) === i).slice(0, 3);
  const mensaje: MensajeSaliente = enlace
    ? { tipo: "enlace", cuerpo: texto, textoBoton: enlace.textoBoton, url: enlace.url, ...(pie && { pie }), ...(imagen && { imagen }) }
    : botones.length ? { tipo: "botones", cuerpo: texto, botones, ...(pie && { pie }), ...(imagen && { imagen }) }
    : { tipo: "texto", texto: pie ? `${texto}\n\n_${pie}_` : texto };
  return { ...a, texto, mensaje, vacias: [...a.vacias, ...b.vacias] };
}
