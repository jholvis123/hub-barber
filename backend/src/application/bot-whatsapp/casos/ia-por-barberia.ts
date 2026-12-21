import { ErrorConflicto, ErrorNoAutorizado, ErrorReglaNegocio } from "../../../domain/compartido/error-dominio.js";
import type { Reloj } from "../../compartido/puertos/reloj.js";
import type { Actor } from "../../compartido/seguridad/actor.js";
import { AJUSTES_IA, LIMITES_SEGURIDAD_CHAT, MODELOS_IA, type AjustesIa, type CifradoCredencialIa, type ConfiguracionIa, type ConfiguracionesIa } from "../puertos/configuracion-ia.js";
import type { ConsumoIa, TurnoIa } from "../puertos/consumo-ia.js";
import { ErrorProveedorIa, type AdaptadorInterpretacion, type EntradaInterpretacion, type InterpretadorConversacion, type ProveedorConversacion, type ResultadoInterpretacion, type TokensInterpretacion } from "../puertos/interpretador-conversacion.js";
import { diaConsumoIa } from "./interpretar-con-limites.js";
import { minimizarTexto, redactarCredenciales } from "../mensajes/lenguaje-conversacion.js";
import { simularConversacionByok } from "./simular-conversacion-byok.js";

interface ContextoAdmin {
  actor: Actor;
}

const FICTICIA: EntradaInterpretacion = {
  mensaje: "Buenas, q cuesta el corte de prueba?", hoy: "2026-01-10", zonaHoraria: "America/La_Paz",
  servicios: ["Corte ficticio"], barberos: ["Barbero ficticio"],
  contexto: { paso: "menu", intencion: null, servicio: null, barbero: null, fecha: null, hora: null },
};

const inicial: ConfiguracionIa = {
  ...AJUSTES_IA, version: 0, claveCifrada: null, verificada: false, datosReales: false, bloqueoHasta: null,
};
const limpiarCredencial = { claveCifrada: null, verificada: false, datosReales: false, bloqueoHasta: null };

export class IaPorBarberia implements InterpretadorConversacion {
  readonly prioritario = true;

  constructor(
    private readonly repo: ConfiguracionesIa,
    private readonly consumo: Pick<ConsumoIa, "reservar" | "cerrar">,
    private readonly reloj: Reloj,
    private readonly cifrado: CifradoCredencialIa | null,
    private readonly fabrica: (proveedor: ProveedorConversacion, clave: string, salidaMaxima: number) => AdaptadorInterpretacion,
    private readonly permitirDatosReales: boolean,
  ) {}

  async consultar(admin: ContextoAdmin, id: string) {
    this.autorizar(admin);
    const { claveCifrada, bloqueoHasta, datosReales, verificada, ...ajustes } = await this.repo.leer(id) ?? inicial;
    const pausada = !!bloqueoHasta && bloqueoHasta > this.reloj.ahora();
    return {
      ...ajustes, datosReales, pausada, modelo: MODELOS_IA[ajustes.proveedor], disponible: !!this.cifrado,
      nombre: redactarCredenciales(ajustes.nombre), saludo: redactarCredenciales(ajustes.saludo),
      personalidad: redactarCredenciales(ajustes.personalidad), promptPersonalizado: redactarCredenciales(ajustes.promptPersonalizado),
      datosRealesDisponibles: this.permitirDatosReales,
      credencial: !claveCifrada ? "sin-clave" : verificada ? "verificada" : "sin-verificar",
    };
  }

