import type { FastifyReply, FastifyRequest } from "fastify";
import type { ResolverBarberia } from "../../../application/barberias/casos/resolver-barberia.js";
import type { AccesoReserva } from "../../../application/reservas/casos/acceso-reserva.js";
import type { CancelarReserva, ConfirmarReserva } from "../../../application/reservas/casos/cambiar-estado-reserva.js";
import type { CrearReserva } from "../../../application/reservas/casos/crear-reserva.js";
import type { LeerInvitacion } from "../../../application/reservas/casos/leer-invitacion.js";
import type { ObtenerReserva } from "../../../application/reservas/casos/obtener-reserva.js";
import type { AvisarLlegada } from "../../../application/reservas/casos/avisar-llegada.js";
import type { TarjetaSellos } from "../../../application/fidelidad/casos/tarjeta-sellos.js";
import {
  esquemaCuerpoGestion,
  esquemaCuerpoInvitacion,
  esquemaCuerpoLlegada,
  esquemaCuerpoNuevaReserva,
  esquemaParamsBarberia,
  esquemaParamsReserva,
} from "./reserva.esquemas.js";

export interface CasosUsoReserva {
  resolverBarberia: ResolverBarberia;
  crear: CrearReserva;
  obtener: ObtenerReserva;
  confirmar: ConfirmarReserva;
  cancelar: CancelarReserva;
  acceso: AccesoReserva;
  leerInvitacion: LeerInvitacion;
  avisarLlegada: AvisarLlegada;
  tarjetaSellos: Pick<TarjetaSellos, "porTelefono">;
}

export class ReservaControlador {
  constructor(private readonly casos: CasosUsoReserva) {}

  /**
   * Datos que trae el enlace del bot, para rellenar el formulario (el teléfono no se puede cambiar).
   * El teléfono viene verificado, así que también se muestra su tarjeta de sellos.
   */
  invitacion = async (peticion: FastifyRequest, respuesta: FastifyReply) => {
    const { slug } = esquemaParamsBarberia.parse(peticion.params);
    const { token } = esquemaCuerpoInvitacion.parse(peticion.body);
    const barberiaId = await this.casos.resolverBarberia.ejecutar(slug);
    const { telefono, nombre } = await this.casos.leerInvitacion.ejecutar(token, barberiaId);
    const tarjeta = await this.casos.tarjetaSellos.porTelefono(barberiaId, telefono);
    return respuesta.send({ telefono, nombre, tarjeta });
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

  /** "Voy en camino" / "Ya llegué", desde la página Cómo llegar. */
  llegada = async (peticion: FastifyRequest, respuesta: FastifyReply) => {
    const barberiaId = await this.autorizar(peticion);
    const { id } = esquemaParamsReserva.parse(peticion.params);
    const { estado } = esquemaCuerpoLlegada.parse(peticion.body);
    return respuesta.send(await this.casos.avisarLlegada.ejecutar(barberiaId, id, estado));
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
