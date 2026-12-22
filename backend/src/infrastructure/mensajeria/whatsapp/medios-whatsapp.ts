import sharp from "sharp";
import type { ImagenAlmacen } from "../../../application/bot-whatsapp/mensajes/mensaje-saliente.js";

/** Lee un archivo del almacén por su clave; null si ya no existe. */
export interface LectorArchivos {
  leer(clave: string): Promise<Uint8Array | null>;
}

/** Meta borra lo subido a los 30 días: se reutiliza el id hasta 25 y después se vuelve a subir. */
const VIGENCIA_MS = 25 * 24 * 60 * 60_000;
const MAXIMO_ENTRADAS = 500;

/**
 * Prepara las fotos del almacén para la cabecera de un mensaje de WhatsApp y recuerda su id en Meta.
 * Las fotos se guardan en WebP, que WhatsApp no acepta: se convierten a JPEG y, si tienen zonas
 * transparentes (un retrato recortado), se aplanan sobre un color. Subir una foto en cada mensaje
 * haría más lenta la respuesta, por eso se guarda el id por número y archivo.
 */
export class MediosWhatsapp {
  private readonly ids = new Map<string, { id: string; subidoEn: number }>();

  constructor(private readonly archivos: LectorArchivos, private readonly ahora: () => number = Date.now) {}

  /** Id de Meta de la foto para ese número; null si la foto ya no existe o no es una imagen válida. */
  async idPara(phoneNumberId: string, imagen: ImagenAlmacen, subir: (jpeg: Uint8Array) => Promise<string>): Promise<string | null> {
    const clave = this.clave(phoneNumberId, imagen);
    const guardado = this.ids.get(clave);
    if (guardado && this.ahora() - guardado.subidoEn < VIGENCIA_MS) return guardado.id;
    const jpeg = await this.convertir(imagen);
    if (!jpeg) return null;
    const id = await subir(jpeg);
    this.ids.delete(clave);
    this.ids.set(clave, { id, subidoEn: this.ahora() });
    if (this.ids.size > MAXIMO_ENTRADAS) this.ids.delete(this.ids.keys().next().value!);
    return id;
  }

  /** Si Meta rechaza un id (por ejemplo, ya venció), la próxima vez se vuelve a subir. */
  olvidar(phoneNumberId: string, imagen: ImagenAlmacen): void {
    this.ids.delete(this.clave(phoneNumberId, imagen));
  }

  private clave(phoneNumberId: string, imagen: ImagenAlmacen) {
    return `${phoneNumberId}\n${imagen.clave}\n${imagen.fondo ?? ""}`;
  }

  private async convertir(imagen: ImagenAlmacen): Promise<Uint8Array | null> {
    const datos = await this.archivos.leer(imagen.clave);
    if (!datos) return null;
    try {
      const jpeg = await sharp(datos, { limitInputPixels: 40_000_000 })
        .rotate()
        .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
        .flatten({ background: imagen.fondo ?? "#ffffff" })
        .jpeg({ quality: 82, mozjpeg: true })
        .toBuffer();
      return new Uint8Array(jpeg);
    } catch {
      return null;
    }
  }
}
