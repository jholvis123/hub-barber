import { describe, expect, it } from "vitest";
import { ErrorConflicto, ErrorValidacion } from "../../../src/domain/compartido/error-dominio.js";
import { validarOrden } from "../../../src/domain/compartido/orden.js";
import { AdministrarBarberias } from "../../../src/application/barberias/casos/administrar-barberias.js";
import type { BarberiaAdminLeida, FilaBarberia, RepositorioBarberiasAdmin } from "../../../src/application/barberias/puertos/repositorio-barberias-admin.js";
import { validarMarca, validarSlug } from "../../../src/domain/barberias/configuracion-barberia.js";
import { validarBloqueo } from "../../../src/domain/horarios/bloqueo.js";
import { validarHorarioSemanal } from "../../../src/domain/horarios/horario-semanal.js";
import { precioACentavos, validarDuracion } from "../../../src/domain/servicios/reglas-servicio.js";

const h = (hora: number, min = 0) => hora * 60 + min;

describe("horario semanal", () => {
  it("ordena y acepta descansos en el mismo día", () => {
    expect(
      validarHorarioSemanal([
        { diaSemana: 1, inicioMin: h(15), finMin: h(20) },
        { diaSemana: 1, inicioMin: h(9), finMin: h(13) },
        { diaSemana: 0, inicioMin: h(10), finMin: h(14) },
      ]),
    ).toEqual([
      { diaSemana: 0, inicioMin: h(10), finMin: h(14) },
      { diaSemana: 1, inicioMin: h(9), finMin: h(13) },
      { diaSemana: 1, inicioMin: h(15), finMin: h(20) },
    ]);
    expect(validarHorarioSemanal([])).toEqual([]);
  });

  it("rechaza franjas encimadas, al revés, fuera del día o con minutos sueltos", () => {
    expect(() => validarHorarioSemanal([{ diaSemana: 2, inicioMin: h(9), finMin: h(13) }, { diaSemana: 2, inicioMin: h(12), finMin: h(16) }])).toThrow(/enciman el martes/);
    expect(() => validarHorarioSemanal([{ diaSemana: 2, inicioMin: h(13), finMin: h(9) }])).toThrow(/terminar después/);
    expect(() => validarHorarioSemanal([{ diaSemana: 7, inicioMin: h(9), finMin: h(13) }])).toThrow(/Día/);
    expect(() => validarHorarioSemanal([{ diaSemana: 1, inicioMin: h(9, 3), finMin: h(13) }])).toThrow(/5 minutos/);
    expect(() => validarHorarioSemanal([{ diaSemana: 1, inicioMin: h(20), finMin: h(25) }])).toThrow(ErrorValidacion);
  });

  it("franjas pegadas (13:00-13:00) no se consideran encimadas", () => {
    expect(validarHorarioSemanal([{ diaSemana: 3, inicioMin: h(9), finMin: h(13) }, { diaSemana: 3, inicioMin: h(13), finMin: h(18) }])).toHaveLength(2);
  });
});

describe("bloqueos", () => {
  const ahora = new Date("2026-12-14T12:00:00Z");
  it("acepta futuros y limpia el motivo", () => {
    expect(validarBloqueo(new Date("2026-12-20T13:00:00Z"), new Date("2026-12-21T00:00:00Z"), ahora, "  Viaje  ").motivo).toBe("Viaje");
  });
  it("rechaza pasados, al revés o de más de 120 días", () => {
    expect(() => validarBloqueo(new Date("2026-12-01"), new Date("2026-12-02"), ahora, null)).toThrow(/ya pasó/);
    expect(() => validarBloqueo(new Date("2026-12-21"), new Date("2026-12-20"), ahora, null)).toThrow(/terminar después/);
    expect(() => validarBloqueo(new Date("2026-12-20"), new Date("2027-06-20"), ahora, null)).toThrow(/120 días/);
  });
});

describe("servicios", () => {
  it("el precio llega en Bs y se guarda en centavos", () => {
    expect(precioACentavos(45)).toBe(4500);
    expect(precioACentavos(45.5)).toBe(4550);
    expect(precioACentavos(0.1 + 0.2)).toBe(30);
    expect(() => precioACentavos(45.555)).toThrow(/2 decimales/);
    expect(() => precioACentavos(-1)).toThrow(ErrorValidacion);
  });
  it("la duración va en bloques de 5 minutos", () => {
    expect(validarDuracion(45)).toBe(45);
    expect(() => validarDuracion(42)).toThrow(/múltiplos de 5/);
    expect(() => validarDuracion(0)).toThrow(ErrorValidacion);
    expect(() => validarDuracion(600)).toThrow(ErrorValidacion);
  });
});

