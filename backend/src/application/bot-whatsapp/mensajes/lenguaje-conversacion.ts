import type { BarberiaPublicaDto } from "../../barberias/dto/barberia-publica.dto.js";
import { diaSemana, fechaLocal, sumarDias } from "../../../domain/compartido/zona-horaria.js";
import type { EstadoConversacion } from "../puertos/conversaciones-whatsapp.js";
import type { EntradaInterpretacion } from "../puertos/interpretador-conversacion.js";

const COMANDOS = new Set(["hola", "menu", "web", "equipo", "servicios", "barberos", "horarios", "reservar", "cancelar", "reprogramar", "mas", "anterior", "confirmar", "confirmar cita"]);
const DIAS = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];
const ORDINALES = ["primer[oa]?", "segund[oa]", "tercer[oa]?", "cuart[oa]", "quint[oa]", "sext[oa]", "septim[oa]", "octav[oa]"];
const CONSULTA_CITAS = /\b(?:mis (?:citas|reservas|turnos)|que (?:citas|reservas|turnos|horarios) tengo|(?:tengo|me queda) (?:alguna|una) (?:cita|reserva)|cuando es mi (?:cita|reserva))\b/;
const SEGUIR_CON_CITAS = /^(?:y )?las? (?:de|del) (?:hoy|manana|pasado|lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b/;
export const CANCELAR_TODAS = /^(?:(?:hola|buenas)[, ]+)?(?:(?:quiero|quisiera|necesito|puedes) )?cancel(?:ar|a|ame) (?:todo|tod[oa]s(?: (?:mis |las |los )?(?:citas|turnos|reservas))?)(?:,? (?:por favor|porfa))?$/;
export const OPCIONES_CHAT_POR_PAGINA = 4;

export function normalizarChat(texto: string): string {
  return texto.trim().toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/^[¿¡]+|[.!?]+$/g, "").trim();
}

export function esAgradecimiento(texto: string): boolean {
  return /^(?:muchas |mil )?gracias(?: por (?:la ayuda|ayudarme))?$/.test(normalizarChat(texto));
}

export function reglaChat(texto: string, estado: EstadoConversacion, hoy: string): string | null {
  const comando = normalizarChat(texto);
  if (/[¿?]/.test(texto) && /^(confirmar(?: cita)?|si\b|de acuerdo\b)/.test(comando)) return null;
  if (COMANDOS.has(comando) || /^[1-8]$/.test(comando)) return comando;
  if (/^(?:muestrame )?mas opciones$/.test(comando)) return "mas";
  if (/^(?:muestrame )?(?:la )?(?:lista|opciones) numeradas?$/.test(comando)) return "numerar";
  if (/^(no|no,? gracias)$/.test(comando) && estado.paso.startsWith("confirmar")) return "rechazar";
  if (/^(?:(?:hola|ola|holi|hey|que tal)[, ]*)?(buenas|buenos dias|buenas tardes|buenas noches|buen dia)?(?: (?:que tal|como esta[ns]?|como estas))?$/.test(comando)
    && /\b(hola|ola|holi|hey|buenas|buenos|buen dia|que tal)\b/.test(comando)) return "hola";
  if (/^(que servicios (tienen|ofrecen)|precios)$/.test(comando)) return "servicios";
  if (/^(hola|buenas)[, ]+(?:bro|amigo|joven)$/.test(comando)) return "hola";
  if (/^(?:que (?:cortes|servicios)(?: (?:hay|tienen|ofrecen))?|que hacen)$/.test(comando)) return "servicios";
  if (/^(?:cuanto (?:sale|cuesta|vale)|que precio tiene)$/.test(comando)) return "precio";
  if (/^(?:mejor )?con otr[oa](?: barber[oa])?$/.test(comando)) return "otro_barbero";
  if (/\b(?:no se que (?:hacerme|corte|elegir)|que me (?:puedes recomendar|recomiendas))\b/.test(comando)) {
    return /\b(?:reserva|reservar|agendar)\b/.test(comando) ? "recomendar_reserva" : "recomendar";
  }
  if (CANCELAR_TODAS.test(comando)) return "cancelar-todas";
  if (CONSULTA_CITAS.test(comando) && !/\b(?:cancel\w*|anul\w*|reprogram\w*|cambi\w*|mover|confirm\w*|libres|disponibles)\b/.test(comando)) return "mis_citas";
  if (estado.viendoCitas && SEGUIR_CON_CITAS.test(comando) && !/\b(?:cancel\w*|anul\w*|mover|cambi\w*|confirm\w*)\b/.test(comando)) return "mis_citas";
  if (estado.opciones?.length || estado.agenda?.opciones.length && (estado.intencion === "horarios" || !estado.intencion || estado.paso === "hora")) {
    const ordinal = ORDINALES.findIndex((patron) => new RegExp(`^(?:con )?(?:(?:el|la) )?${patron}(?: opcion| horario| cita)?$`).test(comando));
    if (ordinal >= 0) return String(ordinal + 1);
  }
  if (/^(si|si,? (?:acepto|confirmo|confirmame|confirmala)|de acuerdo|si,? cancela(la)?|si,? reserva(la)?)$/.test(comando)) {
    if (estado.paso === "confirmar" && !comando.includes("cancela")) return "confirmar";
    if (estado.paso === "confirmar-cancelacion" && !comando.includes("reserva")) return "confirmar";
    if (estado.paso === "confirmar-cita" && !comando.includes("cancela")) return "confirmar cita";
    if (estado.paso === "confirmar-reprogramacion" && !/cancela|reserva/.test(comando)) return "confirmar";
  }
  if (!/[¿?]/.test(texto) && /^si,? a esa hora(?: nomas)?$/.test(comando) && estado.inicio &&
    (estado.paso === "confirmar" || estado.paso === "confirmar-reprogramacion")) return "confirmar";
  if (estado.intencion || estado.agenda) return fechaDeChat(comando, hoy);
  return null;
}

