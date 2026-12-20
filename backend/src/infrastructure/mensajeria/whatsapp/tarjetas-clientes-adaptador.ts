import type { TarjetaClienteAviso, TarjetasClientes } from "../../../application/bot-whatsapp/puertos/tarjetas-clientes.js";
import type { TarjetaSellos } from "../../../application/fidelidad/casos/tarjeta-sellos.js";

/** El bot lee la tarjeta de sellos a través de su caso de uso. */
export class TarjetasClientesAdaptador implements TarjetasClientes {
  constructor(private readonly tarjetas: Pick<TarjetaSellos, "paraAviso">) {}

  async tarjeta(barberiaId: string, clienteId: string): Promise<TarjetaClienteAviso | null> {
    const r = await this.tarjetas.paraAviso(barberiaId, clienteId);
    if (!r) return null;
    const { cliente, tarjeta } = r;
    return {
      nombre: cliente.nombre,
      telefono: cliente.telefono,
      sellos: tarjeta.sellos,
      meta: tarjeta.meta,
      faltan: tarjeta.faltan,
      premio: tarjeta.premio,
      premioListo: tarjeta.premioListo,
    };
  }
}