describe("configuración de barbería", () => {
  it("slug en minúsculas y sin palabras reservadas", () => {
    expect(validarSlug(" Barberia-Central ")).toBe("barberia-central");
    expect(() => validarSlug("admin")).toThrow(/reservado/);
    expect(() => validarSlug("con espacios")).toThrow(ErrorValidacion);
  });
  it("marca: colores hex en mayúsculas; vacíos se quitan", () => {
    expect(validarMarca({ colorPrimario: "#ff6a13", colorFondo: "", logoTexto: " BAR " })).toEqual({ colorPrimario: "#FF6A13", logoTexto: "BAR" });
    expect(() => validarMarca({ colorPrimario: "rojo" })).toThrow(/color/);
  });
  it("un orden debe incluir todos, sin repetir", () => {
    expect(() => validarOrden(["a", "b"], ["b", "a"])).not.toThrow();
    expect(() => validarOrden(["a", "a"], ["a", "b"])).toThrow(ErrorValidacion);
    expect(() => validarOrden(["a"], ["a", "b"])).toThrow(ErrorValidacion);
  });
});

describe("administrar barberías", () => {
  function repo(totales = { barberosActivos: 0, serviciosActivos: 0, reservasProximas: 0 }) {
    const filas = new Map<string, FilaBarberia & { id: string }>();
    const r: RepositorioBarberiasAdmin = {
      listar: async () => [...filas.values()].map(leida),
      obtener: async (id) => (filas.has(id) ? leida(filas.get(id)!) : null),
      slugEnUso: async (slug, excepto) => [...filas.values()].some((f) => f.slug === slug && f.id !== excepto),
      numeroWhatsappEnUso: async (pn, excepto) => [...filas.values()].some((f) => f.whatsappPhoneNumberId === pn && f.id !== excepto),
      crear: async (d) => {
        const id = `b${filas.size + 1}`;
        filas.set(id, { ...d, id });
        return id;
      },
      actualizar: async (id, c) => void filas.set(id, { ...filas.get(id)!, ...c }),
      eliminar: async (id) => (filas.delete(id) ? { resultado: "eliminado" as const, claves: [`barberias/${id}/entrada.webp`, "otra/clave.webp"] } : null),
      fotoEntrada: async (id) => (filas.has(id) ? null : undefined),
      guardarFotoEntrada: async () => {},
    };
    const leida = ({ latitud, longitud, ...f }: FilaBarberia & { id: string }): BarberiaAdminLeida => ({
      ...f,
      ubicacion: latitud === null || longitud === null ? null : { lat: latitud, lng: longitud },
      fotoEntrada: null,
      moneda: "BOB",
      creadoEn: new Date(0),
      totales,
    });
    return r;
  }
  const actor = { administradorId: "a1", ip: null };
  const nueva = (r: RepositorioBarberiasAdmin) =>
    new AdministrarBarberias({ repositorio: r, auditoria: { registrar: async () => {} }, reloj: { ahora: () => new Date() }, archivos: { guardar: async () => {}, eliminar: async () => {}, urlPublica: (c: string) => `/archivos/${c}` }, urlFrontend: "https://reservas.bo/" });

  it("nace inactiva, con valores por defecto y enlace público", async () => {
    const b = await nueva(repo()).crear(actor, { slug: "Central", nombre: "Barbería Central", whatsappNumero: "7123 4567" });
    expect(b).toMatchObject({ slug: "central", activa: false, temaId: "base", zonaHoraria: "America/La_Paz", pedirServicio: true, whatsappNumero: "+59171234567", urlReserva: "https://reservas.bo/central" });
  });

  it("no repite slug ni número de WhatsApp", async () => {
    const casos = nueva(repo());
    await casos.crear(actor, { slug: "central", nombre: "Uno", whatsappPhoneNumberId: "PN1" });
    await expect(casos.crear(actor, { slug: "central", nombre: "Dos" })).rejects.toThrow(ErrorConflicto);
    await expect(casos.crear(actor, { slug: "otra", nombre: "Dos", whatsappPhoneNumberId: "PN1" })).rejects.toThrow(/WhatsApp/);
  });

  it("solo se activa con al menos un barbero y un servicio", async () => {
    const vacia = nueva(repo());
    const b = await vacia.crear(actor, { slug: "vacia", nombre: "Vacía" });
    await expect(vacia.actualizar(actor, b.id, { activa: true })).rejects.toThrow(/al menos un barbero/);

    const lista = nueva(repo({ barberosActivos: 2, serviciosActivos: 3, reservasProximas: 0 }));
    const c = await lista.crear(actor, { slug: "lista", nombre: "Lista" });
    expect((await lista.actualizar(actor, c.id, { activa: true, pedirServicio: false })).activa).toBe(true);
  });

  it("eliminar pide el nombre exacto y solo borra archivos de esa barbería", async () => {
    const r = repo();
    const borrados: string[] = [];
    const casos = new AdministrarBarberias({ repositorio: r, auditoria: { registrar: async () => {} }, reloj: { ahora: () => new Date() },
      archivos: { guardar: async () => {}, eliminar: async (c) => void borrados.push(c), urlPublica: (c: string) => c }, urlFrontend: "https://reservas.bo/" });
    const b = await casos.crear(actor, { slug: "chau", nombre: "Barbería Chau" });
    await expect(casos.eliminar(actor, b.id, "Barberia Chau")).rejects.toThrow(/nombre exacto/);
    expect(await casos.eliminar(actor, b.id, " Barbería Chau ")).toEqual({ resultado: "eliminado" });
    expect(borrados).toEqual([`barberias/${b.id}/entrada.webp`]);
    await expect(casos.obtener(b.id)).rejects.toThrow(/no existe/);
  });
});
