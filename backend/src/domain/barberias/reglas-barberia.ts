import { ErrorNoAutorizado, ErrorValidacion } from "../compartido/error-dominio.js";
import { ROLES_EQUIPO, type Rol, type RolEquipo } from "../sesiones/rol.js";

/** Formas de pagar a un barbero que el dueño puede elegir. */
export const MODALIDADES_PAGO = ["sueldo", "comisionFija", "comisionServicio", "mixta"] as const;
export type ModalidadPago = (typeof MODALIDADES_PAGO)[number];

/** Sobre qué monto se calcula la comisión cuando hay descuento. */
export const BASES_COMISION = ["cobrado", "precioNormal", "segunQuien"] as const;
export type BaseComision = (typeof BASES_COMISION)[number];

export const PERIODOS_PAGO = ["mensual", "quincenal", "semanal"] as const;
export type PeriodoPago = (typeof PERIODOS_PAGO)[number];

/** Acciones del equipo que el superadmin habilita por rol. */
export const ACCIONES_EQUIPO = [
  "cerrarCita",
  "aplicarDescuento",
  "registrarDevolucion",
  "verGananciasPropias",
  "verGananciasTodos",
  "cambiarAcuerdos",
  "verClientes",
] as const;
export type AccionEquipo = (typeof ACCIONES_EQUIPO)[number];

export type PermisosEquipo = Record<AccionEquipo, Record<RolEquipo, boolean>>;

export interface ReglasBarberia {
  pagos: {
    modalidades: Record<ModalidadPago, boolean>;
    baseComision: BaseComision;
    periodo: PeriodoPago;
    /** Si entra o sale a mitad del periodo, el sueldo se paga por días. */
    sueldoProporcional: boolean;
    /** Cada falta sin permiso resta un día de sueldo. */
    descontarFaltas: boolean;
    /** La liquidación separa el tramo de antes y de después de un cambio. */
    cambiosMitadPeriodo: boolean;
  };
  permisos: PermisosEquipo;
  fidelidad: {
    activa: boolean;
    /** Sellos para ganar el premio. */
    sellosMeta: number;
    premio: string;
    enviarWhatsapp: boolean;
    /** Si es true, se pierden tras 6 meses sin volver. */
    sellosVencen: boolean;
  };
}

export const SELLOS_MIN = 3;
export const SELLOS_MAX = 12;
const LARGO_PREMIO = 60;

const permiso = (dueno: boolean, cajero: boolean, barbero: boolean) => ({ DUENO: dueno, CAJERO: cajero, BARBERO: barbero });

/** Lo que rige mientras el superadmin no cambie nada. */
export function reglasPorDefecto(): ReglasBarberia {
  return {
    pagos: {
      modalidades: { sueldo: true, comisionFija: true, comisionServicio: true, mixta: false },
      baseComision: "cobrado",
      periodo: "mensual",
      sueldoProporcional: true,
      descontarFaltas: true,
      cambiosMitadPeriodo: true,
    },
    permisos: {
      cerrarCita: permiso(true, true, true),
      aplicarDescuento: permiso(true, true, false),
      registrarDevolucion: permiso(true, false, false),
      verGananciasPropias: permiso(true, false, true),
      verGananciasTodos: permiso(true, false, false),
      cambiarAcuerdos: permiso(true, false, false),
      verClientes: permiso(true, true, false),
    },
    fidelidad: { activa: true, sellosMeta: 6, premio: "Corte gratis", enviarWhatsapp: true, sellosVencen: false },
  };
}

