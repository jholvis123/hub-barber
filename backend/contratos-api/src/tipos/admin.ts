// Contrato de la API del panel (/api/admin).

import type { EstadoLlegada, EstiloBarberos, EstiloServicios, MediaServicio, Ubicacion } from "./api.js";

export type RolAdministrador = "SUPERADMIN" | "DUENO" | "BARBERO";

export interface AdministradorSesion {
  id: string;
  correo: string;
  nombre: string;
  rol: RolAdministrador;
  barberiaId: string | null;
}

export interface AccesoBarberoPanel {
  id: string;
  correo: string;
  activo: boolean;
}

export interface AgendaBarberoPanel {
  fecha: string;
  hoy: string;
  zonaHoraria: string;
  citas: {
    id: string;
    inicio: string;
    fin: string;
    estado: EstadoCita;
    cliente: string | null;
    servicio: string;
  }[];
}

/** Cuenta de dueño de una barbería. */
export interface DuenoAdmin {
  id: string;
  correo: string;
  nombre: string;
  activo: boolean;
  ultimoIngresoEn: string | null;
}

export interface DatosDuenoAdmin {
  correo: string;
  nombre: string;
  /** Contraseña inicial; el dueño la cambia en Ajustes. */
  contrasena: string;
}

/** Lo que el dueño puede cambiar de su barbería. */
export type CambiosBarberiaDueno = Pick<DatosBarberiaAdmin, "nombre" | "direccion" | "ubicacion" | "marca" | "pedirServicio" | "whatsappDueno">;

/** Colores y texto de marca que edita el panel. */
export interface MarcaAdmin {
  colorPrimario?: string;
  colorFondo?: string;
  logoTexto?: string;
}

export interface BarberiaAdmin {
  id: string;
  slug: string;
  nombre: string;
  direccion: string | null;
  /** Punto en el mapa para "Cómo llegar". */
  ubicacion: Ubicacion | null;
  fotoEntradaUrl: string | null;
  zonaHoraria: string;
  moneda: string;
  temaId: string;
  marca: MarcaAdmin;
  pedirServicio: boolean;
  estiloServicios: EstiloServicios;
  estiloBarberos: EstiloBarberos;
  whatsappPhoneNumberId: string | null;
  whatsappNumero: string | null;
  /** WhatsApp del dueño: recibe los avisos de citas. */
  whatsappDueno: string | null;
  activa: boolean;
  urlReserva: string;
  creadoEn: string;
  totales: { barberosActivos: number; serviciosActivos: number; reservasProximas: number };
}

export interface DatosBarberiaAdmin {
  slug: string;
  nombre: string;
  direccion?: string | null;
  ubicacion?: Ubicacion | null;
  zonaHoraria?: string;
  temaId?: string;
  marca?: MarcaAdmin;
  pedirServicio?: boolean;
  estiloServicios?: EstiloServicios;
  estiloBarberos?: EstiloBarberos;
  whatsappPhoneNumberId?: string | null;
  whatsappNumero?: string | null;
  whatsappDueno?: string | null;
}

export type CambiosBarberiaAdmin = Partial<DatosBarberiaAdmin> & { activa?: boolean };

export interface ServicioAdmin {
  id: string;
  nombre: string;
  descripcion: string | null;
  precioCentavos: number;
  precioTexto: string;
  duracionMin: number;
  orden: number;
  activo: boolean;
  barberosActivos: number;
  media: MediaServicio | null;
}

export interface DatosServicioAdmin {
  nombre: string;
  descripcion?: string | null;
  /** En bolivianos. */
  precio: number;
  duracionMin: number;
  asignarATodos?: boolean;
}

export type CambiosServicioAdmin = Partial<Omit<DatosServicioAdmin, "asignarATodos">> & { activo?: boolean };

export interface BarberoAdmin {
  id: string;
  nombre: string;
  especialidad: string | null;
  /** Recibe los avisos de sus citas. */
  whatsapp: string | null;
  activo: boolean;
  orden: number;
  fotoUrl: string | null;
  fotoCuerpoUrl: string | null;
  servicioIds: string[];
  tieneHorario: boolean;
  reservasProximas: number;
}

export interface DatosBarberoAdmin {
  nombre: string;
  especialidad?: string | null;
  whatsapp?: string | null;
  servicioIds?: string[];
}

export type CambiosBarberoAdmin = Partial<Omit<DatosBarberoAdmin, "servicioIds">> & { activo?: boolean };

export type TipoFotoBarbero = "retrato" | "cuerpo";

export interface FranjaHorario {
  /** 0 = domingo ... 6 = sábado */
  diaSemana: number;
  /** Minutos desde medianoche, hora local. */
  inicioMin: number;
  finMin: number;
}

export interface BloqueoAdmin {
  id: string;
  inicio: string;
  fin: string;
  motivo: string | null;
}

export interface BloqueoCreadoAdmin extends BloqueoAdmin {
  reservasAfectadas: number;
}

export interface EntradaAuditoria {
  id: string;
  accion: string;
  entidad: string;
  entidadId: string | null;
  barberiaId: string | null;
  detalles: unknown;
  ip: string | null;
  creadoEn: string;
  administrador: { id: string; nombre: string; correo: string } | null;
}

// ─── Agenda y clientes ───

export type EstadoCita = "PENDIENTE" | "CONFIRMADA" | "CANCELADA" | "COMPLETADA" | "NO_ASISTIO";
export type AccionCita = "confirmar" | "cancelar" | "completar" | "no-asistio";

export interface CitaAgenda {
  id: string;
  inicio: string;
  fin: string;
  estado: EstadoCita;
  precioCentavos: number;
  precioTexto: string;
  notas: string | null;
  /** Aviso del cliente desde "Cómo llegar". */
  llegada: EstadoLlegada | null;
  llegadaEn: string | null;
  creadoEn: string;
  barbero: { id: string; nombre: string };
  servicio: { id: string; nombre: string };
  cliente: { id: string; nombre: string | null; telefono: string };
}

export interface AgendaAdmin {
  desde: string;
  hasta: string;
  citas: CitaAgenda[];
  resumen: {
    total: number;
    vigentes: number;
    completadas: number;
    noAsistio: number;
    canceladas: number;
    ingresoEstimadoCentavos: number;
    ingresoEstimadoTexto: string;
  };
}

export interface ClienteResumen {
  id: string;
  nombre: string | null;
  telefono: string;
  creadoEn: string;
  citas: { total: number; completadas: number; noAsistio: number; canceladas: number; proximas: number };
  ultimaCita: string | null;
  proximaCita: string | null;
}

export interface ClienteDetalle extends ClienteResumen {
  historial: { id: string; inicio: string; estado: EstadoCita; barbero: string; servicio: string; precioTexto: string }[];
}
