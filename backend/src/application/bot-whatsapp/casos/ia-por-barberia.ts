import { ErrorConflicto, ErrorNoAutorizado, ErrorReglaNegocio } from "../../../domain/compartido/error-dominio.js";
import type { Reloj } from "../../compartido/puertos/reloj.js";
import type { Actor } from "../../compartido/seguridad/actor.js";
import { AJUSTES_IA, CREDENCIAL_VACIA, LIMITES_ESTILO_IA, LIMITES_SEGURIDAD_CHAT, MODELOS_IA, type AjustesIa, type AjustesSinProveedorIa, type CifradoCredencialIa, type ConfiguracionIa, type ConfiguracionesIa, type ProveedorIa } from "../puertos/configuracion-ia.js";
import { CATALOGO_IA, modeloPermitido } from "../puertos/catalogo-modelos-ia.js";
import type { ConsumoIa, LimitesIa, OrigenConsumoIa, RechazoCupoIa, TurnoIa } from "../puertos/consumo-ia.js";
import type { ImpedimentoIa, MotivoReglasIa, ProteccionChatWhatsapp } from "../puertos/proteccion-chat-whatsapp.js";
import type { MedicionChat } from "../puertos/medicion-chat.js";
import type { ConversacionesWhatsapp } from "../puertos/conversaciones-whatsapp.js";
import { ErrorProveedorIa, type AdaptadorInterpretacion, type EntradaInterpretacion, type InterpretadorConversacion, type PedidoRedaccion, type ProveedorConversacion, type ResultadoInterpretacion, type TokensInterpretacion } from "../puertos/interpretador-conversacion.js";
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
  ...AJUSTES_IA, ...CREDENCIAL_VACIA, version: 0,
};
const reiniciarVerificacion = { verificada: false, datosReales: false, bloqueoHasta: null, ultimoError: null };

export class IaPorBarberia implements InterpretadorConversacion {
  readonly prioritario = true;

  constructor(
    private readonly repo: ConfiguracionesIa,
    private readonly consumo: Pick<ConsumoIa, "cerrar"> & {
      reservarConMotivo(turno: TurnoIa, limites: LimitesIa): Promise<RechazoCupoIa | null>;
    },
    private readonly reloj: Reloj,
    private readonly cifrado: CifradoCredencialIa | null,
    private readonly fabrica: (proveedor: ProveedorConversacion, clave: string, salidaMaxima: number, modelo: string, cuentaId: string | null) => AdaptadorInterpretacion,
    private readonly permitirDatosReales: boolean,
    private readonly proteccion: Pick<ProteccionChatWhatsapp, "registrar">,
    private readonly medicion?: Pick<MedicionChat, "medir" | "consultaIa">,
    private readonly baseOllama?: string,
  ) {}

  async consultar(admin: ContextoAdmin, id: string) {
    this.autorizar(admin);
    const cfg = await this.repo.leer(id) ?? inicial;
    const { claveCifrada, cuentaId: _cuenta, bloqueoHasta, datosReales, vozAutorizada: _voz, verificada, ...ajustes } = cfg;
    const pausada = !!bloqueoHasta && bloqueoHasta > this.reloj.ahora();
    const almacenadas = new Map((await this.repo.listarCredenciales(id)).map((credencial) => [credencial.proveedor, credencial]));
    const proveedores = Object.entries(CATALOGO_IA).map(([id, catalogo]) => {
      const proveedor = id as ProveedorConversacion;
      const c = almacenadas.get(proveedor);
      return { proveedor, ...catalogo, modelo: c?.modelo ?? MODELOS_IA[proveedor],
        disponible: !!this.cifrado && (proveedor !== "ollama" || !!this.baseOllama),
        credencial: this.estadoCredencial(c), ultimoError: c?.ultimoError ?? null, datosReales: !!c?.datosReales };
    });
    return {
      ...ajustes, proveedores, datosReales, vozAutorizada: almacenadas.get("groq")?.vozAutorizada === true, pausada, disponible: !!this.cifrado,
      limitesEstilo: LIMITES_ESTILO_IA,
      nombre: redactarCredenciales(ajustes.nombre), saludo: redactarCredenciales(ajustes.saludo),
      personalidad: redactarCredenciales(ajustes.personalidad), promptPersonalizado: redactarCredenciales(ajustes.promptPersonalizado),
      datosRealesDisponibles: this.permitirDatosReales,
      impedimento: this.impedimento(cfg) ?? (this.descifrar(id, cfg) ? null : "descifrado"),
      pausaHasta: pausada ? bloqueoHasta.toISOString() : null,
      credencial: this.estadoCredencial({ claveCifrada, verificada }),
    };
  }

