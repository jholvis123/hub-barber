import type { FastifyReply, FastifyRequest } from "fastify";
import type { ResolverBarberia } from "../../../barberias/aplicacion/casos-uso/resolver-barberia.js";
import type { AccesoReserva } from "../../aplicacion/casos-uso/acceso-reserva.js";
import type { CancelarReserva, ConfirmarReserva } from "../../aplicacion/casos-uso/cambiar-estado-reserva.js";
import type { CrearReserva } from "../../aplicacion/casos-uso/crear-reserva.js";
import type { LeerInvitacion } from "../../aplicacion/casos-uso/leer-invitacion.js";
import type { ObtenerReserva } from "../../aplicacion/casos-uso/obtener-reserva.js";
import {
  esquemaCuerpoGestion,
  esquemaCuerpoInvitacion,
  esquemaCuerpoNuevaReserva,
  esquemaParamsBarberia,
  esquemaParamsReserva,
} from "../esquemas/reserva.esquemas.js";

export interface CasosUsoReserva {
  resolverBarberia: ResolverBarberia;
  crear: CrearReserva;
  obtener: ObtenerReserva;
  confirmar: ConfirmarReserva;
  cancelar: CancelarReserva;
  acceso: AccesoReserva;
  leerInvitacion: LeerInvitacion;
}

export class ReservaControlador {
  constructor(private readonly casos: CasosUsoReserva) {}

  /** Datos que trae el enlace del bot, para rellenar el formulario (el teléfono no se puede cambiar). */
  invitacion = async (peticion: FastifyRequest, respuesta: FastifyReply) => {
    const { slug } = esquemaParamsBarberia.parse(peticion.params);
    const { token } = esquemaCuerpoInvitacion.parse(peticion.body);
    const barberiaId = await this.casos.resolverBarberia.ejecutar(slug);
    const { telefono, nombre } = await this.casos.leerInvitacion.ejecutar(token, barberiaId);
    return respuesta.send({ telefono, nombre });
  };

  crear = async (peticion: FastifyRequest, respuesta: FastifyReply) => {
    const { slug } = esquemaParamsBarberia.parse(peticion.params);
    const { invitacion, ...cuerpo } = esquemaCuerpoNuevaReserva.parse(peticion.body);
    const barberiaId = await this.casos.resolverBarberia.ejecutar(slug);

    // Con invitación, el teléfono verificado por WhatsApp manda sobre el escrito.
    const cliente = invitacion
      ? { ...cuerpo.cliente, telefono: (await this.casos.leerInvitacion.ejecutar(invitacion, barberiaId)).telefono }
      : cuerpo.cliente;

    const reserva = await this.casos.crear.ejecutar({ barberiaId, ...cuerpo, cliente });
    const tokenGestion = await this.casos.acceso.emitir(barberiaId, reserva.id);
    return respuesta.status(201).send({ ...reserva, tokenGestion });
  };

  obtener = async (peticion: FastifyRequest, respuesta: FastifyReply) => {
    const { slug, id } = esquemaParamsReserva.parse(peticion.params);
    const barberiaId = await this.casos.resolverBarberia.ejecutar(slug);
    return respuesta.send(await this.casos.obtener.ejecutar(barberiaId, id));
  };

  confirmar = async (peticion: FastifyRequest, respuesta: FastifyReply) => {
    const barberiaId = await this.autorizar(peticion);
    const { id } = esquemaParamsReserva.parse(peticion.params);
    return respuesta.send(await this.casos.confirmar.ejecutar(barberiaId, id));
  };

  cancelar = async (peticion: FastifyRequest, respuesta: FastifyReply) => {
    const barberiaId = await this.autorizar(peticion);
    const { id } = esquemaParamsReserva.parse(peticion.params);
    return respuesta.send(await this.casos.cancelar.ejecutar(barberiaId, id));
  };

  /** Cambiar una reserva exige el enlace de gestión que se entregó al crearla. */
  private async autorizar(peticion: FastifyRequest): Promise<string> {
    const { slug, id } = esquemaParamsReserva.parse(peticion.params);
    const { token } = esquemaCuerpoGestion.parse(peticion.body ?? {});
    const barberiaId = await this.casos.resolverBarberia.ejecutar(slug);
    await this.casos.acceso.verificar(token, barberiaId, id);
    return barberiaId;
  }
}
