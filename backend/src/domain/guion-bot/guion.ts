/**
 * Guion general del bot: cómo responde a cada situación, igual en todas las barberías.
 * El código trae un guion por defecto; el superadmin cambia textos, botones y frases de ejemplo,
 * y cada barbería solo pone sus datos (ficha, catálogo, agenda). El bot nunca inventa un dato:
 * si falta, elige la variante «sin dato».
 */

export const FAMILIAS_GUION = {
  A: "Saludo y conversación", B: "Reservar", C: "Horario y disponibilidad", D: "Servicios y precios", E: "Barberos",
  F: "Ubicación y llegada", G: "Pagos", H: "Mis citas y cambios", I: "Después de la cita", J: "Persona y mensajes que no son texto",
  K: "Fuera de tema y seguridad", L: "Equipo: barbero y dueño",
} as const;
export type FamiliaGuion = keyof typeof FAMILIAS_GUION;

/** Qué abre el botón con enlace de una respuesta. */
export type TipoEnlace = "reserva" | "mapa" | "instagram" | "agenda";
/** Foto que acompaña una respuesta. */
export type FotoGuion = "local" | "servicio" | "barbero" | "trabajos";
/** Lo que hace el bot además de responder. */
/** `avisar`: el pedido queda en la bandeja del local, pero el bot sigue atendiendo. `persona`: el bot calla hasta que el local lo reanude. */
export type AccionGuion = "avisar" | "persona" | "queja" | "tarde" | "silencio" | "guardar-foto";

export interface BotonGuion {
  /** Acción del botón: `m:` comando del menú, `g:` otra situación del guion. No se edita. */
  id: string;
  /** WhatsApp corta en 20 caracteres. */
  titulo: string;
}

export interface VarianteGuion {
  id: string;
  nombre: string;
  /** Cuándo la elige el bot (texto para el superadmin). */
  cuando: string;
  /** Texto con variables {así}. Vacío = no responde (solo en «silencio»). */
  texto: string;
  botones: BotonGuion[];
  enlace?: { tipo: TipoEnlace; titulo: string };
  foto?: FotoGuion;
  pie?: string;
  accion?: AccionGuion;
}

export interface SituacionGuion {
  id: string;
  familia: FamiliaGuion;
  titulo: string;
  /** La resuelve el motor de citas (catálogo, agenda o reservas): se ve en el guion, sus textos viven en el motor. */
  motor?: boolean;
  /** Solo se llega tocando un botón, no escribiendo. */
  soloBoton?: boolean;
  /** Mensaje para el barbero o el dueño, no para el cliente. */
  equipo?: boolean;
  /** Formas reales de preguntarlo: sirven para detectar y para las pruebas. */
  frases: string[];
  /** Expresiones sobre el texto normalizado (minúsculas, sin tildes). */
  patrones: RegExp[];
  /** Variables que puede usar el texto. */
  variables: string[];
  variantes: VarianteGuion[];
}

/** Variables que el bot sabe llenar, con su explicación para el editor. */
export const VARIABLES_GUION: Record<string, string> = {
  barberia: "Nombre de la barbería",
  cliente: "Primer nombre del cliente, si lo conocemos (con coma delante)",
  direccion: "Dirección del local",
  referencias: "Referencias para llegar",
  parqueo: "Dónde estacionar",
  "horario.cierraHoy": "Hora de cierre de hoy",
  "horario.cierraEn": "Minutos que faltan para cerrar",
  "horario.proxima": "Próxima apertura: «mañana a las 09:00»",
  "horario.semana": "Horario de toda la semana, una línea por grupo de días",
  "horario.atencion": "Resumen corto: «Lunes a sábado: 09:00 a 20:00»",
  "dia.nombre": "Día preguntado: «domingo»",
  "dia.abre": "Hora de apertura del día preguntado",
  "dia.cierra": "Hora de cierre del día preguntado",
  "feriado.nombre": "Nombre del feriado",
  "feriados.lista": "Próximos feriados sin atención",
  "pagos.lista": "Formas de pago: «QR, efectivo y transferencia»",
  "pagos.pedido": "Forma de pago que preguntó el cliente",
  "adelanto.monto": "Monto del adelanto",
  "tolerancia.minutos": "Minutos de tolerancia",
  "cita.servicio": "Servicio de la cita del cliente",
  "cita.barbero": "Barbero de la cita",
  "cita.dia": "Día de la cita: «hoy», «mañana», «sábado 12»",
  "cita.hora": "Hora de la cita",
  "cita.limite": "Hora hasta la que se le espera",
  "hueco.hora": "Hora del próximo lugar libre",
  "hueco.dia": "Día del próximo lugar libre",
  "hueco.barbero": "Barbero del próximo lugar libre",
  "hueco.minutos": "Minutos que faltan para el próximo lugar libre",
  "par.dia": "Día en que hay dos lugares a la misma hora",
  "par.hora": "Hora de esos dos lugares",
  "par.barberos": "Barberos libres a esa hora",
  "promociones.lista": "Promociones vigentes, una por línea",
  "redes.texto": "Redes sociales de la barbería",
  "ultima.servicio": "Último servicio que se hizo el cliente",
  "ultima.barbero": "Barbero de su última visita",
  "sellos.tengo": "Sellos que tiene",
  "sellos.meta": "Sellos para el premio",
  "sellos.faltan": "Sellos que le faltan",
  "sellos.premio": "Premio de la tarjeta",
  "equipo.barbero": "Nombre del barbero que recibe el aviso",
  "equipo.cantidad": "Cantidad de citas del día",
  "equipo.citas": "Lista de citas del día, una por línea",
  "equipo.libre": "Horas libres del día",
  "equipo.cliente": "Cliente de la cita",
  "equipo.desde": "Inicio del bloqueo",
  "equipo.hasta": "Fin del bloqueo",
  "equipo.afectadas": "Citas que quedan dentro del bloqueo",
};

const b = (id: string, titulo: string): BotonGuion => ({ id, titulo });
const RESERVAR = b("m:web", "Reservar en la web");
const SERVICIOS = b("m:servicios", "Servicios y precios");
const MAS = b("m:opciones", "Más opciones");
const PERSONA = b("g:persona", "Hablar con alguien");
const PREGUNTAR = b("g:preguntar", "Sí, pregúntales");
const NO_GRACIAS = b("g:cierre", "No, gracias");
const COMO_LLEGAR = b("g:ubicacion", "Cómo llegar");
const SIN_DATO = (que: string): VarianteGuion => ({
  id: "sin_dato", nombre: "Falta el dato", cuando: `La barbería no cargó ${que} en su ficha`,
  texto: `Todavía no tengo ${que}. ¿Quieres que le pregunte al equipo? Te responden por aquí.`, botones: [PREGUNTAR, NO_GRACIAS],
});
const MOTOR = (id: string, familia: FamiliaGuion, titulo: string, frases: string[]): SituacionGuion =>
  ({ id, familia, titulo, motor: true, frases, patrones: [], variables: [], variantes: [] });