  async guardar(admin: ContextoAdmin, id: string, version: number,
    ajustes: Omit<AjustesIa, "promptPersonalizado" | "modeloVoz" | "audiosDia" | "audiosMes" | keyof typeof LIMITES_SEGURIDAD_CHAT> &
      Partial<Pick<AjustesIa, "promptPersonalizado" | "modeloVoz" | "audiosDia" | "audiosMes" | keyof typeof LIMITES_SEGURIDAD_CHAT>>, clave?: string,
    modelo: string | null = MODELOS_IA[ajustes.proveedor], cuentaId?: string) {
    this.autorizar(admin);
    const proveedor = ajustes.proveedor;
    const previa = await this.repo.leer(id, proveedor) ?? inicial;
    if (previa.version !== version) throw new ErrorConflicto("La configuración cambió. Recarga antes de guardar.");
    if (proveedor === "reglas" && (clave || ajustes.activa)) throw new ErrorReglaNegocio("Selecciona un proveedor para activar IA o guardar una clave.");
    this.validarEstilo(ajustes);
    const cambios = this.cambiosCredencial(id, proveedor, previa, modelo, clave, cuentaId);
    Object.assign(cambios, ajustes);
    await this.repo.actualizar(id, version, cambios, admin.actor, clave ? "ia.guardar-clave" : "ia.configurar");
  }

  async guardarAjustes(admin: ContextoAdmin, id: string, version: number, ajustes: AjustesSinProveedorIa) {
    this.autorizar(admin);
    this.validarEstilo(ajustes);
    await this.repo.actualizar(id, version, ajustes, admin.actor, "ia.configurar");
  }

  async seleccionarWhatsapp(admin: ContextoAdmin, id: string, version: number, proveedor: ProveedorIa, modelo: string | null) {
    this.autorizar(admin);
    const cfg = await this.repo.leer(id, proveedor);
    if (!cfg || cfg.version !== version) throw new ErrorConflicto("La configuración cambió. Recarga antes de seleccionar.");
    if (proveedor !== "reglas" && (!cfg.verificada || cfg.modelo !== modelo || !modeloPermitido(proveedor, modelo) || !this.descifrar(id, cfg))) {
      throw new ErrorReglaNegocio("Guarda y verifica el modelo de esta conexión antes de seleccionarlo para WhatsApp.");
    }
    await this.repo.seleccionar(id, version, proveedor, modelo, admin.actor);
  }

  private validarEstilo({ nombre, saludo, personalidad, promptPersonalizado }: AjustesSinProveedorIa) {
    if ([nombre, saludo, personalidad, promptPersonalizado].some((texto) => texto && redactarCredenciales(texto) !== texto)) {
      throw new ErrorReglaNegocio("El estilo y el prompt no deben contener credenciales.");
    }
  }

  async guardarCredencial(admin: ContextoAdmin, id: string, version: number, proveedor: ProveedorConversacion,
    modelo: string, clave?: string, cuentaId?: string) {
    this.autorizar(admin);
    const previa = await this.repo.leer(id, proveedor) ?? inicial;
    if (previa.version !== version) throw new ErrorConflicto("La configuración cambió. Recarga antes de guardar.");
    if (!clave && !previa.claveCifrada) throw new ErrorReglaNegocio("Ingresa la API Key o el token del proveedor antes de guardar la conexión.");
    await this.repo.actualizar(id, version, this.cambiosCredencial(id, proveedor, previa, modelo, clave, cuentaId),
      admin.actor, clave ? "ia.guardar-clave" : "ia.configurar-modelo", proveedor);
  }

  async eliminar(admin: ContextoAdmin, id: string, version: number, proveedor?: ProveedorConversacion) {
    this.autorizar(admin);
    const activa = await this.repo.leer(id) ?? inicial;
    const destino = proveedor ?? activa.proveedor;
    if (destino === "reglas") return;
    return this.repo.actualizar(id, version, { ...CREDENCIAL_VACIA, ...(activa.proveedor === destino && { activa: false }) },
      admin.actor, "ia.eliminar-clave", destino);
  }