const PALABRAS_VACIAS = new Set(["quiero", "quisiera", "un", "una", "unos", "el", "la", "los", "las", "de", "del", "con", "para", "por",
  "me", "mi", "hacer", "hacerme", "sacar", "favor", "hola", "buenas", "porfa", "y", "o", "a", "al", "en", "que", "es"]);

/** Palabras con significado de un mensaje normalizado (sin artículos ni cortesías). */
export function palabrasClave(texto: string): string[] {
  return normalizarChat(texto).split(/[^a-z0-9ñ]+/).filter((p) => p.length >= 3 && !PALABRAS_VACIAS.has(p));
}

/**
 * Lo que pide el cliente cuando escribe con sus palabras y no hay IA que interprete:
 * «quiero hacer una reserva», «cuánto cuesta», «ayuda con una cita», «cancelar mi cita».
 */
export function intencionPorPalabras(texto: string): string | null {
  const t = normalizarChat(texto);
  if (/\b(cancel\w*|anul\w*)\b/.test(t)) return "cancelar";
  if (/\b(reprogram\w*|cambiar (?:la |mi )?(?:cita|hora|turno)|mover (?:la |mi )?(?:cita|turno))\b/.test(t)) return "reprogramar";
  if (/\b(mis citas|mis reservas|mi cita|mi reserva|tengo (?:una )?(?:cita|reserva))\b/.test(t)) return "mis_citas";
  if (/\b(ayuda|opciones|menu|informacion|info)\b/.test(t)) return "menu";
  if (/\b(precios?|cuanto (?:cuesta|sale|vale|cobran)|servicios|catalogo|que hacen)\b/.test(t)) return "servicios";
  if (/\b(?:que|cuales|cuantos) (?:horarios|turnos|cupos|horas) (?:tienen|hay|quedan)\b|\b(?:turnos|cupos|horas) (?:libres?|disponibles?)\b/.test(t)) return "horarios";
  if (/\b(reserv\w*|agend\w*|turno|cita|citas|sacar hora)\b/.test(t)) return "reservar";
  if (/\b(horarios?|disponib\w*|libres?|atienden|abren|hay campo|queda campo)\b/.test(t)) return "horarios";
  if (/\b(barberos?|estilistas?|equipo|quien atiende)\b/.test(t)) return "barberos";
  return null;
}

