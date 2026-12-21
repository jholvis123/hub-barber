import { ErrorConflicto, ErrorNoEncontrado, ErrorReglaNegocio } from "../../../domain/compartido/error-dominio.js";
import type { ReglasBarberia } from "../../../domain/barberias/reglas-barberia.js";
import { estadoTarjeta, SALDO_VACIO, type SaldoSellos } from "../../../domain/fidelidad/tarjeta-sellos.js";
import type { AdministrarReglas } from "../../barberias/casos/administrar-reglas.js";
import type { RegistroAuditoria } from "../../compartido/puertos/registro-auditoria.js";
import type { Reloj } from "../../compartido/puertos/reloj.js";
import type { Actor } from "../../compartido/seguridad/actor.js";
import type { TarjetaSellosDto } from "../dto/tarjeta-sellos.dto.js";
import type { NotificadorSellos } from "../puertos/notificador-sellos.js";
import type { ClienteTarjeta, NuevoMovimientoSello, RepositorioSellos } from "../puertos/repositorio-sellos.js";

export interface DependenciasTarjetaSellos {
  sellos: RepositorioSellos;
  reglas: Pick<AdministrarReglas, "obtener" | "exigir">;
  notificador: NotificadorSellos;
  auditoria: RegistroAuditoria;
  reloj: Reloj;
}

/**
 * Tarjeta de sellos por cliente (identificado por su teléfono): cada cita cobrada suma un sello
 * y al llegar a la meta el siguiente servicio es gratis. Si la barbería la apagó, todo devuelve null.
 */
export class TarjetaSellos {
  constructor(private readonly d: DependenciasTarjetaSellos) {}

  async deCliente(barberiaId: string, clienteId: string): Promise<TarjetaSellosDto | null> {
    const fidelidad = await this.fidelidad(barberiaId);
    if (!fidelidad) return null;
    return this.armar(await this.d.sellos.saldo(barberiaId, clienteId), fidelidad);
  }

  /** Tarjeta y contacto del cliente, para avisarle por WhatsApp. */
  async paraAviso(barberiaId: string, clienteId: string): Promise<{ cliente: ClienteTarjeta; tarjeta: TarjetaSellosDto } | null> {
    const [fidelidad, cliente] = await Promise.all([this.fidelidad(barberiaId), this.d.sellos.cliente(barberiaId, clienteId)]);
    if (!fidelidad || !cliente) return null;
    return { cliente, tarjeta: this.armar(await this.d.sellos.saldo(barberiaId, clienteId), fidelidad) };
  }

  /** Tarjetas de varios clientes, para la lista del panel. */
  async deClientes(barberiaId: string, clienteIds: string[]): Promise<Map<string, TarjetaSellosDto> | null> {
    const fidelidad = await this.fidelidad(barberiaId);
    if (!fidelidad) return null;
    const saldos = await this.d.sellos.saldos(barberiaId, clienteIds);
    return new Map(clienteIds.map((id) => [id, this.armar(saldos.get(id) ?? SALDO_VACIO, fidelidad)]));
  }

  /** Tarjeta del cliente de una cita (para ofrecer el premio al cobrarla). */
  async deReserva(barberiaId: string, reservaId: string): Promise<TarjetaSellosDto | null> {
    const fidelidad = await this.fidelidad(barberiaId);
    if (!fidelidad) return null;
    const cliente = await this.d.sellos.clienteDeReserva(barberiaId, reservaId);
    if (!cliente) throw new ErrorNoEncontrado("La cita no existe");
    return this.armar(await this.d.sellos.saldo(barberiaId, cliente.id), fidelidad);
  }

  /** Tarjeta de un teléfono ya verificado (enlace del bot). Un teléfono nuevo tiene la tarjeta vacía. */
  async porTelefono(barberiaId: string, telefono: string): Promise<TarjetaSellosDto | null> {
    const fidelidad = await this.fidelidad(barberiaId);
    if (!fidelidad) return null;
    const cliente = await this.d.sellos.clientePorTelefono(barberiaId, telefono);
    return this.armar(cliente ? await this.d.sellos.saldo(barberiaId, cliente.id) : SALDO_VACIO, fidelidad);
  }

  /**
   * Suma el sello de una cita cobrada y avisa al cliente por WhatsApp si la barbería lo pide.
   * Si la cita ya había sumado (o canjeado), no hace nada.
   */
  async sumarVisita(actor: Actor, barberiaId: string, reservaId: string): Promise<TarjetaSellosDto | null> {
    const fidelidad = await this.fidelidad(barberiaId);
    if (!fidelidad) return null;
    const cliente = await this.d.sellos.clienteDeReserva(barberiaId, reservaId);
    if (!cliente) throw new ErrorNoEncontrado("La cita no existe");
    const tarjeta = await this.sumar(actor, barberiaId, cliente.id, reservaId, fidelidad);
    if (tarjeta && fidelidad.enviarWhatsapp) await this.d.notificador.selloSumado({ barberiaId, clienteId: cliente.id });
    return tarjeta ?? this.deCliente(barberiaId, cliente.id);
  }

