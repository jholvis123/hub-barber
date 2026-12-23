import { ErrorNoAutorizado, ErrorNoEncontrado } from "../../../domain/compartido/error-dominio.js";
import { diaSemana, fechaLocal, instanteDesdeHoraLocal, sumarDias } from "../../../domain/compartido/zona-horaria.js";
import type { Reloj } from "../../compartido/puertos/reloj.js";
import type { AdministradorAutenticado } from "../../sesiones/dto/administrador.dto.js";
import type { ConsultasAgenda } from "../puertos/consultas-agenda.js";

export class ConsultarAgendaBarbero {
  constructor(private readonly consultas: ConsultasAgenda, private readonly reloj: Reloj) {}

  async ejecutar(cuenta: AdministradorAutenticado, dia?: string, vista: "dia" | "semana" = "dia") {
    const { rol, barberiaId, barberoId } = cuenta;
    if (rol !== "BARBERO" || !barberiaId || !barberoId) {
      throw new ErrorNoAutorizado("No tienes acceso a esta agenda");
    }
    const barberia = await this.consultas.barberia(barberiaId);
    if (!barberia) throw new ErrorNoEncontrado("La barbería no existe");

    const { zonaHoraria } = barberia;
    const hoy = fechaLocal(this.reloj.ahora(), zonaHoraria);
    const fecha = dia ?? hoy;
    const primero = vista === "semana" ? sumarDias(fecha, -diaSemana(fecha)) : fecha;
    const desde = instanteDesdeHoraLocal(primero, 0, zonaHoraria);
    const hasta = instanteDesdeHoraLocal(sumarDias(primero, vista === "semana" ? 7 : 1), 0, zonaHoraria);
    const citas = await this.consultas.listar({ barberiaId, barberoId, desde, hasta });

    return {
      fecha, hoy, zonaHoraria,
      citas: citas.map(({ id, inicio, fin, estado, cliente, servicio }) => ({
        id, inicio: inicio.toISOString(), fin: fin.toISOString(), estado,
        cliente: cliente.nombre, servicio: servicio.nombre,
      })),
    };
  }
}
