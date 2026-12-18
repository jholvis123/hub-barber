import type { ResumenCajaAviso, ResumenesCaja } from "../../../application/bot-whatsapp/puertos/resumenes-caja.js";
import type { AdministrarCaja } from "../../../application/caja/casos/administrar-caja.js";

/** El bot lee el resumen de la caja a través de su caso de uso. */
export class ResumenesCajaAdaptador implements ResumenesCaja {
  constructor(private readonly caja: Pick<AdministrarCaja, "resumen">) {}

  async resumen(barberiaId: string, cajaId: string): Promise<ResumenCajaAviso | null> {
    const r = await this.caja.resumen(barberiaId, cajaId);
    if (!r) return null;
    const { caja } = r;
    return {
      barberia: r.barberia,
      zonaHoraria: r.zonaHoraria,
      abiertaEn: new Date(caja.abiertaEn),
      cerradaEn: caja.cerradaEn ? new Date(caja.cerradaEn) : null,
      cerradaPor: caja.cerradaPor,
      cobros: caja.cobros,
      efectivo: caja.textos.efectivo,
      qr: caja.textos.qr,
      salidas: caja.textos.salidas,
      esperado: caja.textos.esperado,
      contado: caja.textos.contado,
      diferenciaCentavos: caja.diferenciaCentavos,
      diferencia: caja.textos.diferencia,
    };
  }
}
