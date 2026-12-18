import type { Reloj } from "../../../compartido/contratos/reloj.js";
import { ErrorNoEncontrado } from "../../../compartido/reglas/error-dominio.js";
import { RangoTiempo } from "../../../compartido/reglas/rango-tiempo.js";
import {
  diaSemana,
  etiquetaHora,
  instanteDesdeHoraLocal,
  sumarDias,
} from "../../../compartido/reglas/zona-horaria.js";
import { calcularHorarios } from "../reglas/calcular-horarios.js";
import { FranjaLaboral } from "../reglas/franja-laboral.js";
import type { ConsultaDisponibilidad, RespuestaDisponibilidad } from "../contratos/disponibilidad.dto.js";
import type { FuenteDatosDisponibilidad } from "../contratos/fuente-datos-disponibilidad.js";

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

    const candidatos = calcularHorarios({
      fecha,
      zonaHoraria: zona,
      franjas: franjas.map((f) => FranjaLaboral.crear(f.inicioMin, f.finMin)),
      ocupados: ocupados.map((o) => RangoTiempo.crear(o.inicio, o.fin)),
      duracionMin: contexto.duracionMin,
      intervaloMin: contexto.intervaloMin ?? this.opciones.intervaloMinPorDefecto,
      ahora: this.reloj.ahora(),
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