/** Lee lo guardado (puede faltar o estar a medias) sobre los valores por defecto. */
export function leerReglas(guardado: unknown): ReglasBarberia {
  const base = reglasPorDefecto();
  const g = objeto(guardado);
  const pagos = objeto(g.pagos);
  const fidelidad = objeto(g.fidelidad);
  const permisos = objeto(g.permisos);
  const modalidades = objeto(pagos.modalidades);

  return {
    pagos: {
      modalidades: Object.fromEntries(
        MODALIDADES_PAGO.map((m) => [m, booleano(modalidades[m], base.pagos.modalidades[m])]),
      ) as Record<ModalidadPago, boolean>,
      baseComision: opcion(pagos.baseComision, BASES_COMISION, base.pagos.baseComision),
      periodo: opcion(pagos.periodo, PERIODOS_PAGO, base.pagos.periodo),
      sueldoProporcional: booleano(pagos.sueldoProporcional, base.pagos.sueldoProporcional),
      descontarFaltas: booleano(pagos.descontarFaltas, base.pagos.descontarFaltas),
      cambiosMitadPeriodo: booleano(pagos.cambiosMitadPeriodo, base.pagos.cambiosMitadPeriodo),
    },
    permisos: Object.fromEntries(
      ACCIONES_EQUIPO.map((accion) => {
        const fila = objeto(permisos[accion]);
        return [accion, Object.fromEntries(ROLES_EQUIPO.map((rol) => [rol, booleano(fila[rol], base.permisos[accion][rol])]))];
      }),
    ) as PermisosEquipo,
    fidelidad: {
      activa: booleano(fidelidad.activa, base.fidelidad.activa),
      sellosMeta: entero(fidelidad.sellosMeta, SELLOS_MIN, SELLOS_MAX, base.fidelidad.sellosMeta),
      premio: typeof fidelidad.premio === "string" && fidelidad.premio.trim() ? fidelidad.premio.trim().slice(0, LARGO_PREMIO) : base.fidelidad.premio,
      enviarWhatsapp: booleano(fidelidad.enviarWhatsapp, base.fidelidad.enviarWhatsapp),
      sellosVencen: booleano(fidelidad.sellosVencen, base.fidelidad.sellosVencen),
    },
  };
}

/** Comprueba reglas nuevas antes de guardarlas. */
export function validarReglas(reglas: ReglasBarberia): ReglasBarberia {
  if (!MODALIDADES_PAGO.some((m) => reglas.pagos.modalidades[m])) {
    throw new ErrorValidacion("Deja activa al menos una forma de pago");
  }
  const { sellosMeta, premio } = reglas.fidelidad;
  if (!Number.isInteger(sellosMeta) || sellosMeta < SELLOS_MIN || sellosMeta > SELLOS_MAX) {
    throw new ErrorValidacion(`El premio debe pedir entre ${SELLOS_MIN} y ${SELLOS_MAX} sellos`);
  }
  const texto = premio.trim();
  if (texto.length < 3 || texto.length > LARGO_PREMIO) throw new ErrorValidacion(`El premio debe tener entre 3 y ${LARGO_PREMIO} caracteres`);
  return { ...reglas, fidelidad: { ...reglas.fidelidad, premio: texto } };
}

/** El superadmin siempre puede; los demás según la tabla de permisos de su barbería. */
export function puede(reglas: ReglasBarberia, rol: Rol, accion: AccionEquipo): boolean {
  if (rol === "SUPERADMIN") return true;
  return reglas.permisos[accion][rol];
}

const MENSAJES: Record<AccionEquipo, string> = {
  cerrarCita: "Tu rol no puede cerrar citas en esta barbería",
  aplicarDescuento: "Tu rol no puede aplicar descuentos en esta barbería",
  registrarDevolucion: "Tu rol no puede registrar devoluciones en esta barbería",
  verGananciasPropias: "Tu rol no puede ver sus ganancias en esta barbería",
  verGananciasTodos: "Tu rol no puede ver las ganancias del equipo",
  cambiarAcuerdos: "Tu rol no puede cambiar los acuerdos de pago",
  verClientes: "Tu rol no puede ver los clientes de esta barbería",
};

export function exigirPermiso(reglas: ReglasBarberia, rol: Rol, accion: AccionEquipo): void {
  if (!puede(reglas, rol, accion)) throw new ErrorNoAutorizado(MENSAJES[accion]);
}

function objeto(valor: unknown): Record<string, unknown> {
  return valor && typeof valor === "object" && !Array.isArray(valor) ? (valor as Record<string, unknown>) : {};
}

function booleano(valor: unknown, porDefecto: boolean): boolean {
  return typeof valor === "boolean" ? valor : porDefecto;
}

function opcion<T extends string>(valor: unknown, opciones: readonly T[], porDefecto: T): T {
  return typeof valor === "string" && (opciones as readonly string[]).includes(valor) ? (valor as T) : porDefecto;
}

function entero(valor: unknown, min: number, max: number, porDefecto: number): number {
  return typeof valor === "number" && Number.isInteger(valor) && valor >= min && valor <= max ? valor : porDefecto;
}
