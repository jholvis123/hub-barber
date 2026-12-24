// Contrato de la API del panel (/api/admin).

import type { EstadoLlegada, EstiloBarberos, EstiloServicios, MediaServicio, TarjetaSellos, Ubicacion } from "./api.js";

export type RolAdministrador = "SUPERADMIN" | "DUENO" | "BARBERO" | "CAJERO";
/** Roles del equipo de una barbería. */
export type RolEquipo = Exclude<RolAdministrador, "SUPERADMIN">;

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
export type CambiosBarberiaDueno = Pick<DatosBarberiaAdmin, "nombre" | "direccion" | "referencias" | "ubicacion" | "marca" | "pedirServicio">;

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
  referencias: string | null;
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
  referencias?: string | null;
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
  /** % de comisión del barbero en este servicio (null = sin definir). */
  comisionPorcentaje: number | null;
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
  /** % de comisión del barbero (0–100). Obligatorio si la barbería paga "por servicio". */
  comisionPorcentaje?: number | null;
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
  /** false = falta definir cómo se le paga. */
  tieneAcuerdo: boolean;
  reservasProximas: number;
}

export interface DatosBarberoAdmin {
  nombre: string;
  especialidad?: string | null;
  whatsapp?: string | null;
  servicioIds?: string[];
  /** Cómo se le paga: obligatorio al agregarlo. */
  acuerdo: AcuerdoPagoDatos;
}

export type CambiosBarberoAdmin = Partial<Omit<DatosBarberoAdmin, "servicioIds" | "acuerdo">> & { activo?: boolean };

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
  /** null si no se cobró (aún o nunca). */
  cobro: CobroCita | null;
  /** Adelanto con QR de la cita (null si no se pidió). estado: esperando | en_revision | aprobado | vencido | cancelado. */
  adelanto?: { estado: string; montoCentavos: number; montoTexto: string } | null;
}

export interface CobroCita {
  cobradoCentavos: number;
  cobradoTexto: string;
  descuentoCentavos: number;
  comisionCentavos: number;
  comisionTexto: string;
  metodo: MetodoCobro;
  /** Devuelto después al cliente. */
  devueltoCentavos: number;
  devueltoTexto: string | null;
  /** Quién atendió (puede no ser el reservado). */
  atendio: { id: string; nombre: string };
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
    /** Atendidas que aún no se cobran. */
    porCobrar: number;
    cobradoCentavos: number;
    cobradoTexto: string;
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
  /** null si la barbería no usa la tarjeta de sellos. */
  tarjeta: TarjetaSellos | null;
}

export interface ClienteDetalle extends ClienteResumen {
  historial: { id: string; inicio: string; estado: EstadoCita; barbero: string; servicio: string; precioTexto: string }[];
}

/** La barbería de quien tiene sesión, para pintar su panel con el color de su web. */
export interface MiBarberiaPanel {
  id: string;
  nombre: string;
  temaId: string;
  colorPrimario: string | null;
  activa: boolean;
  urlReserva: string;
}

// ─── Reglas de la barbería (solo el superadmin las cambia) ───

export type ModalidadPago = "sueldo" | "comisionFija" | "comisionServicio" | "mixta";
export type BaseComision = "cobrado" | "precioNormal" | "segunQuien";
export type PeriodoPago = "mensual" | "quincenal" | "semanal";
export type AccionEquipo =
  | "cerrarCita"
  | "aplicarDescuento"
  | "registrarDevolucion"
  | "verGananciasPropias"
  | "verGananciasTodos"
  | "cambiarAcuerdos"
  | "verClientes";

export interface ReglasBarberia {
  pagos: {
    modalidades: Record<ModalidadPago, boolean>;
    baseComision: BaseComision;
    periodo: PeriodoPago;
    sueldoProporcional: boolean;
    descontarFaltas: boolean;
    cambiosMitadPeriodo: boolean;
  };
  permisos: Record<AccionEquipo, Record<RolEquipo, boolean>>;
  fidelidad: {
    activa: boolean;
    sellosMeta: number;
    premio: string;
    enviarWhatsapp: boolean;
    sellosVencen: boolean;
  };
}

// ─── Usuarios del panel (superadmin) ───

export interface UsuarioPanel {
  id: string;
  correo: string;
  nombre: string;
  rol: RolEquipo;
  activo: boolean;
  ultimoIngresoEn: string | null;
  barberia: { id: string; nombre: string } | null;
  barberoId: string | null;
}

export type DatosUsuarioPanel =
  | { rol: "DUENO" | "CAJERO"; barberiaId: string; nombre: string; correo: string; contrasena: string }
  | { rol: "BARBERO"; barberiaId: string; barberoId: string; correo: string; contrasena: string };

// ─── Cobros, caja y acuerdos de pago ───

export type MetodoCobro = "EFECTIVO" | "QR";
export type QuienDescuenta = "dueno" | "barbero";
export type MotivoSalida = "adelanto" | "insumos" | "otro" | "devolucion";
/** Las que se registran a mano desde la caja. */
export type MotivoSalidaManual = Exclude<MotivoSalida, "devolucion">;

export interface DatosCerrarCita {
  /** Quién atendió. */
  barberoId: string;
  metodo: MetodoCobro;
  descuentoCentavos: number;
  descuentoPor: QuienDescuenta | null;
  /** Usa el premio de la tarjeta de sellos: la cita sale gratis. */
  usarPremio?: boolean;
}