  async revocar(admin: ContextoAdmin, id: string, version: number, proveedor: ProveedorConversacion) {
    this.autorizar(admin);
    const [activa, destino] = await Promise.all([this.repo.leer(id), this.repo.leer(id, proveedor)]);
    if (!destino?.claveCifrada) throw new ErrorReglaNegocio("No hay una credencial guardada para revocar.");
    await this.repo.actualizar(id, version, { ...reiniciarVerificacion, vozAutorizada: false, ultimoError: "revocada", ...(activa?.proveedor === proveedor && { activa: false }) },
      admin.actor, "ia.revocar-clave", proveedor);
  }

  async aprobar(admin: ContextoAdmin, id: string, version: number, aprobar: boolean, proveedor?: ProveedorConversacion) {
    this.autorizar(admin);
    const cfg = await this.repo.leer(id, proveedor);
    if (!cfg || cfg.proveedor === "reglas" || (aprobar && (!this.permitirDatosReales || !cfg.verificada || !this.descifrar(id, cfg)))) {
      throw new ErrorReglaNegocio("Habilita el tratamiento autorizado y verifica primero la credencial.");
    }
    await this.repo.actualizar(id, version, { datosReales: aprobar }, admin.actor, aprobar ? "ia.aprobar-datos-reales" : "ia.retirar-datos-reales", cfg.proveedor);
  }

  async aprobarVoz(admin: ContextoAdmin, id: string, version: number, aprobar: boolean) {
    this.autorizar(admin);
    const cfg = await this.repo.leer(id, "groq");
    if (!cfg?.claveCifrada || (aprobar && (!this.permitirDatosReales || !cfg.verificada || !this.descifrar(id, cfg)))) {
      throw new ErrorReglaNegocio("Para autorizar voz, habilita el tratamiento de datos reales y verifica la conexión de Groq.");
    }
    await this.repo.actualizar(id, version, { vozAutorizada: aprobar }, admin.actor,
      aprobar ? "ia.aprobar-voz" : "ia.retirar-voz", "groq");
  }

  /** La autorización de voz pertenece a la clave de Groq, no al modelo de conversación seleccionado. */
  async credencialVoz(id: string) {
    const cfg = await this.repo.leer(id, "groq");
    const clave = cfg?.vozAutorizada && this.permitirDatosReales ? this.descifrar(id, cfg) : null;
    return { cfg, clave };
  }

  async probar(admin: ContextoAdmin, id: string, version: number, proveedor?: ProveedorConversacion) {
    this.autorizar(admin);
    const seleccionado = proveedor ?? (await this.repo.leer(id))?.proveedor;
    const cfg = seleccionado ? await this.repo.leer(id, seleccionado) : null;
    if (!cfg || cfg.version !== version) throw new ErrorConflicto("Guarda o recarga la configuración antes de probar.");
    if (!cfg.claveCifrada || !this.cifrado || cfg.proveedor === "reglas") throw new ErrorReglaNegocio("Primero guarda una clave de proveedor.");
    await this.repo.reservarPrueba(id, version, this.reloj.ahora(), admin.actor, cfg.proveedor);
    const resultado = await this.ejecutar(id, cfg, FICTICIA, "verificacion");
    await this.repo.resultadoPrueba(id, version, cfg.proveedor, { error: resultado.error,
      verificada: resultado.lectura ? true : ["credencial", "descifrado"].includes(resultado.error ?? "") ? false : undefined });
    return { ok: !!resultado.lectura, error: resultado.error };
  }

