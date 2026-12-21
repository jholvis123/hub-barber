import type { Reloj } from "../../compartido/puertos/reloj.js";
import { TIPOS_SINCRONIZACION, type EventoCoex, type MetaSincronizacion, type RepositorioSincronizacion } from "../puertos/sincronizacion-coex.js";

export class SincronizarCoexistencia {
  constructor(private readonly meta: MetaSincronizacion, private readonly repo: RepositorioSincronizacion,
    private readonly tokenActivo: (barberiaId: string, phoneNumberId: string) => Promise<string | null>, private readonly reloj: Reloj) {}

  async iniciar(barberiaId: string) {
    for (const tipo of TIPOS_SINCRONIZACION) {
      const ambito = await this.repo.reclamar(barberiaId, tipo, this.reloj.ahora());
      if (!ambito) continue;
      let solicitud: string | null = null;
      try {
        const token = await this.tokenActivo(barberiaId, ambito.phoneNumberId);
        if (token) solicitud = await this.meta.solicitarDatos(ambito.phoneNumberId, token, tipo);
      } catch { /* Meta puede haber aceptado la petición aunque se pierda el HTTP. No repetir automáticamente. */ }
      await this.repo.resultado(ambito, tipo, solicitud);
    }
  }

  recibir(evento: EventoCoex) { return this.repo.recibir(evento); }

  rechazarHistorial(phoneNumberId: string) { return this.repo.rechazarHistorial(phoneNumberId); }

  retirar(barberiaId: string) { return this.repo.retirar(barberiaId); }
}
