import type { AjustesWhatsapp } from "./conexiones-whatsapp.js";

/** Datos de la barbería que necesita la mensajería. */
export interface BarberiaMensajeria {
  revisionCatalogo?: bigint;
  id: string;
  slug: string;
  nombre: string;
  direccion: string | null;
  zonaHoraria: string;
  /** Número de WhatsApp conectado (id de Meta). */
  phoneNumberId: string | null;
  verificadaWhatsappEn?: Date;
  messagingAccountId?: string;
  coexistencia?: boolean;
  temaId: string;
  colorPrimario: string | null;
  /** Clave en el almacén de la foto de la entrada del local. */
  fotoEntrada?: string | null;
  ajustesWhatsapp?: AjustesWhatsapp;
  plantillasPropias?: boolean;
}

/** Alguien de la barbería que recibe los avisos de citas por WhatsApp. */
export interface ContactoEquipo {
  rol: "barbero" | "dueno";
  nombre: string | null;
  /** E.164 */
  telefono: string;
}

export interface DirectorioBarberias {
  porPhoneNumberId(phoneNumberId: string): Promise<BarberiaMensajeria | null>;
  porId(barberiaId: string): Promise<BarberiaMensajeria | null>;
  /** WhatsApp del barbero y del dueño. */
  contactosEquipo(barberiaId: string, barberoId: string): Promise<ContactoEquipo[]>;
  /** WhatsApp del dueño (E.164), si lo tiene. */
  telefonoDueno(barberiaId: string): Promise<string | null>;
  /** true si ese teléfono es del dueño o de un barbero activo de la barbería. */
  esDelEquipo(barberiaId: string, telefono: string): Promise<boolean>;
}

/** Los números dedicados no heredan ventanas de mensajes del canal anterior. */
export function numeroParaVentana(barberia: BarberiaMensajeria): string | undefined {
  return barberia.plantillasPropias ? barberia.phoneNumberId ?? undefined : undefined;
}