  async guardar(admin: ContextoAdmin, id: string, version: number,
    ajustes: Omit<AjustesIa, "promptPersonalizado" | keyof typeof LIMITES_SEGURIDAD_CHAT> &
      Partial<Pick<AjustesIa, "promptPersonalizado" | keyof typeof LIMITES_SEGURIDAD_CHAT>>, clave?: string) {
    this.autorizar(admin);
    const previa = await this.repo.leer(id) ?? inicial;
    if (previa.version !== version) throw new ErrorConflicto("La configuración cambió. Recarga antes de guardar.");
    const proveedor = ajustes.proveedor;
    if (proveedor === "reglas" && (clave || ajustes.activa)) throw new ErrorReglaNegocio("Selecciona un proveedor para activar IA o guardar una clave.");
    if ([ajustes.nombre, ajustes.saludo, ajustes.personalidad, ajustes.promptPersonalizado ?? ""]
      .some((texto) => redactarCredenciales(texto) !== texto)) {
      throw new ErrorReglaNegocio("El estilo y el prompt no deben contener credenciales.");
    }
    const cambios: Partial<ConfiguracionIa> = { ...ajustes };
    if (proveedor !== previa.proveedor || clave) Object.assign(cambios, limpiarCredencial);
    if (clave) {
      if (!this.cifrado) throw new ErrorReglaNegocio("El cifrado BYOK no está configurado en el servidor.");
      cambios.claveCifrada = this.cifrado.cifrar(clave, this.ambito(id, proveedor));
    }
    await this.repo.actualizar(id, version, cambios, admin.actor, clave ? "ia.guardar-clave" : "ia.configurar");
  }

  eliminar(admin: ContextoAdmin, id: string, version: number) {
    this.autorizar(admin);
    return this.repo.actualizar(id, version, { ...limpiarCredencial, activa: false }, admin.actor, "ia.eliminar-clave");
  }

  async aprobar(admin: ContextoAdmin, id: string, version: number, aprobar: boolean) {
    this.autorizar(admin);
    const cfg = await this.repo.leer(id);
    if (aprobar && (!this.permitirDatosReales || !this.cifrado || !cfg?.verificada || !cfg.claveCifrada || cfg.proveedor === "reglas")) {
      throw new ErrorReglaNegocio("Habilita el tratamiento autorizado y verifica primero la credencial.");
    }
    await this.repo.actualizar(id, version, { datosReales: aprobar }, admin.actor, aprobar ? "ia.aprobar-datos-reales" : "ia.retirar-datos-reales");
  }

  async probar(admin: ContextoAdmin, id: string, version: number) {
    this.autorizar(admin);
    const cfg = await this.repo.leer(id);
    if (!cfg || cfg.version !== version) throw new ErrorConflicto("Guarda o recarga la configuración antes de probar.");
    if (!cfg.claveCifrada || !this.cifrado || cfg.proveedor === "reglas") throw new ErrorReglaNegocio("Primero guarda una clave de proveedor.");
    await this.repo.reservarPrueba(id, version, this.reloj.ahora(), admin.actor);
    const resultado = await this.ejecutar(id, cfg, FICTICIA);
    if (!resultado.lectura && resultado.error !== "credencial") return { ok: false, error: resultado.error };
    await this.repo.resultadoPrueba(id, version, !!resultado.lectura);
    return { ok: !!resultado.lectura, error: resultado.error };
  }

  async interpretar(entrada: EntradaInterpretacion, { barberiaId, cliente }: Parameters<InterpretadorConversacion["interpretar"]>[1]): Promise<ResultadoInterpretacion> {
    if (!this.permitirDatosReales || !this.cifrado) return { lectura: null, motor: "reglas" };
    const cfg = await this.repo.leer(barberiaId);
    if (!cfg?.activa || !cfg.datosReales || !cfg.verificada) return { lectura: null, motor: "reglas" };
    const { nombre, tono, personalidad, longitud, emojis } = cfg;
    const r = await this.ejecutar(barberiaId, cfg, { ...entrada, estilo: {
      nombre: minimizarTexto(nombre), tono, personalidad: minimizarTexto(personalidad), longitud, emojis,
      ...(cfg.promptPersonalizado && { guiaDeCortesia: minimizarTexto(cfg.promptPersonalizado) }),
    } }, cliente && { ...cliente, limite: cfg.consultasClienteDia });
    return {
      lectura: r.lectura, motor: r.lectura ? cfg.proveedor : "reglas", saludo: redactarCredenciales(cfg.saludo),
      nombreAsistente: redactarCredenciales(nombre), emojis, breve: longitud === "breve",
      fallback: r.error === "limite" ? "limite" : r.error ? "error-proveedor" : undefined,
    };
  }

