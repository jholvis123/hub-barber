import { describe, expect, it } from "vitest";
import { AdministrarServicios } from "../../../src/application/servicios/casos/administrar-servicios.js";
import type { FilaServicio, RepositorioServiciosAdmin, ServicioAdminLeido } from "../../../src/application/servicios/puertos/repositorio-servicios-admin.js";
import { AdministrarBarberos } from "../../../src/application/barberos/casos/administrar-barberos.js";
import type { AcuerdoInicial, FilaBarbero, RepositorioBarberosAdmin } from "../../../src/application/barberos/puertos/repositorio-barberos-admin.js";
import { exigirPermiso, reglasPorDefecto, type ReglasBarberia } from "../../../src/domain/barberias/reglas-barberia.js";
import { ErrorNoAutorizado, ErrorValidacion } from "../../../src/domain/compartido/error-dominio.js";
import type { AlmacenArchivos } from "../../../src/application/compartido/puertos/almacen-archivos.js";

const BARBERIA = "b1";
const CORTE = "00000000-0000-4000-8000-000000000001";
const dueno = { administradorId: "d1", ip: null, rol: "DUENO" as const };
const auditoria = { registrar: async () => {} };
const archivos = { url: (c: string) => `/a/${c}` } as unknown as AlmacenArchivos;
const permisos = (reglas: ReglasBarberia) => ({
  obtener: async () => reglas,
  exigir: async (_b: string, rol: Parameters<typeof exigirPermiso>[1], accion: Parameters<typeof exigirPermiso>[2]) => exigirPermiso(reglas, rol, accion),
});
const sinPermiso = () => {
  const r = reglasPorDefecto();
  r.permisos.cambiarAcuerdos.DUENO = false;
  return r;
};

function servicios(reglas: ReglasBarberia = reglasPorDefecto()) {
  const filas = new Map<string, ServicioAdminLeido>();
  const repo: RepositorioServiciosAdmin = {
    datosBarberia: async () => ({ moneda: "BOB" }),
    listar: async () => [...filas.values()],
    obtener: async (_b, id) => filas.get(id) ?? null,
    crear: async (_b, d: FilaServicio) => {
      const id = `s${filas.size + 1}`;
      filas.set(id, { ...d, id, orden: filas.size, barberosActivos: 0, media: null });
      return id;
    },
    actualizar: async (_b, id, cambios) => void filas.set(id, { ...filas.get(id)!, ...cambios }),
    ordenar: async () => {},
    eliminar: async (_b, id) => (filas.delete(id) ? { resultado: "eliminado" as const, claves: [] } : null),
  };
  return new AdministrarServicios(repo, auditoria, archivos, permisos(reglas));
}

const corte = { nombre: "Corte", precio: 50, duracionMin: 30 };

describe("% de comisión en el servicio", () => {
  it("se guarda al crear y rige para los barberos por servicio", async () => {
    const s = await servicios().crear(dueno, BARBERIA, { ...corte, comisionPorcentaje: 40 });
    expect(s.comisionPorcentaje).toBe(40);
  });

  it("es obligatorio si la barbería paga por servicio; si no, es opcional", async () => {
    await expect(servicios().crear(dueno, BARBERIA, corte)).rejects.toThrow(/% de comisión/);
    const sinPorServicio = reglasPorDefecto();
    sinPorServicio.pagos.modalidades.comisionServicio = false;
    expect((await servicios(sinPorServicio).crear(dueno, BARBERIA, corte)).comisionPorcentaje).toBeNull();
  });

  it("valida el rango y exige el permiso de acuerdos para ponerlo o cambiarlo", async () => {
    await expect(servicios().crear(dueno, BARBERIA, { ...corte, comisionPorcentaje: 120 })).rejects.toThrow(ErrorValidacion);
    await expect(servicios(sinPermiso()).crear(dueno, BARBERIA, { ...corte, comisionPorcentaje: 40 })).rejects.toThrow(ErrorNoAutorizado);
  });

  it("al editar: cambia el % desde el próximo cobro; editar otra cosa no pide el permiso", async () => {
    const reglas = reglasPorDefecto();
    const caso = servicios(reglas);
    const s = await caso.crear(dueno, BARBERIA, { ...corte, comisionPorcentaje: 40 });
    expect((await caso.actualizar(dueno, BARBERIA, s.id, { comisionPorcentaje: 45 })).comisionPorcentaje).toBe(45);
    reglas.permisos.cambiarAcuerdos.DUENO = false;
    expect((await caso.actualizar(dueno, BARBERIA, s.id, { precio: 55, comisionPorcentaje: 45 })).precioCentavos).toBe(5500);
    await expect(caso.actualizar(dueno, BARBERIA, s.id, { comisionPorcentaje: 50 })).rejects.toThrow(ErrorNoAutorizado);
    reglas.permisos.cambiarAcuerdos.DUENO = true;
    await expect(caso.actualizar(dueno, BARBERIA, s.id, { comisionPorcentaje: null })).rejects.toThrow(/% de comisión/);
  });
});