  async modelosInstalados(admin: ContextoAdmin, id: string, version: number) {
    this.autorizar(admin);
    const cfg = await this.repo.leer(id, "ollama");
    if (!cfg || cfg.version !== version) throw new ErrorConflicto("Recarga la configuración antes de consultar Ollama.");
    const clave = this.descifrar(id, cfg);
    if (!clave || !cfg.modelo || !this.baseOllama) throw new ErrorReglaNegocio("Guarda primero una credencial de Ollama.");
    await this.repo.reservarPrueba(id, version, this.reloj.ahora(), admin.actor, "ollama");
    const actual = await this.repo.leer(id, "ollama");
    if (actual?.version !== version) throw new ErrorConflicto("La configuración cambió durante la consulta.");
    const adaptador = this.fabrica("ollama", clave, cfg.salidaMaxima, cfg.modelo, null);
    try {
      const instalados = await adaptador.listarModelos?.() ?? [];
      return { modelos: CATALOGO_IA.ollama.modelos.filter((m) => instalados.includes(m.id)).map((m) => m.id) };
    } catch (error) {
      return { modelos: [], error: error instanceof ErrorProveedorIa ? error.codigo : "no-disponible" };
    }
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
      nombre: minimizarTexto(nombre), tono, personalidad: minimizarTexto(personalidad, LIMITES_ESTILO_IA.personalidad), longitud, emojis,
      ...(cfg.promptPersonalizado && { guiaDeCortesia: minimizarTexto(cfg.promptPersonalizado, LIMITES_ESTILO_IA.promptPersonalizado) }),
    } }, "whatsapp", cliente && { ...cliente, limite: cfg.consultasClienteDia });
    if (r.error) await this.registrarReglas(barberiaId, r.error);
    if (r.lectura?.intencion === "desconocida") await this.registrarReglas(barberiaId, "sin-interpretacion");
    return {
      lectura: r.lectura, motor: r.lectura ? cfg.proveedor : "reglas", saludo: redactarCredenciales(cfg.saludo),
      nombreAsistente: redactarCredenciales(nombre), emojis, breve: longitud === "breve",
      fallback: this.fallback(r.error),
      ...(cfg.modelo && { modelo: cfg.modelo }),
    };
  }

  /**
   * Texto breve con la IA que la barbería ya aprobó para WhatsApp (mismo cupo y mismas pausas).
   * null si no hay IA disponible o falló: quien llama usa su texto fijo.
   */
  async redactar(barberiaId: string, pedido: PedidoRedaccion): Promise<string | null> {
    const cfg = await this.repo.leer(barberiaId) ?? inicial;
    if (this.impedimento(cfg) || !cfg.modelo || !modeloPermitido(cfg.proveedor, cfg.modelo)) return null;
    if (cfg.proveedor === "reglas" || (cfg.proveedor === "ollama" && !this.baseOllama)) return null;
    const clave = this.descifrar(barberiaId, cfg);
    if (!clave) return null;
    const { tono, personalidad, longitud, emojis } = cfg;
    const preparada = this.fabrica(cfg.proveedor, clave, cfg.salidaMaxima, cfg.modelo, cfg.cuentaId).redactar?.({ ...pedido,
      datos: { ...pedido.datos, estilo: { tono, personalidad: minimizarTexto(personalidad, LIMITES_ESTILO_IA.personalidad), longitud, emojis } } });
    if (!preparada) return null;
    const ahora = this.reloj.ahora();
    const turno: TurnoIa = { barberiaId, proveedor: cfg.proveedor, modelo: cfg.modelo, origen: "whatsapp", dia: diaConsumoIa(ahora),
      reservaTokens: preparada.tokensEstimados };
    if (await this.consumo.reservarConMotivo(turno, {
      solicitudes: cfg.solicitudesDia, tokens: cfg.tokensDia, mes: { solicitudes: cfg.solicitudesMes, tokens: cfg.tokensMes },
    })) return null;
    let tokens: TokensInterpretacion | null = null;
    let error: MotivoReglasIa | undefined;
    try {
      const r = await preparada.ejecutar();
      tokens = r.tokens;
      error = r.texto ? undefined : r.motivoSalida ?? "respuesta-invalida";
      return r.texto;
    } catch (e) {
      error = e instanceof ErrorProveedorIa ? e.codigo : "no-disponible";
      return null;
    } finally {
      const tarifa = CATALOGO_IA[cfg.proveedor].modelos.find((m) => m.id === cfg.modelo)?.tarifa;
      await this.consumo.cerrar(turno, { tokens, fallo: !!error, error,
        costoMicrousd: tokens && tarifa && cfg.proveedor === "openai" ? Math.ceil(tokens.entrada * tarifa[0] + tokens.salida * tarifa[1]) : 0 })
        .catch(() => {});
    }
  }

  async simular(admin: ContextoAdmin, id: string, version: number) {
    this.autorizar(admin);
    const cfg = await this.repo.leer(id);
    if (!cfg || cfg.version !== version) throw new ErrorConflicto("Recarga la configuración antes de simular.");
    if (!this.cifrado || !cfg.claveCifrada || cfg.proveedor === "reglas" || !cfg.verificada) {
      throw new ErrorReglaNegocio("Guarda una API Key y pulsa Probar conexión antes de simular.");
    }
    const ahora = this.reloj.ahora();
    await this.repo.reservarPrueba(id, version, ahora, admin.actor, cfg.proveedor);
    const { turnos } = await simularConversacionByok(id, ahora, this.interpretadorFicticio(id, cfg));
    return { turnos };
  }

  async turnoFicticio(admin: ContextoAdmin, id: string, version: number, sesion: string, mensaje: string, conversaciones: ConversacionesWhatsapp,
    proveedor?: ProveedorConversacion, modelo?: string, lote?: { ahora: Date; admisiones: Map<ProveedorConversacion, Promise<void>> }) {
    this.autorizar(admin);
    const cfg = await this.repo.leer(id, proveedor);
    if (!cfg || cfg.version !== version) throw new ErrorConflicto("Recarga la configuración antes de simular.");
    if (!this.cifrado || !cfg.claveCifrada || cfg.proveedor === "reglas" || !cfg.verificada) {
      throw new ErrorReglaNegocio("Verifica una API Key antes de simular.");
    }
    if ([...mensaje].length > cfg.maxCaracteres) throw new ErrorReglaNegocio("El mensaje supera el máximo configurado.");
    if (modelo && !modeloPermitido(cfg.proveedor, modelo)) throw new ErrorReglaNegocio("Modelo no autorizado para este proveedor.");
    const ahora = lote?.ahora ?? this.reloj.ahora();
    const probado = { ...cfg, modelo: modelo ?? cfg.modelo };
    const clave = { barberiaId: id, canal: "simulador-byok", interlocutor: `${admin.actor.administradorId}:${sesion}:${cfg.proveedor}:${probado.modelo}` };
    const motor = cfg.proveedor;
    let diagnostico: Awaited<ReturnType<IaPorBarberia["ejecutar"]>> | undefined;
    const respuesta = await conversaciones.procesar(clave, ahora, async (estado) => {
      if (!estado.simulacion) {
        const admitida = lote?.admisiones.get(motor) ?? this.repo.reservarPrueba(id, version, ahora, admin.actor, motor);
        lote?.admisiones.set(motor, admitida);
        await admitida;
      }
      if ((estado.simulacion?.turnos ?? 0) >= 16) throw new ErrorReglaNegocio("La conversación ficticia alcanzó 16 mensajes. Inicia otra.");
      const simulada = await simularConversacionByok(id, ahora, this.interpretadorFicticio(id, probado, (r) => { diagnostico = r; }), estado, [mensaje], !!proveedor);
      const turno = simulada.turnos[0]!;
      return { estado: simulada.estado, texto: turno.respuesta, motor: turno.motor, fallback: turno.fallback, ms: turno.ms, redaccionIa: turno.redaccionIa };
    }, cfg.memoriaHoras);
    return { respuesta: respuesta.texto, motor: respuesta.motor ?? "reglas", fallback: respuesta.fallback, ms: respuesta.ms, redaccionIa: respuesta.redaccionIa,
      paso: respuesta.estado.paso, cita: respuesta.estado.simulacion?.cita?.estado ?? null, proveedor: motor, modelo: probado.modelo,
      intencion: diagnostico?.lectura?.intencion ?? null, tokens: diagnostico?.tokens ?? null, error: diagnostico?.error,
      proveedorMs: diagnostico?.proveedorMs,
      validacion: diagnostico ? (diagnostico.lectura ? "valida" : "sin-lectura") : "reglas-locales",
      operacion: respuesta.estado.paso.startsWith("confirmar") ? respuesta.estado.paso
        : respuesta.motor !== "reglas" ? diagnostico?.lectura?.intencion ?? null : null };
  }

  private interpretadorFicticio(id: string, cfg: ConfiguracionIa, observar?: (r: Awaited<ReturnType<IaPorBarberia["ejecutar"]>>) => void): InterpretadorConversacion {
    return {
      prioritario: true,
      // Solo recibe la entrada elaborada con el catálogo y guion ficticios. No adjunta el estilo de la barbería.
      interpretar: async (entrada) => {
        const r = await this.ejecutar(id, cfg, entrada, "simulacion");
        observar?.(r);
        return {
          lectura: r.lectura, motor: r.lectura ? cfg.proveedor : "reglas",
          fallback: this.fallback(r.error),
        };
      },
    };
  }

  private async ejecutar(id: string, cfg: ConfiguracionIa, entrada: EntradaInterpretacion, origen: Exclude<OrigenConsumoIa, "historico">, cliente?: TurnoIa["cliente"]):
    Promise<{ lectura: ResultadoInterpretacion["lectura"]; error?: MotivoReglasIa; tokens?: TokensInterpretacion | null; proveedorMs?: number }> {
    const ahora = this.reloj.ahora();
    if (!this.cifrado || !cfg.claveCifrada || cfg.proveedor === "reglas") return { lectura: null, error: "credencial" };
    if (!cfg.modelo || !modeloPermitido(cfg.proveedor, cfg.modelo)) return { lectura: null, error: "modelo-no-disponible" };
    if (cfg.bloqueoHasta && cfg.bloqueoHasta > ahora) return { lectura: null, error: "pausa-proveedor" };
    const clave = this.descifrar(id, cfg);
    if (!clave) return { lectura: null, error: "descifrado" };
    if (cfg.proveedor === "ollama" && !this.baseOllama) return { lectura: null, error: "no-disponible" };
    const preparada = this.fabrica(cfg.proveedor, clave, cfg.salidaMaxima, cfg.modelo, cfg.cuentaId).preparar(entrada);
    if (!preparada) {
      this.medicion?.consultaIa?.(cfg.proveedor, cfg.modelo, undefined, "contexto");
      return { lectura: null, error: "contexto" };
    }
    const turno = { barberiaId: id, proveedor: cfg.proveedor, modelo: cfg.modelo, origen, dia: diaConsumoIa(ahora), reservaTokens: preparada.tokensEstimados, cliente };
    const rechazo = await this.consumo.reservarConMotivo(turno, {
      solicitudes: cfg.solicitudesDia, tokens: cfg.tokensDia, mes: { solicitudes: cfg.solicitudesMes, tokens: cfg.tokensMes },
    });
    if (rechazo) return { lectura: null, error: rechazo };
    let tokens: TokensInterpretacion | null = null;
    let error: MotivoReglasIa | undefined;
    let duracionProveedor: number | undefined;
    let pruebaModeloDistinto = false;
    try {
      const actual = await this.repo.leer(id, origen === "whatsapp" ? undefined : cfg.proveedor);
      const impedimento = origen === "whatsapp" && actual ? this.impedimento(actual) : null;
      if (actual?.version !== cfg.version || impedimento) {
        tokens = { entrada: 0, salida: 0 };
        error = impedimento ?? "configuracion-cambio";
        return { lectura: null, error };
      }
      pruebaModeloDistinto = actual?.modelo !== cfg.modelo;
      const inicioProveedor = performance.now();
      const r = await (this.medicion ? this.medicion.medir("proveedor", () => preparada.ejecutar()) : preparada.ejecutar())
        .finally(() => { duracionProveedor = performance.now() - inicioProveedor; });
      tokens = r.tokens;
      const excesoSalida = r.tokens && r.tokens.salida > cfg.salidaMaxima;
      const lectura = excesoSalida ? null : r.lectura;
      error = lectura ? undefined : r.motivoSalida ?? (excesoSalida ? "salida-truncada" : "respuesta-invalida");
      return { lectura, error, tokens, proveedorMs: duracionProveedor };
    } catch (e) {
      error = e instanceof ErrorProveedorIa ? e.codigo : "no-disponible";
      // Una solicitud rechazada antes de generar conserva el cargo de solicitud, no la reserva de tokens.
      // En un timeout o una caída no sabemos si el proveedor llegó a procesarla.
      if (["429", "credencial", "modelo-no-disponible", "solicitud-rechazada", "saldo-insuficiente", "cuota-agotada", "contexto"].includes(error)) {
        tokens = { entrada: 0, salida: 0 };
      }
      const errorCuenta = ["429", "credencial", "saldo-insuficiente", "cuota-agotada"].includes(error);
      if (errorCuenta || !pruebaModeloDistinto && ["timeout", "no-disponible", "modelo-no-disponible", "solicitud-rechazada"].includes(error)) {
        const espera = e instanceof ErrorProveedorIa ? e.esperaMs : undefined;
        await this.repo.bloquear(id, cfg.version, cfg.proveedor, new Date(this.reloj.ahora().getTime() + (espera ?? (error === "timeout" ? 15_000 : 60_000))), error);
      }
      return { lectura: null, error, proveedorMs: duracionProveedor };
    } finally {
      if (duracionProveedor !== undefined) this.medicion?.consultaIa?.(cfg.proveedor, cfg.modelo, duracionProveedor, error);
      const tarifa = CATALOGO_IA[cfg.proveedor].modelos.find((m) => m.id === cfg.modelo)?.tarifa;
      // Groq puede usar cupo gratuito; sin conocer el plan, no se imputa un costo.
      await this.consumo.cerrar(turno, { tokens, fallo: !!error, error,
        costoMicrousd: tokens && tarifa && cfg.proveedor === "openai" ? Math.ceil(tokens.entrada * tarifa[0] + tokens.salida * tarifa[1]) : 0 });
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
    try { return this.cifrado.descifrar(cfg.claveCifrada, this.ambito(id, cfg.proveedor, cfg.cuentaId)); }
    catch { return null; }
  }

  private registrarReglas(id: string, motivo: MotivoReglasIa) {
    return this.proteccion.registrar(id, `reglas:${motivo}`, this.reloj.ahora()).catch(() => {});
  }

  private fallback(error?: MotivoReglasIa): ResultadoInterpretacion["fallback"] {
    if (error?.startsWith("cuota-")) return "limite";
    return error ? "error-proveedor" : undefined;
  }

  private cambiosCredencial(id: string, proveedor: ProveedorIa, previa: ConfiguracionIa, modelo: string | null, clave?: string, cuenta?: string) {
    if (!modeloPermitido(proveedor, modelo)) throw new ErrorReglaNegocio("El modelo no corresponde al proveedor.");
    if (proveedor === "reglas") return {};
    if (proveedor === "ollama" && !this.baseOllama) throw new ErrorReglaNegocio("Ollama no está habilitado en el backend.");
    const cuentaId = proveedor === "cloudflare" ? cuenta ?? previa.cuentaId : null;
    if (proveedor === "cloudflare" && (!cuentaId || !/^[a-f0-9]{32}$/i.test(cuentaId))) throw new ErrorReglaNegocio("Cloudflare requiere un Account ID válido.");
    if (previa.claveCifrada && cuentaId !== previa.cuentaId && !clave) throw new ErrorReglaNegocio("Para cambiar de cuenta, guarda un token nuevo.");
    const cambios: Partial<ConfiguracionIa> = { modelo, cuentaId };
    const reemplazarClave = !!clave && (cuentaId !== previa.cuentaId || this.descifrar(id, previa) !== clave);
    if (reemplazarClave || modelo !== previa.modelo || cuentaId !== previa.cuentaId) Object.assign(cambios, reiniciarVerificacion);
    if (clave && reemplazarClave) {
      if (!this.cifrado) throw new ErrorReglaNegocio("El cifrado BYOK no está configurado en el servidor.");
      cambios.claveCifrada = this.cifrado.cifrar(clave, this.ambito(id, proveedor, cuentaId));
      cambios.vozAutorizada = false;
    }
    return cambios;
  }

  private estadoCredencial(c?: Pick<ConfiguracionIa, "claveCifrada" | "verificada">) {
    return !c?.claveCifrada ? "sin-clave" : c.verificada ? "verificada" : "sin-verificar";
  }

  private ambito(id: string, proveedor: ProveedorIa, cuentaId: string | null) {
    const detalle = proveedor === "cloudflare" ? cuentaId : proveedor === "ollama" ? this.baseOllama : MODELOS_IA[proveedor];
    return `ia-whatsapp:${id}:${proveedor}:${detalle}`;
  }

  private autorizar({ actor }: ContextoAdmin) {
    if (actor.rol !== "SUPERADMIN") {
      throw new ErrorNoAutorizado("La configuración de IA requiere superadmin.");
    }
  }
}
