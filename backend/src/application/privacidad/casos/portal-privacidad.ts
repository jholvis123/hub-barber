import { ErrorDemasiadosIntentos, ErrorReglaNegocio } from "../../../domain/compartido/error-dominio.js";
import type { Reloj } from "../../compartido/puertos/reloj.js";
import type { AltaPrivacidad, CodigosPrivacidad, SolicitudesPrivacidad } from "../puertos/solicitudes-privacidad.js";

export class PortalPrivacidad {
  constructor(private readonly repo: SolicitudesPrivacidad, private readonly codigos: CodigosPrivacidad, private readonly reloj: Reloj) {}

  async crear(datos: AltaPrivacidad, ip: string, trampa: string) {
    await this.limitar("alta-ip", ip, 5);
    if (trampa) throw new ErrorReglaNegocio("No se pudo registrar la solicitud.");
    await this.limitar("alta-global", "portal", 150);
    const codigo = this.codigos.generar();
    await this.repo.crear(datos, this.codigos.huella(codigo));
    return { codigo };
  }

  async seguimiento(codigo: string, ip: string, mensaje?: string) {
    await this.limitar("consulta-ip", ip, 90);
    return this.repo.seguimiento(this.codigos.huella(codigo), mensaje);
  }

  async barberias(termino: string, ip: string) {
    await this.limitar("busqueda-ip", ip, 90);
    return this.repo.barberias(termino);
  }

  private async limitar(ambito: string, valor: string, maximo: number) {
    const ahora = this.reloj.ahora();
    if (!await this.repo.consumirLimite(this.codigos.claveLimite(ambito, valor), ahora, maximo)) {
      throw new ErrorDemasiadosIntentos("Se alcanzó el límite de solicitudes. Intenta más tarde.", Math.ceil((3_600_000 - ahora.getTime() % 3_600_000) / 1000));
    }
  }
}
