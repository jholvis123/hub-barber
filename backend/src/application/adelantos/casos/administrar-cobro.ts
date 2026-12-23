import {
  DIAS_AVISO_VENCE_QR, exigeAdelanto, qrVigente, validarAjustesAdelanto, venceQr, type EstadoPagoAdelanto,
} from "../../../domain/adelantos/adelanto.js";
import { Dinero } from "../../../domain/compartido/dinero.js";
import { ErrorNoEncontrado } from "../../../domain/compartido/error-dominio.js";
import { etiquetaHora, fechaLocal, minutoLocal } from "../../../domain/compartido/zona-horaria.js";
import type { OptimizadorImagenes } from "../../barberos/puertos/optimizador-imagenes.js";
import type { AlmacenArchivos } from "../../compartido/puertos/almacen-archivos.js";
import type { GeneradorId } from "../../compartido/puertos/generador-id.js";
import type { RegistroAuditoria } from "../../compartido/puertos/registro-auditoria.js";
import type { Reloj } from "../../compartido/puertos/reloj.js";
import type { Actor } from "../../compartido/seguridad/actor.js";
import type {
  AjustesAdelantoAdmin, CuentaCobroAdmin, FiltroPagosAdelanto, PagoAdelantoAdmin, RevisionAdelantoAdmin,
} from "../dto/adelantos.dto.js";
import type { PagoAdelantoDetalle, RepositorioAdelantos } from "../puertos/repositorio-adelantos.js";
import type { CobrarAdelanto } from "./cobrar-adelanto.js";

export interface DependenciasAdministrarCobro {
  adelantos: RepositorioAdelantos;
  cobro: Pick<CobrarAdelanto, "revisar">;
  archivos: AlmacenArchivos;
  optimizador: OptimizadorImagenes;
  ids: GeneradorId;
  auditoria: RegistroAuditoria;
  reloj: Reloj;
  /** Moneda y zona horaria de la barbería. */
  barberia(barberiaId: string): Promise<{ zonaHoraria: string } | null>;
}

const FILTROS: Record<FiltroPagosAdelanto, readonly EstadoPagoAdelanto[]> = {
  por_verificar: ["en_revision"],
  esperando: ["esperando"],
  historial: ["aprobado", "vencido", "cancelado"],
};
const MS_DIA = 86_400_000;

/** El panel del dueño: el QR, el porcentaje y el plazo, y la bandeja de comprobantes por verificar. */
export class AdministrarCobro {
  constructor(private readonly d: DependenciasAdministrarCobro) {}

  async obtener(barberiaId: string): Promise<CuentaCobroAdmin> {
    const [cuenta, porVerificar] = await Promise.all([
      this.d.adelantos.cuenta(barberiaId),
      this.d.adelantos.listar(barberiaId, ["en_revision"], 100),
    ]);
    const ahora = this.d.reloj.ahora();
    const qr = cuenta.qr;
    return {
      ...cuenta.ajustes,
      qr: qr ? {
        url: this.d.archivos.urlPublica(qr.clave), subidoEn: qr.subidoEn.toISOString(), venceEn: qr.venceEn.toISOString(),
        vigente: qrVigente(qr, ahora), porVencer: qrVigente(qr, ahora) && +qr.venceEn - +ahora <= DIAS_AVISO_VENCE_QR * MS_DIA,
      } : null,
      pideAdelanto: exigeAdelanto(cuenta, ahora),
      porVerificar: porVerificar.length,
    };
  }

  async guardarAjustes(actor: Actor, barberiaId: string, ajustes: AjustesAdelantoAdmin): Promise<CuentaCobroAdmin> {
    await this.existe(barberiaId);
    const validos = validarAjustesAdelanto(ajustes);
    await this.d.adelantos.guardarAjustes(barberiaId, validos);
    await this.d.auditoria.registrar(actor, { accion: "adelanto.ajustes", entidad: "barberia", entidadId: barberiaId, barberiaId, detalles: { ...validos } });
    return this.obtener(barberiaId);
  }