/** El guion por defecto: todas las situaciones, en el orden en que se detectan. */
export const GUION_BASE: SituacionGuion[] = [
  {
    id: "queja", familia: "I", titulo: "Queja",
    frases: ["me quedo mal el corte", "no me gusto como me cortaron", "quiero poner una queja", "pesimo servicio", "me dejaron disparejo",
      "estoy molesto con el corte", "me arruinaron el pelo", "quiero un reclamo", "mal atendido", "me cortaron mal"],
    patrones: [/\b(me (quedo|dejaron|cortaron|hicieron) (muy )?(mal|feo|horrible|disparejo|chueco)|quedo (muy )?(mal|feo|horrible|disparejo)|no me gusto (como|el corte|mi corte|el servicio|la atencion)|queja|reclamo|pesim[oa]|horrible (servicio|atencion|corte)|mal (corte|servicio|atendid[oa]|atencion)|estoy molest[oa]|me arruinaron|devuelvan (mi )?(plata|dinero)|reembolso)\b/],
    variables: ["cliente", "barberia"],
    variantes: [{ id: "unica", nombre: "Siempre", cuando: "El cliente se queja de un servicio", accion: "queja", botones: [],
      texto: "Lo siento mucho{cliente}. Ya le pasé tu mensaje al dueño de *{barberia}* y te escribe por aquí. Si quieres, envía una foto para que lo vea." }],
  },
  {
    id: "insulto", familia: "K", titulo: "Insultos o spam",
    frases: ["sos un idiota", "bot de mierda", "inutil", "andate a la mierda", "estupido bot"],
    patrones: [/\b(idiota|estupid[oa]s?|imbecil|pendej[oa]|mierda|carajo|put[oa]s?|hdp|hijo de puta|maricon|cojud[oa]|tarad[oa]|inutil|basura|conchud[oa]|huev[oa]n|webon|lpm|ctm)\b/],
    variables: [],
    variantes: [
      { id: "aviso", nombre: "Primera vez", cuando: "El primer insulto de la conversación", botones: [],
        texto: "Quiero ayudarte, pero necesito que hablemos con respeto. ¿Qué necesitas?" },
      { id: "silencio", nombre: "Si sigue", cuando: "Vuelve a insultar: el bot calla y avisa al equipo", accion: "silencio", botones: [], texto: "" },
    ],
  },
  {
    id: "persona", familia: "J", titulo: "Hablar con alguien",
    frases: ["quiero hablar con alguien", "quiero hablar con una persona", "pasame con el dueno", "atencion humana", "necesito un asesor",
      "hay alguien que me atienda", "comunicame con una persona", "quiero hablar con el encargado"],
    patrones: [/\b(hablar con (alguien|una persona|un humano|el dueno|la duena|el encargado|la encargada|un asesor|el administrador|(mi|el) barbero)|atencion humana|persona real|(pasame|comunicame|transferime|derivame|conectame) con|que me atienda (una persona|alguien|el dueno)|hay alguien (ahi|que me atienda)|necesito (un asesor|una persona|alguien))\b/],
    variables: ["barberia", "horario.atencion", "horario.proxima"],
    variantes: [
      { id: "abierto", nombre: "Local abierto", cuando: "El local está atendiendo", accion: "persona", botones: [],
        texto: "Claro, ya le avisé al equipo de *{barberia}*. Te escriben por aquí en unos minutos.", pie: "{horario.atencion}" },
      { id: "cerrado", nombre: "Local cerrado", cuando: "Fuera del horario del local", accion: "persona", botones: [],
        texto: "Ya le avisé al equipo de *{barberia}*. Ahora estamos cerrados; te escriben {horario.proxima}." },
      { id: "sin_horario", nombre: "Sin horario cargado", cuando: "La barbería no cargó su horario", accion: "persona", botones: [],
        texto: "Claro, ya le avisé al equipo de *{barberia}*. Te escriben por aquí apenas puedan." },
    ],
  },
  {
    id: "preguntar", familia: "J", titulo: "Preguntar al equipo un dato que falta", soloBoton: true,
    frases: [], patrones: [], variables: [],
    variantes: [{ id: "unica", nombre: "Siempre", cuando: "El cliente tocó «Sí, pregúntales»", accion: "avisar", botones: [],
      texto: "Listo, ya le pregunté al equipo. Te responden por aquí. Mientras tanto, puedo ayudarte con otra cosa." }],
  },
  {
    id: "olvido", familia: "I", titulo: "Me olvidé algo",
    frases: ["me olvide mi gorra", "deje mi celular", "creo que deje mis lentes", "se me quedo la billetera", "perdi mis llaves en la barberia"],
    patrones: [/\b(me olvide|olvide (mi|mis|un|una)|deje (mi|mis|un|una|olvidad[oa])|se me quedo|perdi (mi|mis)|objeto perdido)\b/],
    variables: [],
    variantes: [{ id: "unica", nombre: "Siempre", cuando: "El cliente dejó algo en el local", accion: "avisar", botones: [],
      texto: "Ya le avisé al equipo para que lo busquen. Te escriben por aquí apenas lo encuentren." }],
  },
  {
    id: "llego_tarde", familia: "H", titulo: "Llego tarde",
    frases: ["llego 10 min tarde", "voy a llegar tarde", "estoy en el trancadero", "me retraso un poco", "ya voy, estoy en camino",
      "llego en 15 minutos", "voy un poco tarde", "me demoro unos minutos"],
    patrones: [/\b((llego|llegare|voy a llegar|vamos a llegar|llegamos|estoy llegando) (un poco |unos? (\d+ )?(min|minutos) |\d+ (min|minutos) )?(tarde|retrasad[oa]s?)|me (retraso|demoro|atrase|estoy atrasando)|voy (un poco )?(tarde|con retraso|atrasad[oa])|trancadero|tranca|estoy en camino|ya voy|llego en \d+)\b/],
    variables: ["cliente", "cita.barbero", "cita.hora", "cita.limite", "tolerancia.minutos"],
    variantes: [
      { id: "con_tolerancia", nombre: "Con tolerancia", cuando: "Tiene cita hoy y la barbería cargó su tolerancia", accion: "tarde",
        texto: "Tranquilo{cliente}. Ya le avisé a *{cita.barbero}*. Te esperamos hasta las *{cita.limite}*; si llegas después, quizá haya que mover tu cita.",
        botones: [b("m:reprogramar", "Mover mi cita"), b("m:cancelar", "Cancelar cita")] },
      { id: "sin_tolerancia", nombre: "Sin tolerancia cargada", cuando: "Tiene cita hoy pero falta la tolerancia en la ficha", accion: "tarde",
        texto: "Tranquilo{cliente}. Ya le avisé a *{cita.barbero}* que vas un poco tarde a tu cita de las *{cita.hora}*.",
        botones: [b("m:reprogramar", "Mover mi cita"), b("m:cancelar", "Cancelar cita")] },
      { id: "sin_cita", nombre: "No tiene cita hoy", cuando: "No encontramos una cita suya para hoy",
        texto: "No encontré una cita tuya para hoy. Si quieres, reserva una aquí:", botones: [], enlace: { tipo: "reserva", titulo: "Reservar en la web" } },
    ],
  },
  {
    id: "es_bot", familia: "A", titulo: "¿Eres un bot?",
    frases: ["eres un bot", "sos un robot", "hablo con una maquina", "es una inteligencia artificial", "estoy hablando con un bot", "eres una persona real"],
    patrones: [/\b((eres|sos|es) (un |una )?(bot|robot|maquina|ia|inteligencia artificial|persona real|humano)|(hablo|estoy hablando|estoy chateando) con (un |una )?(bot|robot|maquina|ia|persona))\b/],
    variables: ["barberia"],
    variantes: [{ id: "unica", nombre: "Siempre", cuando: "El cliente pregunta si es un bot",
      texto: "Sí, soy el asistente virtual de *{barberia}*. Respondo al instante sobre citas, precios y horarios. Si prefieres, te paso con alguien del equipo.",
      botones: [PERSONA, RESERVAR] }],
  },
  {
    id: "sin_cita", familia: "B", titulo: "¿Hay turno ahorita? ¿Atienden sin cita?",
    frases: ["hay turno ahorita", "hay campo ahora", "atienden sin cita", "puedo ir ahorita", "hay espacio ahora mismo", "tienen lugar ya", "puedo caer ahora"],
    patrones: [/\b((hay|tienen|habra|hay algun) (campo|turno|espacio|lugar|cupo|silla)s? (ahora|ahorita|ya|en este momento|ahora mismo|ahorita mismo)|atienden sin (cita|reserva|turno)|sin (cita|reserva) (atienden|se puede)|(puedo|podria|podemos) (ir|pasar|caer|llegar) (ahora|ahorita|ya))\b/],
    variables: ["hueco.hora", "hueco.barbero", "hueco.minutos", "hueco.dia", "horario.proxima"],
    variantes: [
      { id: "libre", nombre: "Hay lugar pronto", cuando: "Atienden sin cita y hay un lugar libre en la próxima hora",
        texto: "Sí. *{hueco.barbero}* está libre a las *{hueco.hora}*. Si llegas a tiempo te atiende sin cita; para asegurarlo, resérvalo aquí:",
        botones: [], enlace: { tipo: "reserva", titulo: "Reservar ese lugar" } },
      { id: "solo_cita", nombre: "Solo con cita", cuando: "La barbería atiende solo con cita",
        texto: "Atendemos solo con cita. El primer lugar libre es *{hueco.dia} a las {hueco.hora}* con *{hueco.barbero}*.",
        botones: [], enlace: { tipo: "reserva", titulo: "Reservar en la web" } },
      { id: "sin_dato", nombre: "Sin política cargada", cuando: "No sabemos si atienden sin cita, pero hay un lugar libre",
        texto: "El primer lugar libre es *{hueco.dia} a las {hueco.hora}* con *{hueco.barbero}*. Resérvalo para asegurarlo:",
        botones: [], enlace: { tipo: "reserva", titulo: "Reservar en la web" } },
      { id: "lleno", nombre: "Sin lugares hoy", cuando: "Hoy ya no quedan lugares libres",
        texto: "Hoy ya no nos quedan lugares libres. Te dejo la agenda para elegir otro día:", botones: [],
        enlace: { tipo: "reserva", titulo: "Ver otros días" } },
      { id: "cerrado", nombre: "Local cerrado", cuando: "El local está cerrado ahora",
        texto: "Ahora estamos cerrados. Abrimos {horario.proxima}. Puedes reservar desde ya:", botones: [],
        enlace: { tipo: "reserva", titulo: "Reservar en la web" } },
    ],
  },
  {
    id: "varias_personas", familia: "B", titulo: "Para varias personas",
    frases: ["para mi y mi hijo", "somos dos", "quiero corte para mi y mi hermano", "somos 3 personas", "dos cortes a la misma hora", "para dos personas"],
    patrones: [/\b(para (mi|nosotros|los dos|ambos) y (mi |mis |un |una )?(hij[oa]s?|herman[oa]s?|amig[oa]s?|papa|mama|prim[oa]s?|espos[oa]|novi[oa]|sobrin[oa]s?|niet[oa]s?|nene|nena|pareja)|somos (dos|tres|cuatro|2|3|4)|(dos|tres|2|3) (cortes|personas) (a la misma hora|juntos)|para (dos|tres|2|3) personas)\b/],
    variables: ["par.dia", "par.hora", "par.barberos"],
    variantes: [
      { id: "juntos", nombre: "Hay lugar juntos", cuando: "Hay dos barberos libres a la misma hora",
        texto: "*{par.dia}* a las *{par.hora}* están libres *{par.barberos}* a la misma hora. Haz una reserva para cada uno con este enlace:",
        botones: [], enlace: { tipo: "reserva", titulo: "Reservar en la web" } },
      { id: "sin_lugar", nombre: "No hay dos lugares", cuando: "No hay dos lugares a la misma hora en los próximos días",
        texto: "No encontré dos lugares a la misma hora en los próximos días. Te paso con alguien del equipo para organizarlo.",
        botones: [PERSONA, RESERVAR] },
    ],
  },
  {
    id: "domicilio", familia: "B", titulo: "¿A domicilio?",
    frases: ["hacen a domicilio", "pueden venir a mi casa", "atienden a domicilio", "van a domicilio"],
    patrones: [/\b(a domicilio|al domicilio|servicio a domicilio|(vienen|van|pueden venir|podrian venir) a (mi )?(casa|domicilio|oficina|departamento))\b/],
    variables: ["barberia"],
    variantes: [
      { id: "si", nombre: "Sí atienden", cuando: "La ficha dice que atienden a domicilio",
        texto: "Sí, también atendemos a domicilio. Escríbenos tu zona y la hora que te sirve, y te confirma el equipo.", botones: [PERSONA, RESERVAR] },
      { id: "no", nombre: "No atienden", cuando: "La ficha dice que no",
        texto: "Por ahora no atendemos a domicilio; solo en el local.", botones: [COMO_LLEGAR, RESERVAR] },
      SIN_DATO("ese dato"),
    ],
  },
  {
    id: "horario_dia", familia: "C", titulo: "¿Abren el domingo? ¿Y en feriado?",
    frases: ["abren el domingo", "atienden los sabados", "manana atienden", "trabajan el lunes", "atienden en feriado", "el domingo abren"],
    patrones: [/\b((abren|atienden|trabajan|estan abiertos|abre|atiende|hay atencion)( el| los| este| en)? (lunes|martes|miercoles|jueves|viernes|sabado|domingo|feriados?|manana|pasado manana)s?|(el|los|este) (lunes|martes|miercoles|jueves|viernes|sabado|domingo)s? (abren|atienden|trabajan)|(manana|pasado manana) (abren|atienden|trabajan))\b/],
    variables: ["dia.nombre", "dia.abre", "dia.cierra", "feriado.nombre", "horario.proxima", "feriados.lista"],
    variantes: [
      { id: "abre", nombre: "Ese día abre", cuando: "El día preguntado tiene horario",
        texto: "El {dia.nombre} atendemos de *{dia.abre}* a *{dia.cierra}*.", botones: [RESERVAR, b("g:horario_semana", "Horario semanal")] },
      { id: "cerrado", nombre: "Ese día cierra", cuando: "El día preguntado no tiene horario",
        texto: "El {dia.nombre} no atendemos. Volvemos {horario.proxima}.", botones: [RESERVAR, b("g:horario_semana", "Horario semanal")] },
      { id: "feriado", nombre: "Es feriado", cuando: "El día preguntado es un feriado cargado",
        texto: "Ese día es *{feriado.nombre}* y el local está cerrado. Volvemos {horario.proxima}.", botones: [RESERVAR] },
      { id: "feriados", nombre: "Pregunta por feriados", cuando: "Pregunta en general por los feriados",
        texto: "En estos feriados el local está cerrado:\n{feriados.lista}", botones: [b("g:horario_semana", "Horario semanal")] },
      SIN_DATO("el horario del local"),
    ],
  },
  {
    id: "horario_local", familia: "C", titulo: "¿A qué hora abren o cierran?",
    frases: ["a que hora abren", "hasta que hora atienden", "a q hora cierran hoy", "estan abiertos", "cual es su horario", "horario de atencion",
      "ahorita estan atendiendo", "hasta cuando atienden"],
    patrones: [/\b((a|hasta|desde) (que|q) hora (abren|cierran|atienden|trabajan|abre|cierra)|que horario (tienen|manejan)|cual es (el|su) horario|horarios? de (atencion|trabajo)|horario del local|estan (abiertos|atendiendo|trabajando)|esta abierto|(abren|cierran|atienden) hoy|hasta cuando (atienden|abren|trabajan)|ahorita (estan )?(atendiendo|abiertos)|(que|q) (horas?|horarios?) (tienen|tiene|hay|dan|manejan) (de )?(atencion|atender)|(en )?(que|q) (horas?|horarios?) (atienden|abren|trabajan|atiende|abre)|horas? de atencion|(cuales?|cules?) (son|es) (los|sus|el|su) (horarios?|horas de atencion)|(que|q) dias (atienden|abren|trabajan))\b/],
    variables: ["horario.cierraHoy", "horario.cierraEn", "horario.proxima", "feriado.nombre"],
    variantes: [
      { id: "abierto", nombre: "Abierto", cuando: "El local está abierto ahora", foto: "local",
        texto: "Hoy atendemos hasta las *{horario.cierraHoy}*.", botones: [b("g:horario_semana", "Horario semanal"), RESERVAR, COMO_LLEGAR] },
      { id: "cierra_pronto", nombre: "Cierra pronto", cuando: "Falta media hora o menos para cerrar", foto: "local",
        texto: "Hoy atendemos hasta las *{horario.cierraHoy}* (cerramos en {horario.cierraEn} minutos). Volvemos {horario.proxima}.",
        botones: [b("g:horario_semana", "Horario semanal"), RESERVAR, COMO_LLEGAR] },
      { id: "cerrado", nombre: "Cerrado", cuando: "El local está cerrado ahora",
        texto: "Ahora estamos cerrados. Abrimos {horario.proxima}. ¿Te reservo para esa hora?", botones: [RESERVAR, b("g:horario_semana", "Horario semanal")] },
      { id: "feriado", nombre: "Hoy es feriado", cuando: "Hoy es un feriado cargado",
        texto: "Hoy es *{feriado.nombre}* y no atendemos. Volvemos {horario.proxima}.", botones: [RESERVAR] },
      SIN_DATO("el horario del local"),
    ],
  },
  {
    id: "horario_semana", familia: "C", titulo: "Horario de la semana", soloBoton: true,
    frases: [], patrones: [], variables: ["horario.semana"],
    variantes: [
      { id: "con_horario", nombre: "Con horario", cuando: "La barbería cargó su horario", texto: "{horario.semana}", botones: [RESERVAR, COMO_LLEGAR] },
      SIN_DATO("el horario del local"),
    ],
  },
  {
    id: "espera", familia: "C", titulo: "¿Cuánto hay que esperar?",
    frases: ["cuanto hay que esperar", "hay mucha fila", "cuanto tiempo de espera hay", "hay gente esperando", "cuanto demoran en atender"],
    patrones: [/\b((cuanto|cuanto tiempo|mucho) (hay que |tengo que |toca |se )?(esperar|espera|demoran en atender)|hay (mucha )?(fila|gente|espera)|tiempo de espera)\b/],
    variables: ["hueco.hora", "hueco.barbero", "hueco.minutos", "horario.proxima"],
    variantes: [
      { id: "ya", nombre: "Hay lugar ya", cuando: "Hay un lugar libre en los próximos 5 minutos",
        texto: "Ahora mismo hay un lugar libre con *{hueco.barbero}*. Resérvalo para que no te lo ganen:", botones: [],
        enlace: { tipo: "reserva", titulo: "Reservar ahora" } },
      { id: "hueco", nombre: "Hay que esperar", cuando: "El próximo lugar libre es más tarde hoy",
        texto: "El próximo lugar libre es en *{hueco.minutos} minutos*: a las *{hueco.hora}* con *{hueco.barbero}*.", pie: "Así no esperas en el local",
        botones: [], enlace: { tipo: "reserva", titulo: "Reservar esa hora" } },
      { id: "lleno", nombre: "Sin lugares hoy", cuando: "Hoy ya no quedan lugares",
        texto: "Hoy ya no nos quedan lugares libres. Te dejo la agenda para elegir otro día:", botones: [],
        enlace: { tipo: "reserva", titulo: "Ver otros días" } },
      { id: "cerrado", nombre: "Local cerrado", cuando: "El local está cerrado",
        texto: "Ahora estamos cerrados. Abrimos {horario.proxima}.", botones: [RESERVAR] },
    ],
  },
  {
    id: "promociones", familia: "D", titulo: "¿Tienen promociones?",
    frases: ["tienen alguna promo", "hay descuento", "tienen ofertas", "hay promocion para estudiantes", "hay 2x1"],
    patrones: [/\b(promos?|promocion(es)?|ofertas?|descuentos?|rebajas?|2x1|dos por uno)\b/],
    variables: ["promociones.lista"],
    variantes: [
      { id: "hay", nombre: "Hay promociones", cuando: "La ficha tiene promociones vigentes",
        texto: "Estas son nuestras promociones:\n{promociones.lista}", botones: [], enlace: { tipo: "reserva", titulo: "Reservar en la web" } },
      { id: "ninguna", nombre: "No hay", cuando: "No hay promociones vigentes",
        texto: "Ahora no tenemos promociones vigentes. Si quieres, te muestro los precios.", botones: [SERVICIOS, RESERVAR] },
    ],
  },
  {
    id: "fotos_redes", familia: "E", titulo: "Fotos de cortes y redes",
    frases: ["tienen fotos de cortes", "su instagram", "tienen facebook", "quiero ver sus trabajos", "pasame su tiktok", "tienen redes sociales"],
    patrones: [/\b(fotos? (de|del|de sus) (cortes?|trabajos?|servicios?)|ver (sus |los )?trabajos|instagram|insta|facebook|tiktok|redes( sociales)?|portafolio)\b/],
    variables: ["redes.texto", "barberia"],
    variantes: [
      { id: "redes", nombre: "Con fotos y redes", cuando: "Hay fotos de servicios y redes cargadas", foto: "trabajos",
        texto: "Más trabajos en nuestras redes: {redes.texto}", botones: [], enlace: { tipo: "instagram", titulo: "Ver Instagram" } },
      { id: "solo_fotos", nombre: "Solo fotos", cuando: "Hay fotos de servicios pero no redes", foto: "trabajos",
        texto: "Estos son algunos de nuestros trabajos.", botones: [SERVICIOS, RESERVAR] },
      { id: "solo_redes", nombre: "Solo redes", cuando: "Hay redes pero no fotos de servicios",
        texto: "Nuestros trabajos están en nuestras redes: {redes.texto}", botones: [], enlace: { tipo: "instagram", titulo: "Ver Instagram" } },
      SIN_DATO("fotos de trabajos ni redes sociales"),
    ],
  },
  {
    id: "ubicacion", familia: "F", titulo: "¿Dónde están?",
    frases: ["donde estan", "pasame la direccion", "como llego", "donde queda el local", "mandame la ubicacion", "en que zona estan"],
    patrones: [/\b(donde (estan|queda|quedan|es|se ubican|esta el local|esta la barberia|los encuentro)|(la |su |tu )?direccion|ubicacion|como (llego|llegar|los encuentro)|en que zona|estan ubicados)\b/],
    variables: ["direccion", "referencias"],
    variantes: [
      { id: "con_mapa", nombre: "Con mapa", cuando: "La barbería marcó su ubicación en el mapa", foto: "local",
        texto: "*{direccion}*{referencias}\n\nToca el botón: te mostramos el mapa y la ruta hasta la puerta.", botones: [],
        enlace: { tipo: "mapa", titulo: "Ver cómo llegar" } },
      { id: "sin_mapa", nombre: "Sin mapa", cuando: "Hay dirección pero no punto en el mapa", foto: "local",
        texto: "*{direccion}*{referencias}", botones: [RESERVAR] },
      SIN_DATO("la dirección del local"),
    ],
  },
  {
    id: "parqueo", familia: "F", titulo: "¿Hay parqueo?",
    frases: ["hay parqueo", "donde dejo el auto", "tienen estacionamiento", "se puede estacionar"],
    patrones: [/\b(parqueo|parquear|estacionamiento|estacionar|aparcar|garaje|dejo (el|mi) (auto|carro|coche|moto))\b/],
    variables: ["parqueo"],
    variantes: [
      { id: "con_dato", nombre: "Con dato", cuando: "La ficha dice dónde estacionar", texto: "{parqueo}", botones: [COMO_LLEGAR, RESERVAR] },
      SIN_DATO("información del parqueo"),
    ],
  },
  {
    id: "referencias", familia: "F", titulo: "¿Qué referencia tiene?",
    frases: ["que referencia", "cerca de que estan", "que hay cerca", "alguna referencia para llegar"],
    patrones: [/\b(referencias?|cerca de que|que hay cerca|al lado de que|frente a que)\b/],
    variables: ["referencias"],
    variantes: [
      { id: "con_dato", nombre: "Con dato", cuando: "La ficha tiene referencias", texto: "{referencias}", botones: [COMO_LLEGAR, RESERVAR] },
      SIN_DATO("referencias para llegar"),
    ],
  },
  {
    id: "sellos", familia: "I", titulo: "¿Cuántos sellos tengo?",
    frases: ["cuantos sellos tengo", "mi tarjeta de sellos", "cuanto me falta para el corte gratis", "cuantos puntos tengo"],
    patrones: [/\b(sellos?|tarjeta de (sellos|puntos|cliente|fidelidad)|cuantos puntos|corte gratis|cuanto me falta para)\b/],
    variables: ["sellos.tengo", "sellos.meta", "sellos.faltan", "sellos.premio"],
    variantes: [
      { id: "con_sellos", nombre: "Tiene sellos", cuando: "El cliente tiene tarjeta", botones: [], enlace: { tipo: "reserva", titulo: "Reservar en la web" },
        texto: "Tienes *{sellos.tengo} de {sellos.meta} sellos*. Te faltan *{sellos.faltan}* para {sellos.premio}." },
      { id: "premio", nombre: "Premio listo", cuando: "Ya completó la tarjeta", botones: [], enlace: { tipo: "reserva", titulo: "Reservar en la web" },
        texto: "¡Completaste tu tarjeta! Ya tienes *{sellos.premio}*. Pídelo en tu próxima visita." },
      { id: "sin_tarjeta", nombre: "Sin sellos", cuando: "No hay tarjeta para su número o la barbería no la usa",
        texto: "Todavía no tengo sellos registrados para tu número.", botones: [RESERVAR] },
    ],
  },
  {
    id: "adelanto", familia: "G", titulo: "¿Hay que pagar adelantado?",
    frases: ["hay que pagar antes", "piden adelanto", "se paga para reservar", "hay que dejar anticipo", "piden garantia"],
    patrones: [/\b(adelanto|anticipo|pagar antes|pago anticipado|(hay que|tengo que|se tiene que|toca) pagar (antes|para reservar|por adelantado)|se paga (antes|al reservar)|deposito|garantia)\b/],
    variables: ["adelanto.monto"],
    variantes: [
      { id: "pide", nombre: "Pide adelanto", cuando: "La ficha pide adelanto con monto",
        texto: "Para reservar pedimos un adelanto de *{adelanto.monto}*. El resto lo pagas en el local.", botones: [b("g:pagos", "Formas de pago"), RESERVAR] },
      { id: "pide_sin_monto", nombre: "Pide adelanto sin monto", cuando: "Pide adelanto pero no cargó el monto",
        texto: "Para reservar pedimos un adelanto. Te paso con el equipo para que te diga el monto.", botones: [PERSONA] },
      { id: "no_pide", nombre: "No pide", cuando: "No piden adelanto",
        texto: "No hace falta adelanto. Pagas en el local al terminar tu servicio.", botones: [], enlace: { tipo: "reserva", titulo: "Reservar en la web" } },
      SIN_DATO("ese dato"),
    ],
  },
  {
    id: "factura", familia: "G", titulo: "¿Dan factura?",
    frases: ["dan factura", "facturan", "me pueden dar factura con nit", "emiten factura"],
    patrones: [/\b(factura|facturan|facturas|nit|emiten recibo)\b/],
    variables: [],
    variantes: [
      { id: "si", nombre: "Sí", cuando: "La ficha dice que dan factura", texto: "Sí, damos factura. Pídela en caja con tu NIT.", botones: [RESERVAR] },
      { id: "no", nombre: "No", cuando: "La ficha dice que no", texto: "Por ahora no emitimos factura.", botones: [RESERVAR] },
      SIN_DATO("ese dato"),
    ],
  },
  {
    id: "pagos", familia: "G", titulo: "¿Aceptan QR o tarjeta?",
    frases: ["aceptan qr", "puedo pagar con tarjeta", "formas de pago", "aceptan transferencia", "como se paga", "se puede pagar con qr"],
    patrones: [/\b(qr|tarjeta|transferencia|efectivo|formas? de pago|metodos? de pago|como (se )?(paga|pago)|pagar con|aceptan (pago|pagos)?)\b/],
    variables: ["pagos.lista", "pagos.pedido"],
    variantes: [
      { id: "acepta", nombre: "Acepta", cuando: "La barbería cargó sus formas de pago",
        texto: "Sí. Aceptamos *{pagos.lista}*.", botones: [RESERVAR, SERVICIOS] },
      { id: "no_acepta", nombre: "No acepta esa forma", cuando: "Preguntó por una forma de pago que no aceptan",
        texto: "Por ahora no aceptamos {pagos.pedido}. Aceptamos *{pagos.lista}*.", botones: [RESERVAR, SERVICIOS] },
      SIN_DATO("las formas de pago"),
    ],
  },
  {
    id: "volver", familia: "A", titulo: "Cliente que vuelve",
    frases: ["hola", "buenas", "hola de nuevo", "buenas tardes"],
    patrones: [/^(hola|holi|holaa+|buenas|buen dia|buenos dias|buenas tardes|buenas noches|que tal|hey)( (que tal|como estas|de nuevo|otra vez|bro|amigo|joven))?$/],
    variables: ["cliente", "ultima.servicio", "ultima.barbero"],
    variantes: [{ id: "con_ultima", nombre: "Tiene visitas", cuando: "El cliente ya se atendió antes; si no, saluda el menú normal", foto: "barbero",
      texto: "¡Hola de nuevo{cliente}! La última vez te hiciste *{ultima.servicio}* con *{ultima.barbero}*. ¿Lo de siempre?",
      botones: [b("g:lo_de_siempre", "Lo de siempre"), b("m:servicios", "Otro servicio"), b("m:citas", "Mis citas")] }],
  },
  {
    id: "lo_de_siempre", familia: "A", titulo: "Lo de siempre", soloBoton: true,
    frases: [], patrones: [], variables: ["ultima.servicio", "ultima.barbero"],
    variantes: [{ id: "unica", nombre: "Siempre", cuando: "Tocó «Lo de siempre»", pie: "El enlace vale por 24 horas",
      texto: "Listo: *{ultima.servicio}* con *{ultima.barbero}* ya está elegido. Solo elige el día y la hora.", botones: [],
      enlace: { tipo: "reserva", titulo: "Elegir hora" } }],
  },
  {
    id: "cierre", familia: "A", titulo: "Gracias, ok, chau",
    frases: ["ok gracias", "gracias", "listo", "chau", "muchas gracias", "ok", "perfecto gracias", "nos vemos"],
    patrones: [/^((ok|okey|oki|okas|vale|listo|perfecto|gracias|muchas|mil|grax|chau|chao|adios|hasta|luego|pronto|nos|vemos|buenisimo|genial|excelente|super|entendido|de|nada|bueno|dale|joya|ahi|voy|bro|al|rato|genio|crack|nomas|igual|tmb|tambien|muchisimas|saludos|bendiciones|en|un|ratito|ya)[ ,]*){1,6}$/],
    variables: ["cliente"],
    variantes: [{ id: "unica", nombre: "Siempre", cuando: "El cliente agradece o se despide (sin nada pendiente)",
      texto: "¡Con gusto{cliente}! Aquí estoy cuando me necesites.", botones: [] }],
  },
  {
    id: "no_texto", familia: "J", titulo: "Audio, sticker u otro archivo", soloBoton: true,
    frases: [], patrones: [], variables: [],
    variantes: [
      { id: "audio", nombre: "Audio", cuando: "El cliente mandó un audio",
        texto: "Todavía no puedo escuchar audios. ¿Me lo escribes? También puedes elegir:", botones: [RESERVAR, SERVICIOS, PERSONA] },
      { id: "otro", nombre: "Sticker, ubicación, contacto o video", cuando: "Otro mensaje que no es texto",
        texto: "Solo puedo leer mensajes de texto. ¿En qué te ayudo?", botones: [RESERVAR, SERVICIOS, MAS] },
    ],
  },
  {
    id: "foto_referencia", familia: "J", titulo: "Foto de referencia", soloBoton: true,
    frases: [], patrones: [], variables: ["cita.dia", "cita.hora", "cita.barbero"],
    variantes: [
      { id: "guardada", nombre: "Tiene cita", cuando: "El cliente tiene una cita próxima: la foto se guarda en ella", accion: "guardar-foto",
        texto: "¡Buena referencia! La guardé en tu cita de *{cita.dia} a las {cita.hora}* para que *{cita.barbero}* la vea antes de que llegues.",
        botones: [b("m:citas", "Ver mis citas")] },
      { id: "sin_cita", nombre: "Sin cita", cuando: "No tiene citas próximas",
        texto: "¡Buena referencia! Reserva tu cita y vuelve a enviarla: la guardo para tu barbero.", botones: [],
        enlace: { tipo: "reserva", titulo: "Reservar en la web" } },
    ],
  },
  // Lo responde el motor de citas: sus textos viven en el motor, aquí se ven para tener el mapa completo.
  MOTOR("saludo", "A", "Bienvenida con foto y botones", ["hola", "buenas tardes"]),
  MOTOR("reservar", "B", "Quiero una cita", ["quiero una cita", "hay campo para hoy", "agendar", "quiero un turno"]),
  MOTOR("con_barbero", "B", "Con un barbero", ["quiero con diego", "con el de la vez pasada"]),
  MOTOR("espacio_hoy", "C", "¿Hay espacio hoy?", ["hay espacio hoy en la tarde", "que horarios libres tienen"]),
  MOTOR("servicios", "D", "Servicios y precios", ["que servicios tienen", "precios", "a como el corte"]),
  MOTOR("precio_servicio", "D", "Precio de un servicio con foto", ["cuanto cuesta el degradado", "cuanto sale con barba"]),
  MOTOR("presupuesto", "D", "Más barato o presupuesto", ["cual es el mas barato", "tengo bs 50"]),
  MOTOR("detalle_servicio", "D", "¿Cuánto demora? ¿Qué incluye?", ["cuanto demora", "incluye lavado"]),
  MOTOR("barberos", "E", "¿Quiénes atienden?", ["quienes atienden", "que barberos hay"]),
  MOTOR("especialidad", "E", "¿Quién es bueno para…?", ["quien es bueno para fade"]),
  MOTOR("mis_citas", "H", "¿Tengo cita?", ["tengo cita", "a que hora era mi cita"]),
  MOTOR("cancelar", "H", "Cancelar", ["quiero cancelar mi cita"]),
  MOTOR("reprogramar", "H", "Cambiar la hora", ["puedo cambiar la hora"]),
  MOTOR("otro_barbero", "H", "¿Otro barbero?", ["mejor con otro barbero"]),
  MOTOR("fuera_tema", "K", "Fuera de tema", ["quien gana el clasico"]),
  MOTOR("otros_clientes", "K", "Datos de otros clientes", ["a que hora tiene cita jorge"]),
  MOTOR("cita_nueva", "L", "Cita nueva (barbero y dueño)", []),
  {
    id: "resumen_dia", familia: "L", titulo: "Resumen del día", equipo: true, frases: [], patrones: [],
    variables: ["equipo.barbero", "equipo.cantidad", "equipo.citas", "equipo.libre"],
    variantes: [
      { id: "con_citas", nombre: "Con citas", cuando: "El barbero tiene citas hoy (se envía a las 08:00)", pie: "Libre: {equipo.libre}",
        texto: "Buenos días, *{equipo.barbero}*. Hoy tienes *{equipo.cantidad}*:\n{equipo.citas}", botones: [], enlace: { tipo: "agenda", titulo: "Ver mi agenda" } },
      { id: "sin_citas", nombre: "Sin citas", cuando: "No tiene citas hoy", texto: "Buenos días, *{equipo.barbero}*. Hoy todavía no tienes citas.", botones: [] },
    ],
  },
  {
    id: "llego_cliente", familia: "L", titulo: "¿Llegó el cliente?", equipo: true, frases: [], patrones: [],
    variables: ["equipo.cliente", "cita.hora", "cita.servicio"],
    variantes: [
      { id: "pregunta", nombre: "Pregunta", cuando: "15 minutos después del inicio de la cita",
        texto: "¿Llegó *{equipo.cliente}* ({cita.hora}, {cita.servicio})?", botones: [b("eq-llego", "Sí, ya está aquí"), b("eq-novino", "No vino")] },
      { id: "llego", nombre: "Llegó", cuando: "El barbero tocó «Sí, ya está aquí»", texto: "Anotado. Al terminar, cobra la cita desde el panel.", botones: [] },
      { id: "no_vino", nombre: "No vino", cuando: "El barbero tocó «No vino»", texto: "Anotado como «no vino». Tu hora quedó libre.", botones: [] },
    ],
  },
  {
    id: "bloquear", familia: "L", titulo: "Bloquear horario", equipo: true,
    frases: ["bloquea mi tarde", "bloquea de 14 a 17", "no voy a estar en la manana", "cierra mi agenda hoy"],
    patrones: [/\b(bloquea|bloquear|bloquealo|cierra|cerrar) (mi |la )?(agenda|tarde|manana|dia|horario|hoy|de \d)/],
    variables: ["equipo.desde", "equipo.hasta", "equipo.afectadas"],
    variantes: [
      { id: "confirmar", nombre: "Pide confirmar", cuando: "El barbero pide bloquear un rango",
        texto: "¿Bloqueo tu horario de hoy de *{equipo.desde}* a *{equipo.hasta}*? {equipo.afectadas}",
        botones: [b("eq-bloquear-si", "Bloquear"), b("eq-bloquear-no", "No bloquear")] },
      { id: "hecho", nombre: "Bloqueado", cuando: "Confirmó el bloqueo", texto: "Listo. Bloqueé tu horario de *{equipo.desde}* a *{equipo.hasta}*.", botones: [] },
      { id: "no_entendi", nombre: "No entendí", cuando: "No se entiende el rango",
        texto: "Dime el rango así: «bloquea de 14:00 a 17:00», «bloquea mi tarde» o «bloquea mi mañana».", botones: [] },
    ],
  },
];

