import type { BarberiaPublicaDto } from "../../barberias/dto/barberia-publica.dto.js";
import type { ConsultarDisponibilidad } from "../../disponibilidad/casos/consultar-disponibilidad.js";
import { ErrorNoEncontrado, ErrorValidacion } from "../../../domain/compartido/error-dominio.js";
import { diaSemana, fechaLocal, leerFecha, sumarDias } from "../../../domain/compartido/zona-horaria.js";
import type { ConsultaAgendaChat, HorarioChat } from "../puertos/conversaciones-whatsapp.js";

type DisponibilidadChat = Pick<ConsultarDisponibilidad, "ejecutar"> & Partial<Pick<ConsultarDisponibilidad, "rango">>;
type Pareja = { barberoId: string; servicioId: string };
const MAX_BARBEROS = 16;
const CONCURRENCIA = 4;
const separador = "/";
export const claveHorario = (horario: HorarioChat) => [horario.barberoId, horario.servicioId, horario.inicio].join(separador);

export function ventanaAgenda(consulta: ConsultaAgendaChat, hoy: string, dias: number) {
  let desde = consulta.fecha ?? hoy;
  let hasta = consulta.hasta;
  const semana = (diaSemana(hoy) + 6) % 7; // lunes = 0
  switch (consulta.alcance) {
    case "dia": hasta = desde; break;
    case "semana": desde = hoy; hasta = sumarDias(hoy, 6 - semana); break;
    case "semana_siguiente": desde = sumarDias(hoy, 7 - semana); hasta = sumarDias(desde, 6); break;
    case "fin_de_semana":
      desde = sumarDias(hoy, Math.max(0, 5 - semana));
      hasta = sumarDias(hoy, 6 - semana);
      break;
  }
  leerFecha(desde);
  if (hasta) leerFecha(hasta);
  const maximo = sumarDias(hoy, 90);
  if (desde > maximo || (hasta && (hasta < desde || hasta < hoy))) throw new ErrorValidacion("Rango fuera de agenda.");
  if (desde < hoy) desde = hoy;
  const limite = sumarDias(desde, dias - 1);
  hasta = [hasta ?? limite, limite, maximo].sort()[0]!;
  return { desde, hasta };
}

/** Búsqueda de solo lectura: todos los IDs provienen del catálogo del tenant resuelto por el servidor. */
export class BuscarAgendaChat {
  constructor(private readonly disponibilidad: DisponibilidadChat, readonly horizonte = 7) {}

  async ejecutar(barberia: BarberiaPublicaDto, consulta: ConsultaAgendaChat, ahora: Date, alternativasDia = true, omitirDiaComprobado = false) {
    const hoy = fechaLocal(ahora, barberia.zonaHoraria);
    const ventana = ventanaAgenda(consulta, hoy, this.horizonte);
    const { desde, hasta } = ventana;
    // Si aún no se eligió servicio, basta probar el de menor duración por barbero:
    // si ningún turno admite el más corto, tampoco admite uno más largo.
    const servicios = barberia.servicios.filter((s) => !consulta.servicioId || s.id === consulta.servicioId)
      .sort((a, b) => a.duracionMin - b.duracionMin || a.precioCentavos - b.precioCentavos);
    const elegibles = barberia.barberos.flatMap((b) => {
      const servicio = servicios.find((s) => b.servicioIds.includes(s.id));
      return servicio ? [{ barberoId: b.id, servicioId: servicio.id }] : [];
    });
    const elegido = elegibles.filter((b) => b.barberoId === consulta.barberoId);
    const resto = elegibles.filter((b) => b.barberoId !== consulta.barberoId);
    const principal = consulta.barberoId && consulta.equipo !== "cualquiera" ? elegido : elegibles;
    const puedeAlternar = !!consulta.barberoId && consulta.equipo !== "solo";
    const limite = Math.min(this.horizonte, 14);
    const exclusiones = new Set(consulta.yaMostrados ?? []);
    const buscar = (pares: Pareja[], inicio: string, fin: string) =>
      this.consultar(barberia.id, pares.slice(0, MAX_BARBEROS), inicio, fin, consulta, exclusiones);
    const originales = omitirDiaComprobado ? [] : await buscar(principal, desde, hasta);
    const unDia = desde === hasta && consulta.alcance === "dia";
    const totales = { ...ventana, parcial: elegibles.length > MAX_BARBEROS && (consulta.equipo !== "solo" || !consulta.barberoId) };
    if (originales.length) return { ...totales, opciones: resumir(originales, consulta.alcance), alternativa: false, comproboDia: unDia };
    if (unDia && alternativasDia && !consulta.fechaEstricta) {
      // En el día solicitado, otra persona es una alternativa; en los días siguientes se conserva la preferencia.
      const hastaAlternativa = [sumarDias(desde, limite - 1), sumarDias(hoy, 90)].sort()[0]!;
      const mismoDia = puedeAlternar ? await buscar(resto, desde, desde) : [];
      let otrosDias = hastaAlternativa > desde
        ? await buscar(principal.length ? principal : puedeAlternar ? resto : [], sumarDias(desde, 1), hastaAlternativa) : [];
      if (!otrosDias.length && principal.length && puedeAlternar && hastaAlternativa > desde) {
        otrosDias = await buscar(resto, sumarDias(desde, 1), hastaAlternativa);
      }
      const opciones = [...resumir(mismoDia, "primero"), ...resumir(otrosDias, "proximos")].slice(0, 3);
      return { ...totales, hasta: hastaAlternativa, opciones, alternativa: opciones.length > 0, comproboDia: true };
    }
    const secundarias = puedeAlternar ? await buscar(resto, desde, hasta) : [];
    return { ...totales, opciones: resumir(secundarias, consulta.alcance), alternativa: secundarias.length > 0, comproboDia: unDia };
  }

