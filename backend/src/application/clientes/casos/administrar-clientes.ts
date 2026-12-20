import type { Reloj } from "../../compartido/puertos/reloj.js";
import { ErrorNoEncontrado } from "../../../domain/compartido/error-dominio.js";
import { Dinero } from "../../../domain/compartido/dinero.js";
import type { TarjetaSellos } from "../../fidelidad/casos/tarjeta-sellos.js";
import type { TarjetaSellosDto } from "../../fidelidad/dto/tarjeta-sellos.dto.js";
import type { ClienteDetalleDto, ClienteResumenDto } from "../dto/cliente-admin.dto.js";
import type { ClienteLeido, ConsultasClientesAdmin } from "../puertos/consultas-clientes-admin.js";

const VIGENTES = ["PENDIENTE", "CONFIRMADA"];

/** Clientes de una barbería con su historial: quién viene seguido, quién falta. */
export class AdministrarClientes {
  constructor(
    private readonly consultas: ConsultasClientesAdmin,
    private readonly reloj: Reloj,
    private readonly tarjetas: Pick<TarjetaSellos, "deCliente" | "deClientes">,
  ) {}

  async listar(barberiaId: string, filtro: { buscar?: string; limite?: number }): Promise<ClienteResumenDto[]> {
    await this.exigirBarberia(barberiaId);
    const buscar = filtro.buscar?.trim() || undefined;
    const limite = Math.min(Math.max(filtro.limite ?? 50, 1), 200);
    const ahora = this.reloj.ahora();
    const clientes = await this.consultas.listar(barberiaId, { buscar, limite });
    const tarjetas = await this.tarjetas.deClientes(barberiaId, clientes.map((c) => c.id));
    return clientes.map((c) => resumir(c, ahora, tarjetas?.get(c.id) ?? null));
  }

  async obtener(barberiaId: string, clienteId: string): Promise<ClienteDetalleDto> {
    const moneda = await this.exigirBarberia(barberiaId);
    const cliente = await this.consultas.obtener(barberiaId, clienteId);
    if (!cliente) throw new ErrorNoEncontrado("El cliente no existe");
    const tarjeta = await this.tarjetas.deCliente(barberiaId, clienteId);
    return {
      ...resumir(cliente, this.reloj.ahora(), tarjeta),
      historial: cliente.citas.map((c) => ({
        id: c.id,
        inicio: c.inicio.toISOString(),
        estado: c.estado,
        barbero: c.barbero,
        servicio: c.servicio,
        precioTexto: Dinero.deCentavos(c.precioCentavos, moneda).formatear(),
      })),
    };
  }

  private async exigirBarberia(barberiaId: string): Promise<string> {
    const moneda = await this.consultas.moneda(barberiaId);
    if (!moneda) throw new ErrorNoEncontrado("La barbería no existe");
    return moneda;
  }
}

/** Cuenta las citas por resultado y ubica la última y la próxima. */
export function resumir(c: ClienteLeido, ahora: Date, tarjeta: TarjetaSellosDto | null = null): ClienteResumenDto {
  const contar = (estado: string) => c.citas.filter((x) => x.estado === estado).length;
  const proximas = c.citas
    .filter((x) => VIGENTES.includes(x.estado) && x.inicio >= ahora)
    .sort((a, b) => a.inicio.getTime() - b.inicio.getTime());
  const ultima = c.citas.reduce<Date | null>((max, x) => (!max || x.inicio > max ? x.inicio : max), null);
  return {
    id: c.id,
    nombre: c.nombre,
    telefono: c.telefono,
    creadoEn: c.creadoEn.toISOString(),
    citas: {
      total: c.citas.length,
      completadas: contar("COMPLETADA"),
      noAsistio: contar("NO_ASISTIO"),
      canceladas: contar("CANCELADA"),
      proximas: proximas.length,
    },
    ultimaCita: ultima?.toISOString() ?? null,
    proximaCita: proximas[0]?.inicio.toISOString() ?? null,
    tarjeta,
  };
}