  /** Sello de una visita sin reserva (la anota el dueño desde la ficha del cliente). */
  async sumarManual(actor: Actor, barberiaId: string, clienteId: string): Promise<TarjetaSellosDto> {
    if (actor.rol) await this.d.reglas.exigir(barberiaId, actor.rol, "verClientes");
    const fidelidad = await this.fidelidad(barberiaId);
    if (!fidelidad) throw new ErrorReglaNegocio("La tarjeta de sellos está apagada en esta barbería");
    const cliente = await this.d.sellos.cliente(barberiaId, clienteId);
    if (!cliente) throw new ErrorNoEncontrado("El cliente no existe");
    const tarjeta = (await this.sumar(actor, barberiaId, clienteId, null, fidelidad))!;
    await this.d.auditoria.registrar(actor, {
      accion: "cliente.sello",
      entidad: "cliente",
      entidadId: clienteId,
      barberiaId,
      detalles: { sellos: tarjeta.sellos },
    });
    if (fidelidad.enviarWhatsapp) await this.d.notificador.selloSumado({ barberiaId, clienteId });
    return tarjeta;
  }

  /** Lanza si el cliente de la cita no tiene el premio listo (se revisa antes de cobrar gratis). */
  async exigirPremio(barberiaId: string, reservaId: string): Promise<void> {
    const tarjeta = await this.deReserva(barberiaId, reservaId);
    if (!tarjeta) throw new ErrorReglaNegocio("La tarjeta de sellos está apagada en esta barbería");
    if (!tarjeta.premioListo) throw new ErrorReglaNegocio(`Este cliente aún no tiene su premio: le faltan ${tarjeta.faltan} sellos`);
  }

  /** Usa el premio en una cita: descuenta la meta de la tarjeta. La cita no suma sello. */
  async canjear(actor: Actor, barberiaId: string, reservaId: string): Promise<TarjetaSellosDto> {
    const fidelidad = await this.fidelidad(barberiaId);
    if (!fidelidad) throw new ErrorReglaNegocio("La tarjeta de sellos está apagada en esta barbería");
    const cliente = await this.d.sellos.clienteDeReserva(barberiaId, reservaId);
    if (!cliente) throw new ErrorNoEncontrado("La cita no existe");
    const ahora = this.d.reloj.ahora();
    const saldo = await this.d.sellos.saldo(barberiaId, cliente.id);
    const estado = estadoTarjeta(saldo, fidelidad, ahora);
    if (!estado.premioListo) throw new ErrorReglaNegocio(`Este cliente aún no tiene su premio: le faltan ${estado.faltan} sellos`);
    const ok = await this.d.sellos.registrar([
      this.movimiento(actor, barberiaId, cliente.id, "canje", -estado.meta, reservaId, ahora),
    ]);
    if (!ok) throw new ErrorConflicto("Esta cita ya movió la tarjeta de sellos");
    return this.armar({ saldo: saldo.saldo - estado.meta, ultimoSello: saldo.ultimoSello, canjes: saldo.canjes + 1 }, fidelidad);
  }

  /** Da de baja los sellos vencidos (si hay) y suma uno. null si la cita ya había movido la tarjeta. */
  private async sumar(
    actor: Actor,
    barberiaId: string,
    clienteId: string,
    reservaId: string | null,
    fidelidad: ReglasBarberia["fidelidad"],
  ): Promise<TarjetaSellosDto | null> {
    const ahora = this.d.reloj.ahora();
    const saldo = await this.d.sellos.saldo(barberiaId, clienteId);
    const { vencidos } = estadoTarjeta(saldo, fidelidad, ahora);
    const movimientos: NuevoMovimientoSello[] = [];
    if (vencidos > 0) movimientos.push(this.movimiento(actor, barberiaId, clienteId, "vencido", -vencidos, null, ahora));
    movimientos.push(this.movimiento(actor, barberiaId, clienteId, reservaId ? "visita" : "manual", 1, reservaId, ahora));
    if (!(await this.d.sellos.registrar(movimientos))) return null;
    return this.armar({ saldo: saldo.saldo - vencidos + 1, ultimoSello: ahora, canjes: saldo.canjes }, fidelidad);
  }

  private movimiento(
    actor: Actor,
    barberiaId: string,
    clienteId: string,
    tipo: NuevoMovimientoSello["tipo"],
    cantidad: number,
    reservaId: string | null,
    creadoEn: Date,
  ): NuevoMovimientoSello {
    return { barberiaId, clienteId, tipo, cantidad, reservaId, registradoPorId: actor.administradorId, creadoEn };
  }

  private armar(saldo: SaldoSellos, fidelidad: ReglasBarberia["fidelidad"]): TarjetaSellosDto {
    const e = estadoTarjeta(saldo, fidelidad, this.d.reloj.ahora());
    return {
      sellos: e.sellos,
      meta: e.meta,
      faltan: e.faltan,
      premio: fidelidad.premio,
      premioListo: e.premioListo,
      canjes: saldo.canjes,
      nueva: saldo.ultimoSello === null,
      vencen: fidelidad.sellosVencen,
    };
  }

  private async fidelidad(barberiaId: string): Promise<ReglasBarberia["fidelidad"] | null> {
    const { fidelidad } = await this.d.reglas.obtener(barberiaId);
    return fidelidad.activa ? fidelidad : null;
  }
}
