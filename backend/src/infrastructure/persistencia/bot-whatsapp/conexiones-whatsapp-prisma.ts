import { ErrorConflicto } from "../../../domain/compartido/error-dominio.js";
import { AJUSTES_WHATSAPP, type AjustesWhatsapp, type ConexionWhatsapp, type ConexionesWhatsapp, type DatosConexionWhatsapp } from "../../../application/bot-whatsapp/puertos/conexiones-whatsapp.js";
import type { ConexionWhatsapp as Fila } from "../generado/client.js";
import type { BaseDatos } from "../prisma.js";

function aConexion(fila: Fila | null): ConexionWhatsapp | null {
  if (!fila) return null;
  const ajustes = fila.ajustes as Partial<AjustesWhatsapp>;
  return { ...fila, ajustes: {
    ...AJUSTES_WHATSAPP, ...ajustes,
    funciones: { ...AJUSTES_WHATSAPP.funciones, ...ajustes.funciones },
    plantillas: { ...AJUSTES_WHATSAPP.plantillas, ...ajustes.plantillas },
  } };
}

export class ConexionesWhatsappPrisma implements ConexionesWhatsapp {
  constructor(private readonly db: BaseDatos) {}

  async porBarberia(barberiaId: string) {
    return aConexion(await this.db.conexionWhatsapp.findUnique({ where: { barberiaId } }));
  }

  async porNumero(phoneNumberId: string) {
    return aConexion(await this.db.conexionWhatsapp.findUnique({ where: { phoneNumberId } }));
  }

  async guardarAjustes(barberiaId: string, ajustes: AjustesWhatsapp) {
    await this.db.conexionWhatsapp.upsert({
      where: { barberiaId }, create: { barberiaId, ajustes: { ...ajustes } }, update: { ajustes: { ...ajustes } },
    });
  }

  async conectar(barberiaId: string, datos: DatosConexionWhatsapp, verificadaEn: Date) {
    try {
      await this.db.conexionWhatsapp.upsert({
        where: { barberiaId }, create: { barberiaId, ...datos, verificadaEn },
        update: { ...datos, verificadaEn, revocadaEn: null },
      });
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
        throw new ErrorConflicto("El número de Meta ya pertenece a otra conexión");
      }
      throw error;
    }
  }

  async revocar(barberiaId: string, revocadaEn: Date) {
    await this.db.conexionWhatsapp.updateMany({ where: { barberiaId }, data: { revocadaEn } });
  }
}