/** Cambios del superadmin sobre el guion por defecto. Es lo que se guarda y versiona. */
export interface AjusteVariante {
  texto?: string;
  /** Títulos de los botones, en el mismo orden; los ids no cambian. */
  botones?: string[];
  enlace?: string;
  pie?: string;
  /** false: no manda foto aunque la variante la tenga. */
  foto?: boolean;
}

export interface AjusteSituacion {
  /** false: la situación se apaga y el mensaje sigue al motor de citas. */
  activa?: boolean;
  frasesExtra?: string[];
  variantes?: Record<string, AjusteVariante>;
}

export interface ContenidoGuion {
  situaciones: Record<string, AjusteSituacion>;
}

export const CONTENIDO_VACIO: ContenidoGuion = { situaciones: {} };

export interface SituacionResuelta extends SituacionGuion {
  activa: boolean;
  frasesExtra: string[];
}

/** Lee el contenido guardado sin confiar en su forma. */
export function leerContenido(guardado: unknown): ContenidoGuion {
  const raiz = guardado && typeof guardado === "object" ? (guardado as { situaciones?: unknown }).situaciones : null;
  if (!raiz || typeof raiz !== "object") return CONTENIDO_VACIO;
  const situaciones: Record<string, AjusteSituacion> = {};
  const texto = (v: unknown, max: number) => typeof v === "string" ? v.slice(0, max) : undefined;
  for (const base of GUION_BASE) {
    const a = (raiz as Record<string, unknown>)[base.id];
    if (!a || typeof a !== "object") continue;
    const crudo = a as Record<string, unknown>;
    const variantes: Record<string, AjusteVariante> = {};
    const vs = crudo.variantes && typeof crudo.variantes === "object" ? crudo.variantes as Record<string, unknown> : {};
    for (const v of base.variantes) {
      const x = vs[v.id];
      if (!x || typeof x !== "object") continue;
      const y = x as Record<string, unknown>;
      variantes[v.id] = {
        ...(texto(y.texto, 1000) !== undefined && { texto: texto(y.texto, 1000) }),
        ...(Array.isArray(y.botones) && { botones: y.botones.map((t) => String(t).slice(0, 20)).slice(0, 3) }),
        ...(texto(y.enlace, 20) !== undefined && { enlace: texto(y.enlace, 20) }),
        ...(texto(y.pie, 60) !== undefined && { pie: texto(y.pie, 60) }),
        ...(typeof y.foto === "boolean" && { foto: y.foto }),
      };
    }
    situaciones[base.id] = {
      ...(typeof crudo.activa === "boolean" && { activa: crudo.activa }),
      ...(Array.isArray(crudo.frasesExtra) && { frasesExtra: crudo.frasesExtra.map((f) => String(f).slice(0, 160)).slice(0, 200) }),
      ...(Object.keys(variantes).length && { variantes }),
    };
  }
  return { situaciones };
}

