export interface AjustesWhatsappAdmin {
  chatbot: boolean;
  bienvenida: string;
  funciones: Record<"servicios" | "barberos" | "horarios" | "reservas" | "cancelaciones" | "avisarCliente" | "avisarBarbero" | "avisarDueno", boolean>;
  plantillas: {
    idioma: string;
    confirmacion: string | null;
    recordatorio: string | null;
    cancelacion: string | null;
    equipo: string | null;
    cierreCaja: string | null;
  };
}

export interface WhatsappAdmin {
  estado: "pendiente" | "verificada" | "expirada" | "revocada";
  phoneNumberId: string | null;
  wabaId: string | null;
  numero: string | null;
  expiraEn: string | null;
  verificadaEn: string | null;
  ajustes: AjustesWhatsappAdmin;
  simuladorDisponible: boolean;
}

export interface DatosConexionWhatsappAdmin {
  phoneNumberId: string;
  wabaId: string;
  numero: string;
  expiraEn: string | null;
}

export interface RespuestaSimuladorWhatsapp {
  texto: string;
  paso: string;
  abrirWeb: boolean;
}