export interface CobroRegistrado {
  reservaId: string;
  cobradoCentavos: number;
  cobradoTexto: string;
  /** Adelanto ya pagado por QR (0 si no hubo). */
  adelantoCentavos?: number;
  /** Lo que se cobra en la barbería: cobrado menos el adelanto. */
  restoTexto?: string;
  comisionCentavos: number;
  comisionTexto: string;
  porcentajeComision: number;
  metodo: MetodoCobro;
  /** false si no había caja abierta. */
  enCaja: boolean;
  /** Tarjeta del cliente después del cobro (null si la barbería no la usa). */
  tarjeta: TarjetaSellos | null;
  premioUsado: boolean;
}

export interface MovimientoCaja {
  id: string;
  tipo: "cobro" | "salida";
  metodo: MetodoCobro | null;
  motivo: MotivoSalida | null;
  titulo: string;
  detalle: string;
  montoCentavos: number;
  montoTexto: string;
  en: string;
}

export interface CajaPanel {
  id: string;
  abierta: boolean;
  abiertaEn: string;
  abiertaPor: string | null;
  cerradaEn: string | null;
  cerradaPor: string | null;
  inicialCentavos: number;
  efectivoCentavos: number;
  qrCentavos: number;
  salidasCentavos: number;
  esperadoCentavos: number;
  contadoCentavos: number | null;
  /** contado − esperado: negativa si faltó. */
  diferenciaCentavos: number | null;
  cobros: number;
  textos: { inicial: string; efectivo: string; qr: string; salidas: string; esperado: string; contado: string | null; diferencia: string | null };
  movimientos: MovimientoCaja[];
}

export interface CitaPorCobrar {
  reservaId: string;
  inicio: string;
  precioCentavos: number;
  precioTexto: string;
  barbero: { id: string; nombre: string };
  servicio: { id: string; nombre: string };
  cliente: { nombre: string | null; telefono: string };
  /** Adelanto verificado, ya pagado por QR (0 si no hubo). */
  adelantoCentavos?: number;
}

export interface BarberoDelDia {
  barbero: { id: string; nombre: string };
  /** Servicios cobrados hoy. */
  atendidos: number;
  /** Citas de hoy que faltan atender o cobrar. */
  pendientes: number;
  cobradoCentavos: number;
  comisionCentavos: number;
  textos: { cobrado: string; comision: string };
}

export type SituacionCitaDia = "cobrada" | "rapida" | "por-cobrar" | "por-atender" | "no-vino";

export interface CitaDelDia {
  reservaId: string;
  inicio: string;
  cliente: string;
  servicio: string;
  barbero: { id: string; nombre: string };
  situacion: SituacionCitaDia;
  /** Lo cobrado, o el precio si todavía no se cobró. */
  montoCentavos: number;
  montoTexto: string;
  adelantoCentavos: number;
}

/** El día completo, con o sin caja abierta. */
export interface ResumenDiaCaja {
  servicios: number;
  cobradoCentavos: number;
  efectivoCentavos: number;
  qrCentavos: number;
  adelantosRecibidosCentavos: number;
  faltaCobrarCentavos: number;
  /** Cobros de hoy hechos sin caja abierta: entran en la caja al abrirla. */
  sinCaja: { cobros: number; centavos: number; texto: string };
  textos: { cobrado: string; efectivo: string; qr: string; adelantos: string; faltaCobrar: string };
  porBarbero: BarberoDelDia[];
  agenda: CitaDelDia[];
}

export interface VistaCaja {
  moneda: string;
  caja: CajaPanel | null;
  porCobrar: CitaPorCobrar[];
  hoy: ResumenDiaCaja;
}

export interface DatosSalidaCaja {
  motivo: MotivoSalidaManual;
  barberoId: string | null;
  montoCentavos: number;
  nota: string | null;
}

export interface AcuerdoPagoDatos {
  modalidad: ModalidadPago;
  sueldoCentavos: number;
  porcentaje: number;
  /** Excepciones por servicio { servicioId: % }; el resto usa el % del servicio. */
  porcentajes: Record<string, number>;
}

export interface AcuerdoPagoGuardado extends AcuerdoPagoDatos {
  id: string;
  barberoId: string;
  desde: string;
}

export interface AcuerdosBarbero {
  vigente: AcuerdoPagoGuardado | null;
  /** Cambio que empieza el próximo periodo. */
  programado: AcuerdoPagoGuardado | null;
}

/** Resultado de «Eliminar»: «archivado» cuando tenía historial (deja de verse, pero sus registros se conservan). */
export interface EliminacionAdmin {
  resultado: "eliminado" | "archivado";
}

/** Registro rápido: cliente que llegó sin cita y ya fue atendido (solo el dueño). */
export interface OpcionesCitaRapida {
  moneda: string;
  servicios: { id: string; nombre: string; duracionMin: number; precioCentavos: number }[];
  barberos: { id: string; nombre: string }[];
}

export interface DatosCitaRapida {
  servicioId: string;
  barberoId: string;
  /** Lo que pagó el cliente, aunque no sea el precio de lista. */
  montoCentavos: number;
}

export interface CitaRapidaRegistrada {
  reservaId: string;
  servicio: string;
  barbero: string;
  cobradoTexto: string;
  comisionCentavos: number;
  comisionTexto: string;
  porcentajeComision: number;
  /** false: la caja estaba cerrada; el cobro entra en la próxima que se abra. */
  enCaja: boolean;
}