  private async consultar(barberiaId: string, pares: Pareja[], desde: string, hasta: string, consulta: ConsultaAgendaChat,
    exclusiones: ReadonlySet<string>): Promise<HorarioChat[]> {
    const resultados: HorarioChat[] = [];
    for (let i = 0; i < pares.length; i += CONCURRENCIA) {
      const lote = await Promise.all(pares.slice(i, i + CONCURRENCIA).map(async (par) => {
        try {
          const clave = { barberiaId, ...par };
          const porDia = desde !== hasta && this.disponibilidad.rango
            ? await this.disponibilidad.rango({ ...clave, desde, hasta })
            : await this.porDia(clave, desde, hasta);
          return porDia.filter(({ fecha }) => !consulta.fechasMostradas?.includes(fecha))
            .flatMap(({ fecha, horarios }) => horarios.filter((h) => h.disponible && cumpleHora(h.hora, consulta))
            .map(({ hora, inicio }) => ({ ...par, fecha, hora, inicio })).filter((h) => !exclusiones.has(claveHorario(h))));
        } catch (error) {
          if (error instanceof ErrorNoEncontrado) return [];
          throw error;
        }
      }));
      resultados.push(...lote.flat());
    }
    return resultados.sort((a, b) => a.inicio.localeCompare(b.inicio) || a.barberoId.localeCompare(b.barberoId));
  }

  private async porDia(clave: { barberiaId: string } & Pareja, desde: string, hasta: string) {
    const respuestas = [];
    for (let fecha = desde; fecha <= hasta; fecha = sumarDias(fecha, 1)) {
      const respuesta = await this.disponibilidad.ejecutar({ ...clave, fecha });
      respuestas.push({ ...respuesta, fecha }); // mismo contrato incluso con los dobles de simulación
    }
    return respuestas;
  }
}

function cumpleHora(hora: string, consulta: ConsultaAgendaChat) {
  if (!consulta.hora) return true;
  if (consulta.franja === "desde") return hora > consulta.hora;
  if (consulta.franja === "hasta") return hora < consulta.hora;
  return hora === consulta.hora;
}

function resumir(horarios: HorarioChat[], alcance: ConsultaAgendaChat["alcance"]) {
  if (alcance === "primero") return horarios.slice(0, 1);
  if (alcance === "dia") return horarios.slice(0, 3);
  const fechas = new Set<string>();
  return horarios.filter((h) => !fechas.has(h.fecha) && fechas.add(h.fecha)).slice(0, 3);
}