  async simular(admin: ContextoAdmin, id: string, version: number) {
    this.autorizar(admin);
    const cfg = await this.repo.leer(id);
    if (!cfg || cfg.version !== version) throw new ErrorConflicto("Recarga la configuración antes de simular.");
    if (!this.cifrado || !cfg.claveCifrada || cfg.proveedor === "reglas" || !cfg.verificada) {
      throw new ErrorReglaNegocio("Guarda una API Key y pulsa Probar conexión antes de simular.");
    }
    const ahora = this.reloj.ahora();
    await this.repo.reservarPrueba(id, version, ahora, admin.actor);
    return simularConversacionByok(id, ahora, {
      prioritario: true,
      // Solo recibe la entrada elaborada con el catálogo y guion ficticios. No adjunta el estilo de la barbería.
      interpretar: async (entrada) => {
        const r = await this.ejecutar(id, cfg, entrada);
        return {
          lectura: r.lectura, motor: r.lectura ? cfg.proveedor : "reglas",
          fallback: r.error === "limite" ? "limite" : r.error ? "error-proveedor" : undefined,
        };
      },
    });
  }

  private async ejecutar(id: string, cfg: ConfiguracionIa, entrada: EntradaInterpretacion, cliente?: TurnoIa["cliente"]) {
    const ahora = this.reloj.ahora();
    if (!this.cifrado || !cfg.claveCifrada || cfg.proveedor === "reglas") return { lectura: null, error: "credencial" };
    if (cfg.bloqueoHasta && cfg.bloqueoHasta > ahora) return { lectura: null, error: "pausa-proveedor" };
    let clave: string;
    try { clave = this.cifrado.descifrar(cfg.claveCifrada, this.ambito(id, cfg.proveedor)); }
    catch { return { lectura: null, error: "credencial" }; }
    const preparada = this.fabrica(cfg.proveedor, clave, cfg.salidaMaxima).preparar(entrada);
    if (!preparada) return { lectura: null, error: "contexto" };
    const turno = { barberiaId: id, proveedor: cfg.proveedor, dia: diaConsumoIa(ahora), reservaTokens: preparada.tokensEstimados, cliente };
    const permitida = await this.consumo.reservar(turno, {
      solicitudes: cfg.solicitudesDia, tokens: cfg.tokensDia, mes: { solicitudes: cfg.solicitudesMes, tokens: cfg.tokensMes },
    });
    if (!permitida) return { lectura: null, error: "limite" };
    let tokens: TokensInterpretacion | null = null;
    let error: string | undefined;
    try {
      if ((await this.repo.leer(id))?.version !== cfg.version) {
        tokens = { entrada: 0, salida: 0 };
        return { lectura: null, error: "configuracion-cambio" };
      }
      const r = await preparada.ejecutar();
      tokens = r.tokens;
      const lectura = r.tokens && r.tokens.salida > cfg.salidaMaxima ? null : r.lectura;
      error = lectura ? undefined : "respuesta-invalida";
      return { lectura, error };
    } catch (e) {
      error = e instanceof ErrorProveedorIa ? e.codigo : "no-disponible";
      if (["429", "timeout", "no-disponible", "credencial"].includes(error)) {
        const espera = e instanceof ErrorProveedorIa ? e.esperaMs : undefined;
        await this.repo.bloquear(id, cfg.version, new Date(this.reloj.ahora().getTime() + (espera ?? (error === "timeout" ? 15_000 : 60_000))));
      }
      return { lectura: null, error };
    } finally {
      await this.consumo.cerrar(turno, { tokens, fallo: !!error, error, costoMicrousd: 0 });
    }
  }

  private ambito(id: string, proveedor: string) {
    return `ia-whatsapp:${id}:${proveedor}:${MODELOS_IA[proveedor as keyof typeof MODELOS_IA]}`;
  }

  private autorizar({ actor }: ContextoAdmin) {
    if (actor.rol !== "SUPERADMIN") {
      throw new ErrorNoAutorizado("La configuración de IA requiere superadmin.");
    }
  }
}