/** El guion por defecto con los cambios del superadmin aplicados. */
export function resolverGuion(contenido: ContenidoGuion): SituacionResuelta[] {
  return GUION_BASE.map((s) => {
    const a = contenido.situaciones[s.id] ?? {};
    return {
      ...s,
      activa: a.activa ?? true,
      frasesExtra: a.frasesExtra ?? [],
      variantes: s.variantes.map((v) => {
        const c = a.variantes?.[v.id];
        if (!c) return v;
        const foto = c.foto === false ? undefined : v.foto;
        return {
          ...v,
          ...(c.texto !== undefined && { texto: c.texto }),
          ...(c.pie !== undefined && { pie: c.pie || undefined }),
          botones: v.botones.map((boton, i) => ({ ...boton, titulo: c.botones?.[i]?.trim() || boton.titulo })),
          ...(v.enlace && { enlace: { ...v.enlace, titulo: c.enlace?.trim() || v.enlace.titulo } }),
          foto,
        };
      }),
    };
  });
}

/** Minúsculas, sin tildes ni signos al borde: como se comparan las frases. */
export function normalizarFrase(texto: string): string {
  return texto.trim().toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/[¿¡!?.,;:]+/g, " ")
    .replace(/\s+/g, " ").trim();
}

const VARIABLE = /\{([a-zA-Z]+(?:\.[a-zA-Z]+)?)\}/g;

