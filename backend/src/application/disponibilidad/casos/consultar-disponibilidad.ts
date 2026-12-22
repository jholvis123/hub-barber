import type { Reloj } from "../../compartido/puertos/reloj.js";
import { ErrorNoEncontrado, ErrorValidacion } from "../../../domain/compartido/error-dominio.js";
import { RangoTiempo } from "../../../domain/compartido/rango-tiempo.js";
import {
  diaSemana,
  etiquetaHora,
  instanteDesdeHoraLocal,
  sumarDias,
} from "../../../domain/compartido/zona-horaria.js";
import { calcularHorarios } from "../../../domain/disponibilidad/calcular-horarios.js";
import { FranjaLaboral } from "../../../domain/disponibilidad/franja-laboral.js";
import type { ConsultaDisponibilidad, RespuestaDisponibilidad } from "../dto/disponibilidad.dto.js";
import type { ContextoDisponibilidad, FranjaGuardada, FuenteDatosDisponibilidad, TramoOcupado } from "../puertos/fuente-datos-disponibilidad.js";

export interface OpcionesDisponibilidad {
  intervaloMinPorDefecto: number;
  anticipacionMinimaMinPorDefecto: number;
}

const OPCIONES_POR_DEFECTO: OpcionesDisponibilidad = {
  intervaloMinPorDefecto: 30,
  anticipacionMinimaMinPorDefecto: 60,
};

/** Devuelve los horarios de un barbero para un servicio en un día, marcando cuáles están libres. */
export class ConsultarDisponibilidad {
  constructor(
    private readonly fuente: FuenteDatosDisponibilidad,
    private readonly reloj: Reloj,
    private readonly opciones: OpcionesDisponibilidad = OPCIONES_POR_DEFECTO,
  ) {}

  async ejecutar(consulta: ConsultaDisponibilidad): Promise<RespuestaDisponibilidad> {
    const { barberiaId, barberoId, servicioId, fecha } = consulta;
    const dia = diaSemana(fecha); // valida el formato de la fecha antes de ir a la base de datos

    const contexto = await this.fuente.obtenerContexto(barberiaId, barberoId, servicioId);
    if (!contexto) {
      throw new ErrorNoEncontrado("El barbero o el servicio no existen en esta barbería");
    }

    const zona = contexto.zonaHoraria;
    const desde = instanteDesdeHoraLocal(fecha, 0, zona);
    const hasta = instanteDesdeHoraLocal(sumarDias(fecha, 1), 0, zona);

    const [franjas, ocupados] = await Promise.all([
      this.fuente.obtenerFranjas(barberoId, dia),
      this.fuente.obtenerOcupados(barberoId, desde, hasta),
    ]);

    return this.calcular(fecha, contexto, franjas, ocupados, this.reloj.ahora());
  }

  /** Lee la agenda de un conjunto acotado de días sin repetir las reservas, horarios ni la validación por día. */
  async rango(consulta: Omit<ConsultaDisponibilidad, "fecha"> & { desde: string; hasta: string }): Promise<RespuestaDisponibilidad[]> {
    const { barberiaId, barberoId, servicioId, desde, hasta } = consulta;
    diaSemana(desde);
    diaSemana(hasta);
    if (hasta < desde || hasta > sumarDias(desde, 13)) throw new ErrorValidacion("Rango de disponibilidad inválido.");
    const contexto = await this.fuente.obtenerContexto(barberiaId, barberoId, servicioId);
    if (!contexto) throw new ErrorNoEncontrado("El barbero o el servicio no existen en esta barbería");
    const fechas: string[] = [];
    for (let fecha = desde; fecha <= hasta; fecha = sumarDias(fecha, 1)) fechas.push(fecha);
    const dias = new Set(fechas.map(diaSemana));
    const [franjas, ocupados] = await Promise.all([
      this.fuente.obtenerFranjasSemanales?.(barberoId) ?? Promise.all([...dias].map(async (dia) =>
        (await this.fuente.obtenerFranjas(barberoId, dia)).map((franja) => ({ ...franja, diaSemana: dia })))).then((r) => r.flat()),
      this.fuente.obtenerOcupados(barberoId, instanteDesdeHoraLocal(desde, 0, contexto.zonaHoraria),
        instanteDesdeHoraLocal(sumarDias(hasta, 1), 0, contexto.zonaHoraria)),
    ]);
    const ahora = this.reloj.ahora();
    return fechas.map((fecha) => {
      const dia = diaSemana(fecha);
      const inicioLocal = instanteDesdeHoraLocal(fecha, 0, contexto.zonaHoraria);
      const finLocal = instanteDesdeHoraLocal(sumarDias(fecha, 1), 0, contexto.zonaHoraria);
      return this.calcular(fecha, contexto, franjas.filter((f) => f.diaSemana === dia),
        ocupados.filter((o) => o.inicio < finLocal && o.fin > inicioLocal), ahora);
    });
  }

  private calcular(fecha: string, contexto: ContextoDisponibilidad, franjas: FranjaGuardada[], ocupados: TramoOcupado[], ahora: Date): RespuestaDisponibilidad {
    const zona = contexto.zonaHoraria;
    const candidatos = calcularHorarios({
      fecha,
      zonaHoraria: zona,
      franjas: franjas.map((f) => FranjaLaboral.crear(f.inicioMin, f.finMin)),
      ocupados: ocupados.map((o) => RangoTiempo.crear(o.inicio, o.fin)),
      duracionMin: contexto.duracionMin,
      intervaloMin: contexto.intervaloMin ?? this.opciones.intervaloMinPorDefecto,
      ahora,
      anticipacionMinimaMin: contexto.anticipacionMinimaMin ?? this.opciones.anticipacionMinimaMinPorDefecto,
    });

    return {
      fecha,
      zonaHoraria: zona,
      horarios: candidatos.map((c) => ({
        inicio: c.horario.inicio.toISOString(),
        fin: c.horario.fin.toISOString(),
        hora: etiquetaHora(c.minutoLocal),
        disponible: c.disponible,
      })),
    };
  }
}
