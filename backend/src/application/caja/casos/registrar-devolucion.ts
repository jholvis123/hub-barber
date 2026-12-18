import { Dinero } from "../../../domain/compartido/dinero.js";
import { ErrorNoEncontrado, ErrorReglaNegocio, ErrorValidacion } from "../../../domain/compartido/error-dominio.js";
import { comisionPerdida } from "../../../domain/pagos/liquidacion.js";
import type { AdministrarReglas } from "../../barberias/casos/administrar-reglas.js";
import type { RegistroAuditoria } from "../../compartido/puertos/registro-auditoria.js";
import type { Reloj } from "../../compartido/puertos/reloj.js";
import type { Actor } from "../../compartido/seguridad/actor.js";
import type { DatosDevolucionDto, DevolucionRegistradaDto } from "../dto/caja.dto.js";
import type { RepositorioDevoluciones } from "../puertos/repositorio-devoluciones.js";
import type { AdministrarCaja } from "./administrar-caja.js";

const LARGO_NOTA = 120;

export interface DependenciasDevolucion {
  devoluciones: RepositorioDevoluciones;
  caja: Pick<AdministrarCaja, "efectivoEnCaja">;
  reglas: Pick<AdministrarReglas, "exigir">;
  monedaDe: (barberiaId: string) => Promise<string | null>;
  auditoria: RegistroAuditoria;
  reloj: Reloj;
}

/**
 * Devuelve dinero de una cita ya cobrada (todo o una parte).
 * Si fue falla del barbero pierde la comisión de lo devuelto; si no, la conserva.
 * En efectivo sale de la caja abierta; por QR se devuelve fuera de la caja.
 */
export class RegistrarDevolucion {
  constructor(private readonly d: DependenciasDevolucion) {}

  async ejecutar(actor: Actor, barberiaId: string, reservaId: string, datos: DatosDevolucionDto): Promise<DevolucionRegistradaDto> {
    if (actor.rol) await this.d.reglas.exigir(barberiaId, actor.rol, "registrarDevolucion");
    const cobro = await this.d.devoluciones.cobroDeReserva(barberiaId, reservaId);
    if (!cobro) throw new ErrorNoEncontrado("Esta cita no tiene un cobro para devolver");

    const disponible = cobro.cobradoCentavos - cobro.devueltoCentavos;
    if (disponible <= 0) throw new ErrorReglaNegocio("Ya se devolvió todo lo cobrado en esta cita");
    if (!Number.isInteger(datos.montoCentavos) || datos.montoCentavos <= 0) throw new ErrorValidacion("Escribe cuánto se devuelve");
    if (datos.montoCentavos > disponible) throw new ErrorValidacion("No puedes devolver más de lo que se cobró");
    const nota = datos.nota?.trim() || null;
    if (nota && nota.length > LARGO_NOTA) throw new ErrorValidacion(`La nota es muy larga (máximo ${LARGO_NOTA} caracteres)`);

    let salida: { cajaId: string; nota: string } | null = null;
    if (cobro.metodo === "EFECTIVO") {
      const caja = await this.d.caja.efectivoEnCaja(barberiaId);
      if (!caja) throw new ErrorReglaNegocio("Se cobró en efectivo: abre la caja para sacar la devolución");
      if (datos.montoCentavos > caja.esperadoCentavos) throw new ErrorReglaNegocio("No hay tanto efectivo en la caja");
      salida = { cajaId: caja.cajaId, nota: [cobro.cliente, cobro.servicio].filter(Boolean).join(" · ") };
    }

    const perdida = datos.culpaBarbero
      ? comisionPerdida({ cobradoCentavos: cobro.cobradoCentavos, comisionCentavos: cobro.comisionCentavos, yaPerdidaCentavos: cobro.perdidaCentavos }, datos.montoCentavos)
      : 0;
    await this.d.devoluciones.registrar({
      barberiaId,
      cobroId: cobro.id,
      barberoId: cobro.barberoId,
      montoCentavos: datos.montoCentavos,
      culpaBarbero: datos.culpaBarbero,
      comisionPerdidaCentavos: perdida,
      metodo: cobro.metodo,
      nota,
      registradoPorId: actor.administradorId,
      en: this.d.reloj.ahora(),
      salida,
    });
    await this.d.auditoria.registrar(actor, {
      accion: "reserva.devolucion",
      entidad: "reserva",
      entidadId: reservaId,
      barberiaId,
      detalles: { montoCentavos: datos.montoCentavos, culpaBarbero: datos.culpaBarbero, comisionPerdidaCentavos: perdida, metodo: cobro.metodo },
    });

    const moneda = (await this.d.monedaDe(barberiaId)) ?? "BOB";
    const texto = (c: number) => Dinero.deCentavos(c, moneda).formatear();
    return {
      reservaId,
      devueltoCentavos: cobro.devueltoCentavos + datos.montoCentavos,
      devueltoTexto: texto(cobro.devueltoCentavos + datos.montoCentavos),
      comisionPerdidaCentavos: perdida,
      comisionPerdidaTexto: texto(perdida),
      metodo: cobro.metodo,
      deCaja: salida !== null,
    };
  }
}