/** Variables que usa un texto. */
export function variablesDe(texto: string): string[] {
  return [...texto.matchAll(VARIABLE)].map((m) => m[1]!);
}

/** Problemas de un texto editado: variables desconocidas o que la situación no puede llenar. */
export function revisarTexto(situacion: SituacionGuion, texto: string): string[] {
  const problemas: string[] = [];
  for (const v of variablesDe(texto)) {
    if (!(v in VARIABLES_GUION)) problemas.push(`La variable {${v}} no existe.`);
    else if (!situacion.variables.includes(v) && v !== "barberia" && v !== "cliente") problemas.push(`{${v}} no se puede usar en «${situacion.titulo}».`);
  }
  if ((texto.match(/\{/g) ?? []).length !== (texto.match(/\}/g) ?? []).length) problemas.push("Hay una llave sin cerrar.");
  return problemas;
}

/** Llena las variables. Devuelve también las que quedaron vacías, para que las pruebas las detecten. */
export function renderizar(texto: string, valores: Record<string, string | null | undefined>): { texto: string; vacias: string[] } {
  const vacias: string[] = [];
  const lleno = texto.replace(VARIABLE, (_, nombre: string) => {
    const valor = valores[nombre];
    if (valor === undefined || valor === null || valor === "") {
      // {cliente} y {referencias} son opcionales por diseño: van con su coma o su salto delante.
      if (nombre !== "cliente" && nombre !== "referencias") vacias.push(nombre);
      return "";
    }
    return valor;
  });
  return { texto: lleno.replace(/\*\s*\*/g, "").replace(/[ \t]{2,}/g, " ").replace(/ +([.,;:!?])/g, "$1").trim(), vacias };
}

