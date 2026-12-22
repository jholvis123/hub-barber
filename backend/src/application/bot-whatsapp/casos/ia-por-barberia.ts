import { ErrorConflicto, ErrorNoAutorizado, ErrorReglaNegocio } from "../../../domain/compartido/error-dominio.js";
import type { Reloj } from "../../compartido/puertos/reloj.js";
import type { Actor } from "../../compartido/seguridad/actor.js";
import { AJUSTES_IA, LIMITES_SEGURIDAD_CHAT, MODELOS_IA, type AjustesIa, type CifradoCredencialIa, type ConfiguracionIa, type ConfiguracionesIa } from "../puertos/configuracion-ia.js";
import type { ConsumoIa, LimitesIa, RechazoCupoIa, TurnoIa } from "../puertos/consumo-ia.js";
import type { ImpedimentoIa, MotivoReglasIa, ProteccionChatWhatsapp } from "../puertos/proteccion-chat-whatsapp.js";
import type { MedicionChat } from "../puertos/medicion-chat.js";
import type { ConversacionesWhatsapp } from "../puertos/conversaciones-whatsapp.js";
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
    private readonly consumo: Pick<ConsumoIa, "cerrar"> & {
      reservarConMotivo(turno: TurnoIa, limites: LimitesIa): Promise<RechazoCupoIa | null>;
    },
    private readonly reloj: Reloj,
    private readonly cifrado: CifradoCredencialIa | null,
    private readonly fabrica: (proveedor: ProveedorConversacion, clave: string, salidaMaxima: number) => AdaptadorInterpretacion,
    private readonly permitirDatosReales: boolean,
    private readonly proteccion: Pick<ProteccionChatWhatsapp, "registrar">,
    private readonly medicion?: Pick<MedicionChat, "medir">,
  ) {}

  async consultar(admin: ContextoAdmin, id: string) {
    this.autorizar(admin);
    const cfg = await this.repo.leer(id) ?? inicial;
    const { claveCifrada, bloqueoHasta, datosReales, verificada, ...ajustes } = cfg;
    const pausada = !!bloqueoHasta && bloqueoHasta > this.reloj.ahora();
    return {
      ...ajustes, datosReales, pausada, modelo: MODELOS_IA[ajustes.proveedor], disponible: !!this.cifrado,
      nombre: redactarCredenciales(ajustes.nombre), saludo: redactarCredenciales(ajustes.saludo),
      personalidad: redactarCredenciales(ajustes.personalidad), promptPersonalizado: redactarCredenciales(ajustes.promptPersonalizado),
      datosRealesDisponibles: this.permitirDatosReales,
      impedimento: this.impedimento(cfg) ?? (this.descifrar(id, cfg) ? null : "descifrado"),
      pausaHasta: pausada ? bloqueoHasta.toISOString() : null,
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
    if (!resultado.lectura && resultado.error !== "credencial" && resultado.error !== "descifrado") return { ok: false, error: resultado.error };
    await this.repo.resultadoPrueba(id, version, !!resultado.lectura);
    return { ok: !!resultado.lectura, error: resultado.error };
  }

  async interpretar(entrada: EntradaInterpretacion, { barberiaId, cliente }: Parameters<InterpretadorConversacion["interpretar"]>[1]): Promise<ResultadoInterpretacion> {
    const cfg = await this.repo.leer(barberiaId) ?? inicial;
    const impedimento = this.impedimento(cfg);
    if (impedimento) {
      await this.registrarReglas(barberiaId, impedimento);
      return { lectura: null, motor: "reglas" };
    }
    const { nombre, tono, personalidad, longitud, emojis } = cfg;
    const r = await this.ejecutar(barberiaId, cfg, { ...entrada, estilo: {
      nombre: minimizarTexto(nombre), tono, personalidad: minimizarTexto(personalidad), longitud, emojis,
      ...(cfg.promptPersonalizado && { guiaDeCortesia: minimizarTexto(cfg.promptPersonalizado) }),
    } }, cliente && { ...cliente, limite: cfg.consultasClienteDia }, true);
    if (r.error) await this.registrarReglas(barberiaId, r.error);
    if (r.lectura?.intencion === "desconocida") await this.registrarReglas(barberiaId, "sin-interpretacion");
    return {
      lectura: r.lectura, motor: r.lectura ? cfg.proveedor : "reglas", saludo: redactarCredenciales(cfg.saludo),
      nombreAsistente: redactarCredenciales(nombre), emojis, breve: longitud === "breve",
      fallback: this.fallback(r.error),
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
    const { turnos } = await simularConversacionByok(id, ahora, this.interpretadorFicticio(id, cfg));
    return { turnos };
  }

  async turnoFicticio(admin: ContextoAdmin, id: string, version: number, sesion: string, mensaje: string, conversaciones: ConversacionesWhatsapp) {
    this.autorizar(admin);
    const cfg = await this.repo.leer(id);
    if (!cfg || cfg.version !== version) throw new ErrorConflicto("Recarga la configuración antes de simular.");
    if (!this.cifrado || !cfg.claveCifrada || cfg.proveedor === "reglas" || !cfg.verificada) {
      throw new ErrorReglaNegocio("Verifica una API Key antes de simular.");
    }
    if ([...mensaje].length > cfg.maxCaracteres) throw new ErrorReglaNegocio("El mensaje supera el máximo configurado.");
    const ahora = this.reloj.ahora();
    const clave = { barberiaId: id, canal: "simulador-byok", interlocutor: `${admin.actor.administradorId}:${sesion}` };
    const respuesta = await conversaciones.procesar(clave, ahora, async (estado) => {
      if (!estado.simulacion) await this.repo.reservarPrueba(id, version, ahora, admin.actor);
      if ((estado.simulacion?.turnos ?? 0) >= 16) throw new ErrorReglaNegocio("La conversación ficticia alcanzó 16 mensajes. Inicia otra.");
      const simulada = await simularConversacionByok(id, ahora, this.interpretadorFicticio(id, cfg), estado, [mensaje]);
      const turno = simulada.turnos[0]!;
      return { estado: simulada.estado, texto: turno.respuesta, motor: turno.motor, fallback: turno.fallback, ms: turno.ms, redaccionIa: turno.redaccionIa };
    }, cfg.memoriaHoras);
    return { respuesta: respuesta.texto, motor: respuesta.motor ?? "reglas", fallback: respuesta.fallback, ms: respuesta.ms, redaccionIa: respuesta.redaccionIa,
      paso: respuesta.estado.paso, cita: respuesta.estado.simulacion?.cita?.estado ?? null };
  }

  private interpretadorFicticio(id: string, cfg: ConfiguracionIa): InterpretadorConversacion {
    return {
      prioritario: true,
      // Solo recibe la entrada elaborada con el catálogo y guion ficticios. No adjunta el estilo de la barbería.
      interpretar: async (entrada) => {
        const r = await this.ejecutar(id, cfg, entrada);
        return {
          lectura: r.lectura, motor: r.lectura ? cfg.proveedor : "reglas",
          fallback: this.fallback(r.error),
        };
      },
    };
  }

  private async ejecutar(id: string, cfg: ConfiguracionIa, entrada: EntradaInterpretacion, cliente?: TurnoIa["cliente"], enWhatsapp = false):
    Promise<{ lectura: ResultadoInterpretacion["lectura"]; error?: MotivoReglasIa }> {
    const ahora = this.reloj.ahora();
    if (!this.cifrado || !cfg.claveCifrada || cfg.proveedor === "reglas") return { lectura: null, error: "credencial" };
    if (cfg.bloqueoHasta && cfg.bloqueoHasta > ahora) return { lectura: null, error: "pausa-proveedor" };
    const clave = this.descifrar(id, cfg);
    if (!clave) return { lectura: null, error: "descifrado" };
    const preparada = this.fabrica(cfg.proveedor, clave, cfg.salidaMaxima).preparar(entrada);
    if (!preparada) return { lectura: null, error: "contexto" };
    const turno = { barberiaId: id, proveedor: cfg.proveedor, dia: diaConsumoIa(ahora), reservaTokens: preparada.tokensEstimados, cliente };
    const rechazo = await this.consumo.reservarConMotivo(turno, {
      solicitudes: cfg.solicitudesDia, tokens: cfg.tokensDia, mes: { solicitudes: cfg.solicitudesMes, tokens: cfg.tokensMes },
    });
    if (rechazo) return { lectura: null, error: rechazo };
    let tokens: TokensInterpretacion | null = null;
    let error: MotivoReglasIa | undefined;
    try {
      const actual = await this.repo.leer(id);
      const impedimento = enWhatsapp && actual ? this.impedimento(actual) : null;
      if (actual?.version !== cfg.version || impedimento) {
        tokens = { entrada: 0, salida: 0 };
        error = impedimento ?? "configuracion-cambio";
        return { lectura: null, error };
      }
      const r = await (this.medicion ? this.medicion.medir("proveedor", () => preparada.ejecutar()) : preparada.ejecutar());
      tokens = r.tokens;
      const excesoSalida = r.tokens && r.tokens.salida > cfg.salidaMaxima;
      const lectura = excesoSalida ? null : r.lectura;
      error = lectura ? undefined : r.motivoSalida ?? (excesoSalida ? "salida-truncada" : "respuesta-invalida");
      return { lectura, error };
    } catch (e) {
      error = e instanceof ErrorProveedorIa ? e.codigo : "no-disponible";
      // Una solicitud rechazada antes de generar conserva el cargo de solicitud, no la reserva de tokens.
      // En un timeout o una caída no sabemos si el proveedor llegó a procesarla.
      if (["429", "credencial", "modelo-no-disponible", "solicitud-rechazada"].includes(error)) {
        tokens = { entrada: 0, salida: 0 };
      }
      if (["429", "timeout", "no-disponible", "credencial", "modelo-no-disponible", "solicitud-rechazada"].includes(error)) {
        const espera = e instanceof ErrorProveedorIa ? e.esperaMs : undefined;
        await this.repo.bloquear(id, cfg.version, new Date(this.reloj.ahora().getTime() + (espera ?? (error === "timeout" ? 15_000 : 60_000))));
      }
      return { lectura: null, error };
    } finally {
      await this.consumo.cerrar(turno, { tokens, fallo: !!error, error, costoMicrousd: 0 });
    }
  }

  private impedimento(cfg: ConfiguracionIa): ImpedimentoIa | null {
    if (!this.permitirDatosReales) return "datos-reales-desactivados";
    if (!this.cifrado) return "cifrado-no-configurado";
    if (!cfg.activa) return "ia-inactiva";
    if (cfg.proveedor === "reglas") return "proveedor-reglas";
    if (!cfg.claveCifrada) return "sin-clave";
    if (!cfg.verificada) return "sin-verificar";
    if (!cfg.datosReales) return "sin-aprobacion";
    if (cfg.bloqueoHasta && cfg.bloqueoHasta > this.reloj.ahora()) return "pausa-proveedor";
    return null;
  }

  private descifrar(id: string, cfg: ConfiguracionIa) {
    if (!this.cifrado || !cfg.claveCifrada) return null;
    try { return this.cifrado.descifrar(cfg.claveCifrada, this.ambito(id, cfg.proveedor)); }
    catch { return null; }
  }

  private registrarReglas(id: string, motivo: MotivoReglasIa) {
    return this.proteccion.registrar(id, `reglas:${motivo}`, this.reloj.ahora()).catch(() => {});
  }

  private fallback(error?: MotivoReglasIa): ResultadoInterpretacion["fallback"] {
    if (error?.startsWith("cuota-")) return "limite";
    return error ? "error-proveedor" : undefined;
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
