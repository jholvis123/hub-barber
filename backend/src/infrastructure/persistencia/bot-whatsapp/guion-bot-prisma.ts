import { ErrorReglaNegocio } from "../../../domain/compartido/error-dominio.js";
import { leerFicha } from "../../../domain/guion-bot/ficha-bot.js";
import { leerReglas } from "../../../domain/barberias/reglas-barberia.js";
import { CONTENIDO_VACIO, leerContenido, type ContenidoGuion } from "../../../domain/guion-bot/guion.js";
import type { ContextoGuionBarberia, DatosGuion, VisitaCliente } from "../../../application/bot-whatsapp/puertos/datos-guion.js";
import type { FichaGuardada, GrupoNoEntendido, RepositorioFichas, RepositorioGuion, RepositorioNoEntendidas, VersionGuion } from "../../../application/bot-whatsapp/puertos/repositorio-guion.js";
import type { TarjetaClienteAviso, TarjetasClientes } from "../../../application/bot-whatsapp/puertos/tarjetas-clientes.js";
import type { BaseDatos } from "../prisma.js";

const CACHE_MS = 30_000;

interface FilaGuion {
  version: number;
  contenido: unknown;
  nota: string | null;
  autorId: string | null;
  publicadaEn: Date | null;
  actualizadoEn: Date;
}

const aVersion = (f: FilaGuion): VersionGuion => ({ ...f, contenido: leerContenido(f.contenido) });

/** Guion versionado, ficha de cada barbería y preguntas no entendidas. */
export class GuionBotPrisma implements DatosGuion, RepositorioGuion, RepositorioFichas, RepositorioNoEntendidas {
  private cacheGuion: { hasta: number; contenido: Promise<ContenidoGuion> } | null = null;
  private readonly cacheContexto = new Map<string, { hasta: number; valor: Promise<ContextoGuionBarberia> }>();

  constructor(private readonly db: BaseDatos, private readonly tarjetas?: TarjetasClientes) {}

  // ── el bot ──

  publicado(): Promise<ContenidoGuion> {
    const ahora = Date.now();
    if (!this.cacheGuion || this.cacheGuion.hasta < ahora) {
      const contenido = this.publicada().then((v) => v?.contenido ?? CONTENIDO_VACIO);
      contenido.catch(() => { this.cacheGuion = null; });
      this.cacheGuion = { hasta: ahora + CACHE_MS, contenido };
    }
    return this.cacheGuion.contenido;
  }

  contexto(barberiaId: string): Promise<ContextoGuionBarberia> {
    const ahora = Date.now();
    const guardado = this.cacheContexto.get(barberiaId);
    if (guardado && guardado.hasta > ahora) return guardado.valor;
    const valor = this.db.barberia.findUnique({
      where: { id: barberiaId },
      select: {
        fichaBot: true, fotoEntrada: true, reglas: true,
        servicios: { where: { activo: true, mediaTipo: "foto", mediaClave: { not: null } }, select: { mediaClave: true }, orderBy: { orden: "asc" }, take: 5 },
        barberos: { where: { activo: true }, select: { id: true, fotoRetrato: true } },
      },
    }).then((b) => ({
      ficha: leerFicha(b?.fichaBot),
      fotoLocal: b?.fotoEntrada ?? null,
      fotosTrabajos: b?.servicios.map((s) => s.mediaClave!).filter(Boolean) ?? [],
      fotosBarbero: Object.fromEntries(b?.barberos.filter((x) => x.fotoRetrato).map((x) => [x.id, x.fotoRetrato!]) ?? []),
      barberos: b?.barberos.length ?? 0,
      sellos: leerReglas(b?.reglas).fidelidad.activa,
    }));
    valor.catch(() => this.cacheContexto.delete(barberiaId));
    if (this.cacheContexto.size > 500) this.cacheContexto.clear();
    this.cacheContexto.set(barberiaId, { hasta: ahora + CACHE_MS, valor });
    return valor;
  }

  async ultimaVisita(barberiaId: string, telefono: string): Promise<VisitaCliente | null> {
    const r = await this.db.reserva.findFirst({
      where: { barberiaId, cliente: { barberiaId, telefono }, estado: "COMPLETADA" },
      orderBy: { inicio: "desc" },
      select: { inicio: true, servicioId: true, barberoId: true, servicio: { select: { nombre: true, activo: true } }, barbero: { select: { nombre: true, activo: true } } },
    });
    if (!r || !r.servicio.activo || !r.barbero.activo) return null;
    return { servicioId: r.servicioId, servicio: r.servicio.nombre, barberoId: r.barberoId, barbero: r.barbero.nombre, en: r.inicio };
  }

  async sellos(barberiaId: string, telefono: string): Promise<TarjetaClienteAviso | null> {
    if (!this.tarjetas) return null;
    const cliente = await this.db.cliente.findUnique({ where: { barberiaId_telefono: { barberiaId, telefono } }, select: { id: true } });
    return cliente ? this.tarjetas.tarjeta(barberiaId, cliente.id) : null;
  }