  /** El QR nuevo reemplaza al anterior y vale un año desde hoy. */
  async subirQr(actor: Actor, barberiaId: string, datos: Uint8Array): Promise<CuentaCobroAdmin> {
    await this.existe(barberiaId);
    const anterior = (await this.d.adelantos.cuenta(barberiaId)).qr;
    // Sin recortar: el QR debe quedar entero para que el banco lo lea.
    const imagen = await this.d.optimizador.optimizar(datos, { anchoMax: 1200, altoMax: 1600 });
    const clave = `barberias/${barberiaId}/qr-cobro/${this.d.ids.nuevo()}.${imagen.extension}`;
    await this.d.archivos.guardar(clave, imagen.datos);
    const ahora = this.d.reloj.ahora();
    await this.d.adelantos.guardarQr(barberiaId, { clave, subidoEn: ahora, venceEn: venceQr(ahora) });
    if (anterior) await this.d.archivos.eliminar(anterior.clave).catch(() => {});
    await this.d.auditoria.registrar(actor, { accion: "adelanto.qr", entidad: "barberia", entidadId: barberiaId, barberiaId });
    return this.obtener(barberiaId);
  }

  async quitarQr(actor: Actor, barberiaId: string): Promise<CuentaCobroAdmin> {
    const anterior = (await this.d.adelantos.cuenta(barberiaId)).qr;
    await this.d.adelantos.guardarQr(barberiaId, null);
    if (anterior) await this.d.archivos.eliminar(anterior.clave).catch(() => {});
    await this.d.auditoria.registrar(actor, { accion: "adelanto.qr-quitar", entidad: "barberia", entidadId: barberiaId, barberiaId });
    return this.obtener(barberiaId);
  }

  async listarPagos(barberiaId: string, filtro: FiltroPagosAdelanto): Promise<PagoAdelantoAdmin[]> {
    const zona = (await this.existe(barberiaId)).zonaHoraria;
    const pagos = await this.d.adelantos.listar(barberiaId, FILTROS[filtro], filtro === "historial" ? 50 : 100);
    return pagos.map((p) => this.aDto(p, zona));
  }

  async revisar(actor: Actor, barberiaId: string, pagoId: string, aprobado: boolean): Promise<RevisionAdelantoAdmin> {
    const zona = (await this.existe(barberiaId)).zonaHoraria;
    const r = await this.d.cobro.revisar(barberiaId, pagoId, aprobado, actor.administradorId);
    if (r.resultado === "no-encontrado") throw new ErrorNoEncontrado("El adelanto no existe");
    await this.d.auditoria.registrar(actor, {
      accion: aprobado ? "adelanto.aprobar" : "adelanto.rechazar", entidad: "reserva", entidadId: r.pago.reservaId, barberiaId,
      detalles: { resultado: r.resultado, montoCentavos: r.pago.montoCentavos },
    });
    const actual = await this.d.adelantos.pago(barberiaId, pagoId);
    return { resultado: r.resultado, confirmada: "confirmada" in r && r.confirmada, pago: this.aDto(actual ?? r.pago, zona) };
  }

  private aDto(p: PagoAdelantoDetalle, zona: string): PagoAdelantoAdmin {
    const r = p.reserva;
    return {
      id: p.id, reservaId: p.reservaId, estado: p.estado, montoCentavos: p.montoCentavos,
      montoTexto: Dinero.deCentavos(p.montoCentavos, p.moneda).formatear(), precioTexto: Dinero.deCentavos(r.precioCentavos, p.moneda).formatear(),
      cliente: r.cliente, telefono: r.telefono, servicio: r.servicio, barbero: r.barbero,
      fecha: fechaLocal(r.inicio, zona), hora: etiquetaHora(minutoLocal(r.inicio, zona)), estadoCita: r.estado,
      comprobanteUrl: p.comprobanteClave ? this.d.archivos.urlPublica(p.comprobanteClave) : null,
      comprobanteEn: p.comprobanteEn?.toISOString() ?? null, venceEn: p.venceEn.toISOString(), revisadoEn: p.revisadoEn?.toISOString() ?? null,
      rechazos: p.rechazos,
    };
  }

  private async existe(barberiaId: string) {
    const b = await this.d.barberia(barberiaId);
    if (!b) throw new ErrorNoEncontrado("La barbería no existe");
    return b;
  }
}
