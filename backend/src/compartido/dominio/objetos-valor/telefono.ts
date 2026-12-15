import { ErrorValidacion } from "../errores/error-dominio.js";

/** Largo del número nacional (sin prefijo) por país. Si el país no está, solo se valida E.164. */
const LARGO_NACIONAL: Record<string, number> = {
  "591": 8, // Bolivia: móviles 6xxxxxxx / 7xxxxxxx
};

/**
 * Teléfono normalizado en formato E.164 (+59171234567).
 * Acepta lo que escribe un humano ("7123 4567", "+591 712-34567")
 * y lo que envía WhatsApp ("59171234567").
 */
export class Telefono {
  private constructor(readonly valor: string) {}

  static crear(texto: string, prefijoPais = "+591"): Telefono {
    const prefijo = prefijoPais.replace(/^\+/, "");
    let limpio = texto.trim().replace(/[\s\-().]/g, "");

    if (limpio.startsWith("00")) limpio = `+${limpio.slice(2)}`;

    if (!limpio.startsWith("+")) {
      const largoNacional = LARGO_NACIONAL[prefijo];
      const yaTraePrefijo =
        limpio.startsWith(prefijo) && (largoNacional === undefined || limpio.length === prefijo.length + largoNacional);
      limpio = yaTraePrefijo ? `+${limpio}` : `+${prefijo}${limpio.replace(/^0+/, "")}`;
    }

    if (!/^\+[1-9]\d{7,14}$/.test(limpio)) {
      throw new ErrorValidacion(`Teléfono inválido: "${texto}"`);
    }

    for (const [codigo, largo] of Object.entries(LARGO_NACIONAL)) {
      if (limpio.startsWith(`+${codigo}`) && limpio.length !== 1 + codigo.length + largo) {
        throw new ErrorValidacion(`Teléfono inválido: "${texto}" (se esperaban ${largo} dígitos después de +${codigo})`);
      }
    }

    return new Telefono(limpio);
  }

  /** Formato que usa la API de WhatsApp: sin "+". */
  paraWhatsapp(): string {
    return this.valor.slice(1);
  }

  esIgualA(otro: Telefono): boolean {
    return this.valor === otro.valor;
  }

  toString(): string {
    return this.valor;
  }
}

/** Campo de teléfono que se puede dejar vacío: "" o null -> null; si no, E.164 validado. */
export function telefonoOpcional(valor: string | null | undefined): string | null {
  return valor?.trim() ? Telefono.crear(valor).valor : null;
}
