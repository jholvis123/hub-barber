import type { BarberiaPublicaDto } from "../../barberias/dto/barberia-publica.dto.js";
import { diaSemana, fechaLocal, sumarDias } from "../../../domain/compartido/zona-horaria.js";
import type { EstadoConversacion } from "../puertos/conversaciones-whatsapp.js";
import type { EntradaInterpretacion } from "../puertos/interpretador-conversacion.js";

const COMANDOS = new Set(["hola", "menu", "web", "equipo", "servicios", "barberos", "horarios", "reservar", "cancelar", "reprogramar", "mas", "anterior", "confirmar", "confirmar cita"]);
const DIAS = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];
const ORDINALES = ["primer[oa]?", "segund[oa]", "tercer[oa]?", "cuart[oa]", "quint[oa]", "sext[oa]", "septim[oa]", "octav[oa]"];

export function normalizarChat(texto: string): string {
  return texto.trim().toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/^[¿¡]+|[.!?]+$/g, "").trim();
}

export function reglaChat(texto: string, estado: EstadoConversacion, hoy: string): string | null {
  const comando = normalizarChat(texto);
  if (/[¿?]/.test(texto) && /^(confirmar(?: cita)?|si\b|de acuerdo\b)/.test(comando)) return null;
  if (COMANDOS.has(comando) || /^[1-8]$/.test(comando)) return comando;
  if (/^(no|no,? gracias)$/.test(comando) && estado.paso.startsWith("confirmar")) return "menu";
  if (/^(buenas|buenos dias|buenas tardes|buenas noches)$/.test(comando)) return "hola";
  if (/^(que servicios (tienen|ofrecen)|precios)$/.test(comando)) return "servicios";
  if (/^(mis citas|mis reservas|ver mis citas)$/.test(comando)) return "mis_citas";
  if (estado.opciones?.length) {
    const ordinal = ORDINALES.findIndex((patron) => new RegExp(`^(?:(?:el|la) )?${patron}(?: opcion| horario)?$`).test(comando));
    if (ordinal >= 0) return String(ordinal + 1);
  }
  if (/^(si|si,? confirmo|de acuerdo|si,? cancela(la)?|si,? reserva(la)?)$/.test(comando)) {
    if (estado.paso === "confirmar" && !comando.includes("cancela")) return "confirmar";
    if (estado.paso === "confirmar-cancelacion" && !comando.includes("reserva")) return "confirmar";
    if (estado.paso === "confirmar-cita" && !comando.includes("cancela")) return "confirmar cita";
    if (estado.paso === "confirmar-reprogramacion" && !/cancela|reserva/.test(comando)) return "confirmar";
  }
  if (estado.paso === "fecha") {
    if (/^\d{4}-\d\d-\d\d$/.test(comando)) return comando;
    if (comando === "hoy") return hoy;
    if (comando === "manana") return sumarDias(hoy, 1);
    if (comando === "pasado manana") return sumarDias(hoy, 2);
    const dia = DIAS.indexOf(comando.replace(/^el /, ""));
    if (dia >= 0) return sumarDias(hoy, (dia - diaSemana(hoy) + 7) % 7);
  }
  return null;
}

export function minimizarTexto(texto: string): string {
  return texto.replace(/https?:\/\/\S+/gi, "[enlace]")
    .replace(/\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/gi, "[correo]")
    .replace(/(?<!\w)(?:\+?\d[\s().-]*){8,}(?!\d)/g, "[número] ")
    .replace(/\b(?:ci|c\.i\.|carnet|cédula|documento)\s*(?:n[.º°]?\s*)?[:#]?\s*\d[\d.-]*/gi, "[documento]")
    .replace(/[a-z0-9_+/=-]{24,}/gi, "[dato privado]")
    .slice(0, 500);
}

export function contextoInterpretacion(
  texto: string, nombre: string | null, telefono: string, barberia: BarberiaPublicaDto, estado: EstadoConversacion, ahora: Date,
) {
  // No se pide al proveedor interpretar turnos donde podría viajar una credencial pegada en el chat.
  if (/\b(?:contrase[nñ]a|password|bearer|api[ _-]?key|clave secreta|token)\b/i.test(texto)) return null;
  const servicios = barberia.servicios.slice(0, 30);
  const barberos = barberia.barberos.slice(0, 30);
  const memoria = { ...estado.memoria, ...estado };
  const indice = (opciones: { id: string }[], id?: string) => opciones.findIndex((x) => x.id === id) + 1 || null;
  const numeros = telefono.replace(/\D/g, "");
  const sinTelefono = numeros ? texto.replaceAll(telefono, "[teléfono]").replaceAll(numeros, "[teléfono]") : texto;
  const mensaje = nombre?.trim()
    ? sinTelefono.replace(new RegExp(nombre.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), "[cliente]")
    : sinTelefono;
  const entrada: EntradaInterpretacion = {
    mensaje: minimizarTexto(mensaje),
    hoy: fechaLocal(ahora, barberia.zonaHoraria),
    zonaHoraria: barberia.zonaHoraria,
    servicios: servicios.map((s) => minimizarTexto(s.nombre).slice(0, 80)),
    barberos: barberos.map((b) => minimizarTexto(b.nombre).slice(0, 80)),
    contexto: {
      paso: estado.paso, intencion: estado.intencion ?? null,
      servicio: indice(servicios, memoria.servicioId), barbero: indice(barberos, memoria.barberoId),
      fecha: memoria.fecha ?? null, hora: memoria.horaSolicitada ?? null,
    },
  };
  return { entrada, servicios, barberos };
}