function barberos(reglas: ReglasBarberia = reglasPorDefecto()) {
  const creados: { fila: FilaBarbero; acuerdo: AcuerdoInicial }[] = [];
  const repo: RepositorioBarberosAdmin = {
    barberiaExiste: async () => true,
    idsServicios: async () => [CORTE],
    listar: async () => [],
    obtener: async (_b, id) => {
      const c = creados[Number(id)];
      return c ? { ...c.fila, id, orden: 0, fotoRetrato: null, fotoCuerpo: null, servicioIds: [CORTE], tieneHorario: false, tieneAcuerdo: true, reservasProximas: 0 } : null;
    },
    crear: async (_b, fila, _s, acuerdo) => String(creados.push({ fila, acuerdo }) - 1),
    actualizar: async () => {},
    eliminar: async () => ({ resultado: "eliminado" as const, claves: [] }),
    asignarServicios: async () => {},
    ordenar: async () => {},
  };
  const caso = new AdministrarBarberos({ repositorio: repo, archivos, auditoria, reloj: { ahora: () => new Date("2026-12-20T15:00:00Z") }, reglas: permisos(reglas) });
  return { caso, creados };
}

describe("agregar barbero con su forma de pago", () => {
  it("guarda el barbero junto con su acuerdo, que rige desde ya", async () => {
    const { caso, creados } = barberos();
    const b = await caso.crear(dueno, BARBERIA, { nombre: "Mateo", acuerdo: { modalidad: "comisionServicio", sueldoCentavos: 0, porcentaje: 0, porcentajes: {} } });
    expect(b).toMatchObject({ nombre: "Mateo", tieneAcuerdo: true });
    expect(creados[0]!.acuerdo).toMatchObject({ acuerdo: { modalidad: "comisionServicio" }, creadoPorId: "d1", desde: new Date("2026-12-20T15:00:00Z") });
  });

  it("sin forma de pago, con una que no cuadra o sin permiso, no se crea nada", async () => {
    const { caso, creados } = barberos();
    await expect(caso.crear(dueno, BARBERIA, { nombre: "Mateo" } as never)).rejects.toThrow(/cómo se le paga/);
    await expect(caso.crear(dueno, BARBERIA, { nombre: "Mateo", acuerdo: { modalidad: "comisionFija", sueldoCentavos: 0, porcentaje: 0, porcentajes: {} } })).rejects.toThrow(ErrorValidacion);
    await expect(caso.crear(dueno, BARBERIA, { nombre: "Mateo", acuerdo: { modalidad: "mixta", sueldoCentavos: 1000, porcentaje: 10, porcentajes: {} } })).rejects.toThrow(/no usa/);
    const otro = barberos(sinPermiso());
    await expect(otro.caso.crear(dueno, BARBERIA, { nombre: "Mateo", acuerdo: { modalidad: "sueldo", sueldoCentavos: 300000, porcentaje: 0, porcentajes: {} } })).rejects.toThrow(ErrorNoAutorizado);
    expect(creados).toHaveLength(0);
    expect(otro.creados).toHaveLength(0);
  });
});