/** Pregunta propia de una barbería que coincide con el mensaje. */
export function preguntaPropia<T extends { pregunta: string; frases: string[] }>(texto: string, preguntas: T[]): T | null {
  const t = normalizarFrase(texto);
  if (!t) return null;
  return preguntas.find((p) => [p.pregunta, ...p.frases].some((f) => {
    const n = normalizarFrase(f);
    return n.length >= 4 && (t === n || t.includes(n) || n.length >= 10 && n.includes(t) && t.length >= 8);
  })) ?? null;
}

/** La situación que corresponde a un mensaje escrito; null si ninguna (sigue el motor de citas). */
export function detectarSituacion(texto: string, guion: SituacionResuelta[]): SituacionResuelta | null {
  const t = normalizarFrase(texto);
  if (!t || t.length > 300) return null;
  const candidatas = guion.filter((s) => s.activa && !s.motor && !s.soloBoton && !s.equipo);
  return candidatas.find((s) => [...s.frases, ...s.frasesExtra].some((f) => normalizarFrase(f) === t))
    ?? candidatas.find((s) => s.patrones.some((p) => p.test(t)))
    ?? null;
}

/** Familias informativas (local, horario, promociones, redes, ubicación, pagos): dos de ellas se responden juntas. */
const FAMILIAS_COMBINABLES = new Set<FamiliaGuion>(["B", "C", "D", "E", "F", "G"]);