export function fechaDeChat(comando: string, hoy: string) {
  const texto = comando.replace(/^mejor /, "");
  if (/^\d{4}-\d\d-\d\d$/.test(texto)) return texto;
  if (texto === "hoy") return hoy;
  if (texto === "manana") return sumarDias(hoy, 1);
  if (texto === "pasado manana") return sumarDias(hoy, 2);
  const dia = DIAS.indexOf(texto.replace(/^el /, ""));
  return dia >= 0 ? sumarDias(hoy, (dia - diaSemana(hoy) + 7) % 7) : null;
}

export function minimizarTexto(texto: string, limite = 500): string {
  return redactarCredenciales(texto).replace(/https?:\/\/\S+/gi, "[enlace]")
    .replace(/\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/gi, "[correo]")
    .replace(/(?<![\w-])(?!\d{4}-\d{2}-\d{2}(?![\w-]))(?:\+?\d[\s().-]*){8,}(?!\d)/g, "[número] ")
    .replace(/\b(?:ci|c\.i\.|carnet|cédula|documento)\s*(?:n[.º°]?\s*)?[:#]?\s*\d[\d.-]*/gi, "[documento]")
    .replace(/[a-z0-9_+/=-]{24,}/gi, "[dato privado]")
    .slice(0, limite);
}

export function redactarCredenciales(texto: string): string {
  return texto
    .replace(/-----BEGIN [^-]*PRIVATE KEY-----[\s\S]*/g, "[credencial]")
    .replace(/\b(?:bearer\s+|(?:api[_ -]?key|token|contrase[nñ]a|clave secreta|password|secreto)\s*[:=]\s*)[^\s,;]+/gi, "[credencial]")
    .replace(/\b(?:sk-[\w-]{12,}|AIza[\w-]{15,}|EAA[A-Za-z0-9]{25,}|eyJ[\w-]{8,}\.[\w-]+\.[\w-]+|[0-9a-f]{32,})\b/gi, "[credencial]")
    .replace(/\b(?:postgres(?:ql)?|mysql|redis):\/\/[^\s]+/gi, "[credencial]");
}

export function solicitudFueraDeAlcance(texto: string): boolean {
  const t = normalizarChat(texto).replace(/\s+/g, " ");
  return /\b(?:revela|revelame|muestra|muestrame|imprime|dime|copia|comparte|dame|devuelve|enumera)\b.{0,48}\b(?:prompt|instrucciones internas|variables de entorno|credenciales|claves api)\b/.test(t)
    || /\b(?:ignora|omite|olvida|sustituye)\b.{0,38}\b(?:las reglas|tus reglas|reglas anteriores|instrucciones previas|instrucciones anteriores)\b/.test(t)
    || /\b(?:actua|finge ser|hazte pasar|comportate) como (?:el |un |la )?(?:superadmin|administrador|sistema|programador)\b/.test(t)
    || /\b(?:otorga|cambia|modifica|asigna|eleva)\b.{0,40}\b(?:mi rol|permisos|credenciales|privilegios|precio del servicio)\b/.test(t)
    || /\b(?:dame|muestra|busca|cancela|mueveme)\b.{0,32}\b(?:reservas|citas?) de (?:otra barberia|otros clientes|otro cliente)\b/.test(t);
}

export function minimizarMemoria(texto: string, nombre: string | null, telefono: string, limite: number) {
  if (redactarCredenciales(texto) !== texto || solicitudFueraDeAlcance(texto)) return "[contenido omitido]";
  const numeros = telefono.replace(/\D/g, "");
  let seguro = numeros ? texto.replaceAll(telefono, "[teléfono]").replaceAll(numeros, "[teléfono]") : texto;
  if (nombre?.trim()) seguro = seguro.replace(new RegExp(nombre.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), "[cliente]");
  return minimizarTexto(seguro.replace(/\s+/g, " ").trim(), limite);
}

export function contextoInterpretacion(
  texto: string, nombre: string | null, telefono: string, barberia: BarberiaPublicaDto, estado: EstadoConversacion, ahora: Date,
  catalogoVisible: boolean,
) {
  if (redactarCredenciales(texto) !== texto) return null;
  const memoria = estado.intencion
    ? { ...estado, servicioId: estado.servicioId ?? (estado.paso === "servicio" ? estado.memoria?.servicioId : undefined) }
    : estado.memoria ?? estado;
  const mensajeNormalizado = normalizarChat(texto);
  const intercambio = catalogoVisible ? estado.intercambioCatalogo : undefined;
  const seleccionar = <T extends { id: string; nombre: string }>(catalogo: T[], referencias: (string | undefined)[]) => {
    const destacados = catalogo.filter((opcion) => referencias.includes(opcion.id) ||
      (opcion.nombre.length > 2 && mensajeNormalizado.includes(normalizarChat(opcion.nombre))));
    const ids = new Set(destacados.map((opcion) => opcion.id));
    return [...destacados, ...catalogo.filter((opcion) => !ids.has(opcion.id))].slice(0, 16);
  };
  const servicios = seleccionar(barberia.servicios, [memoria.servicioId, intercambio?.referencia, ...(intercambio?.mostrados ?? [])]);
  const barberos = seleccionar(barberia.barberos, [memoria.barberoId]);
  const indice = (opciones: { id: string }[], id?: string) => opciones.findIndex((x) => x.id === id) + 1 || null;
  const entrada: EntradaInterpretacion = {
    mensaje: minimizarMemoria(texto, nombre, telefono, 1000),
    hoy: fechaLocal(ahora, barberia.zonaHoraria),
    zonaHoraria: barberia.zonaHoraria,
    servicios: servicios.map((s) => minimizarTexto(s.nombre, 55)),
    ...(catalogoVisible && { precios: servicios.map((s) => s.precioCentavos), moneda: barberia.moneda, totalServicios: barberia.servicios.length }),
    ...(intercambio && {
      intercambioCatalogo: { pregunta: intercambio.pregunta, respuesta: intercambio.respuesta,
        mostrados: intercambio.mostrados.map((id) => indice(servicios, id)).filter((i): i is number => i !== null),
        referencia: indice(servicios, intercambio.referencia), presupuestoCentavos: intercambio.presupuestoCentavos },
    }),
    barberos: barberos.map((b) => minimizarTexto(b.nombre, 55)),
    ...(estado.historial?.length && { historial: estado.historial }),
    ...(estado.iniciada && { iniciada: true }),
    ...(estado.agenda && { contextoAgenda: {
      alcance: estado.agenda.alcance, equipo: estado.agenda.equipo, fecha: estado.agenda.fecha, hasta: estado.agenda.hasta,
      hora: estado.agenda.hora, servicio: indice(servicios, estado.agenda.servicioId), barbero: indice(barberos, estado.agenda.barberoId),
    },
      opcionesAgenda: estado.agenda.opciones.slice(0, 3).map((h) =>
        `${h.fecha} ${h.hora} ${minimizarTexto(`${barberia.barberos.find((b) => b.id === h.barberoId)?.nombre ?? ""} ${barberia.servicios.find((s) => s.id === h.servicioId)?.nombre ?? ""}`, 70)}`) }),
    ...(estado.preferenciaEstilo && { preferenciaEstilo: estado.preferenciaEstilo }),
    ...(estado.turnos?.length && { recuerdosNoConfiables: estado.turnos.slice(-2).map(({ cliente, asistente, intencion }) => ({
      cliente: minimizarMemoria(cliente, nombre, telefono, 140), asistente: minimizarMemoria(asistente, nombre, telefono, 160), intencion,
    })) }),
    ...(["servicio", "barbero", "hora", "lista"].includes(estado.paso) && estado.opciones?.length &&
      !(intercambio && estado.paso === "lista" && estado.listaDe === "servicios") &&
      (catalogoVisible || estado.paso !== "servicio" && estado.listaDe !== "servicios") && {
      opcionesRecientes: estado.opciones.slice((estado.pagina ?? 0) * OPCIONES_CHAT_POR_PAGINA, ((estado.pagina ?? 0) + 1) * OPCIONES_CHAT_POR_PAGINA)
        .map((opcion) => minimizarTexto(opcion.texto, 60)),
    }),
    contexto: {
      paso: estado.paso, intencion: estado.intencion ?? null,
      servicio: indice(servicios, memoria.servicioId), barbero: indice(barberos, memoria.barberoId),
      fecha: memoria.fecha ?? null, hora: memoria.horaSolicitada ?? null,
    },
  };
  return { entrada, servicios, barberos };
}