  async noEntendida(barberiaId: string, texto: string, normalizado: string): Promise<void> {
    if (!normalizado || normalizado.length > 300) return;
    await this.db.preguntaNoEntendida.create({ data: { barberiaId, texto: texto.slice(0, 300), normalizado: normalizado.slice(0, 300) } });
  }

  async guardarFotoReferencia(barberiaId: string, reservaId: string, clave: string): Promise<void> {
    await this.db.reserva.updateMany({ where: { id: reservaId, barberiaId }, data: { fotoReferencia: clave } });
  }

  // ── versiones del guion ──

  async publicada(): Promise<VersionGuion | null> {
    const f = await this.db.guionBot.findFirst({ where: { publicadaEn: { not: null } }, orderBy: { version: "desc" } });
    return f ? aVersion(f) : null;
  }

  async borrador(): Promise<VersionGuion | null> {
    const f = await this.db.guionBot.findFirst({ where: { publicadaEn: null }, orderBy: { version: "desc" } });
    return f ? aVersion(f) : null;
  }

  async guardarBorrador(contenido: ContenidoGuion, autorId: string | null): Promise<VersionGuion> {
    return this.db.$transaction(async (tx) => {
      const actual = await tx.guionBot.findFirst({ where: { publicadaEn: null }, orderBy: { version: "desc" } });
      const datos = { contenido: contenido as object, autorId };
      if (actual) return aVersion(await tx.guionBot.update({ where: { version: actual.version }, data: datos }));
      const ultima = await tx.guionBot.aggregate({ _max: { version: true } });
      return aVersion(await tx.guionBot.create({ data: { ...datos, version: (ultima._max.version ?? 0) + 1 } }));
    });
  }

  async publicar(nota: string | null, autorId: string | null, ahora: Date): Promise<VersionGuion> {
    const actual = await this.db.guionBot.findFirst({ where: { publicadaEn: null }, orderBy: { version: "desc" } });
    if (!actual) throw new ErrorReglaNegocio("No hay cambios sin publicar");
    const f = await this.db.guionBot.update({ where: { version: actual.version }, data: { publicadaEn: ahora, nota, autorId } });
    this.cacheGuion = null;
    return aVersion(f);
  }

  async descartarBorrador(): Promise<void> {
    await this.db.guionBot.deleteMany({ where: { publicadaEn: null } });
  }

  async historial(limite: number): Promise<VersionGuion[]> {
    const filas = await this.db.guionBot.findMany({ where: { publicadaEn: { not: null } }, orderBy: { version: "desc" }, take: limite });
    return filas.map(aVersion);
  }

  async version(numero: number): Promise<VersionGuion | null> {
    const f = await this.db.guionBot.findUnique({ where: { version: numero } });
    return f ? aVersion(f) : null;
  }

  // ── fichas ──

  async leer(barberiaId: string): Promise<FichaGuardada | null> {
    const b = await this.db.barberia.findUnique({ where: { id: barberiaId },
      select: { id: true, nombre: true, direccion: true, referencias: true, latitud: true, longitud: true, fichaBot: true } });
    return b ? { barberiaId: b.id, nombre: b.nombre, direccion: b.direccion, referencias: b.referencias, ubicacion: b.latitud !== null && b.longitud !== null, ficha: b.fichaBot } : null;
  }

  async guardar(barberiaId: string, ficha: unknown): Promise<void> {
    await this.db.barberia.update({ where: { id: barberiaId }, data: { fichaBot: ficha as object } });
    this.cacheContexto.delete(barberiaId);
  }

  async todas(): Promise<FichaGuardada[]> {
    const filas = await this.db.barberia.findMany({ where: { activa: true }, orderBy: { nombre: "asc" },
      select: { id: true, nombre: true, direccion: true, referencias: true, latitud: true, longitud: true, fichaBot: true } });
    return filas.map((b) => ({ barberiaId: b.id, nombre: b.nombre, direccion: b.direccion, referencias: b.referencias, ubicacion: b.latitud !== null && b.longitud !== null, ficha: b.fichaBot }));
  }

  // ── no entendidas ──

  async grupos(limite: number): Promise<GrupoNoEntendido[]> {
    const filas = await this.db.preguntaNoEntendida.groupBy({
      by: ["normalizado"], where: { estado: "pendiente" }, _count: { _all: true }, _max: { creadoEn: true, texto: true },
      orderBy: [{ _count: { normalizado: "desc" } }], take: limite,
    });
    const barberias = await this.db.preguntaNoEntendida.groupBy({
      by: ["normalizado", "barberiaId"], where: { estado: "pendiente", normalizado: { in: filas.map((f) => f.normalizado) } },
    });
    return filas.map((f) => ({
      normalizado: f.normalizado, ejemplo: f._max.texto ?? f.normalizado, cantidad: f._count._all, ultimo: f._max.creadoEn ?? new Date(0),
      barberias: barberias.filter((b) => b.normalizado === f.normalizado).length,
    }));
  }

  async marcar(normalizado: string, estado: "asignada" | "ignorada", situacionId: string | null): Promise<number> {
    const r = await this.db.preguntaNoEntendida.updateMany({ where: { normalizado, estado: "pendiente" }, data: { estado, situacionId } });
    return r.count;
  }
}