function esCombinable(s: Pick<SituacionGuion, "familia">): boolean {
  return FAMILIAS_COMBINABLES.has(s.familia);
}

/**
 * Segundo tema informativo del mismo mensaje («dónde están y aceptan qr?»): otra situación combinable,
 * distinta de la primera, que el texto también nombra. null si no hay o si la primera no es combinable.
 * Dentro de una familia los temas se pisan (los tres horarios; ubicación ya trae las referencias), salvo el parqueo.
 */
export function detectarOtraSituacion(texto: string, primera: SituacionResuelta, guion: SituacionResuelta[]): SituacionResuelta | null {
  if (!esCombinable(primera)) return null;
  const t = normalizarFrase(texto);
  if (!t || t.length > 300) return null;
  return guion.find((s) => s.activa && !s.motor && !s.soloBoton && !s.equipo && esCombinable(s) && s.id !== primera.id
    && (s.familia !== primera.familia || s.id === "parqueo" || primera.id === "parqueo") && s.patrones.some((p) => p.test(t))) ?? null;
}

/** Busca una situación por id (para botones `g:`). */
export function situacionPorId(guion: SituacionResuelta[], id: string): SituacionResuelta | null {
  return guion.find((s) => s.id === id && s.activa && !s.motor) ?? null;
}
