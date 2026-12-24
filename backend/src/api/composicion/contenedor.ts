import { ErrorNoAutorizado } from "../../domain/compartido/error-dominio.js";
import { resolve } from "node:path";
import fastifyCookie from "@fastify/cookie";
import fastifyMultipart from "@fastify/multipart";
import type { FastifyInstance } from "fastify";
import type { Logger } from "pino";
import type { ColaTareas } from "../../application/compartido/puertos/cola-tareas.js";
import type { BaseDatos } from "../../infrastructure/persistencia/prisma.js";
import type { Entorno } from "../../infrastructure/configuracion/entorno.js";
import { AlmacenArchivosDisco } from "../../infrastructure/archivos/almacen-archivos-disco.js";
import { CARPETA_ARCHIVOS_PUBLICOS } from "../../infrastructure/archivos/carpetas.js";
import { CajaAdminControlador } from "../http/caja/caja-admin.controlador.js";
import { registrarRutasCajaAdmin } from "../http/caja/caja-admin.rutas.js";
import { RegistroAuditoriaPrisma } from "../../infrastructure/persistencia/auditoria/registro-auditoria-prisma.js";
import { GeneradorUuid } from "../../infrastructure/sistema/generador-uuid.js";
import { registrarArchivosPublicos } from "../http/compartido/archivos-publicos.js";
import { RelojSistema } from "../../infrastructure/sistema/reloj-sistema.js";
import { ConsultasEquipo } from "../../application/bot-whatsapp/casos/consultas-equipo.js";
import { enlaceReserva } from "../../application/bot-whatsapp/casos/armar-aviso.js";
import { ConsultasEquipoPrisma } from "../../infrastructure/persistencia/bot-whatsapp/consultas-equipo-prisma.js";
import { FirmadorEnlacesJose } from "../../infrastructure/seguridad/firmador-enlaces-jose.js";

import { AdministrarBarberias } from "../../application/barberias/casos/administrar-barberias.js";
import { RepositorioBarberiasAdminPrisma } from "../../infrastructure/persistencia/barberias/repositorio-barberias-admin-prisma.js";
import { BarberiaAdminControlador } from "../http/barberias/barberia-admin.controlador.js";
import { registrarRutaMiBarberia, registrarRutaVerBarberia, registrarRutasBarberiaAdmin, registrarRutasBarberiaPropia } from "../http/barberias/barberia-admin.rutas.js";
import { AdministrarReglas } from "../../application/barberias/casos/administrar-reglas.js";
import { RepositorioReglasBarberiaPrisma } from "../../infrastructure/persistencia/barberias/repositorio-reglas-barberia-prisma.js";
import { ReglasAdminControlador } from "../http/barberias/reglas-admin.controlador.js";
import { registrarRutaGuardarReglas, registrarRutaLeerReglas } from "../http/barberias/reglas-admin.rutas.js";
import { ObtenerBarberiaPublica } from "../../application/barberias/casos/obtener-barberia-publica.js";
import { ResolverBarberia } from "../../application/barberias/casos/resolver-barberia.js";
import { ConsultasBarberiaPrisma } from "../../infrastructure/persistencia/barberias/consultas-barberia-prisma.js";
import { BarberiaControlador } from "../http/barberias/barberia.controlador.js";
import { registrarRutasBarberia } from "../http/barberias/barberia.rutas.js";
import { FotoEntrada } from "../../application/barberias/casos/foto-entrada.js";
import { AvisarLlegada } from "../../application/reservas/casos/avisar-llegada.js";
import { RepositorioLlegadasPrisma } from "../../infrastructure/persistencia/reservas/repositorio-llegadas-prisma.js";

import { ActualizarFotoBarbero } from "../../application/barberos/casos/actualizar-foto-barbero.js";
import { AdministrarBarberos } from "../../application/barberos/casos/administrar-barberos.js";
import { EliminarFotoBarbero } from "../../application/barberos/casos/eliminar-foto-barbero.js";
import { TrabajosBarbero } from "../../application/barberos/casos/trabajos-barbero.js";
import { RepositorioTrabajosBarberoPrisma } from "../../infrastructure/persistencia/barberos/repositorio-trabajos-barbero-prisma.js";
import { BYTES_MAX_FOTO_ORIGINAL } from "../../domain/barberos/tipo-foto.js";
import { OptimizadorImagenesSharp } from "../../infrastructure/multimedia/optimizador-imagenes-sharp.js";
import { GuionBotPrisma } from "../../infrastructure/persistencia/bot-whatsapp/guion-bot-prisma.js";
import { AvisosGuion } from "../../application/bot-whatsapp/casos/avisos-guion.js";
import { EquipoGuion } from "../../application/bot-whatsapp/casos/equipo-guion.js";
import { AdministrarGuion } from "../../application/bot-whatsapp/casos/administrar-guion.js";
import { registrarRutasFichaBot, registrarRutasGuionBot } from "../http/bot-whatsapp/guion-bot-admin.rutas.js";
import { AgendaEquipoPrisma } from "../../infrastructure/persistencia/bot-whatsapp/agenda-equipo-prisma.js";
import { RepositorioBarberosAdminPrisma } from "../../infrastructure/persistencia/barberos/repositorio-barberos-admin-prisma.js";
import { RepositorioFotosBarberoPrisma } from "../../infrastructure/persistencia/barberos/repositorio-fotos-barbero-prisma.js";
import { BarberoAdminControlador } from "../http/barberos/barbero-admin.controlador.js";
import { registrarRutaListarBarberos, registrarRutasBarberoAdmin } from "../http/barberos/barbero-admin.rutas.js";

import { AdministrarServicios } from "../../application/servicios/casos/administrar-servicios.js";
import { RepositorioServiciosAdminPrisma } from "../../infrastructure/persistencia/servicios/repositorio-servicios-admin-prisma.js";
import { MediaServicio } from "../../application/servicios/casos/media-servicio.js";
import { ProcesadorVideoFfmpeg } from "../../infrastructure/multimedia/procesador-video-ffmpeg.js";
import { fechaLocal, instanteDesdeHoraLocal, sumarDias } from "../../domain/compartido/zona-horaria.js";
import { RepositorioMediaServicioPrisma } from "../../infrastructure/persistencia/servicios/repositorio-media-servicio-prisma.js";
import { BYTES_MAX_VIDEO_SERVICIO } from "../../domain/servicios/media-servicio.js";
import { ServicioAdminControlador } from "../http/servicios/servicio-admin.controlador.js";
import { registrarRutasServicioAdmin } from "../http/servicios/servicio-admin.rutas.js";

import { AdministrarHorarios } from "../../application/horarios/casos/administrar-horarios.js";
import { RepositorioHorariosAdminPrisma } from "../../infrastructure/persistencia/horarios/repositorio-horarios-admin-prisma.js";
import { HorarioAdminControlador } from "../http/horarios/horario-admin.controlador.js";
import { registrarRutasHorarioAdmin } from "../http/horarios/horario-admin.rutas.js";

import { AdministrarDuenos } from "../../application/sesiones/casos/administrar-duenos.js";
import { CambiarContrasena } from "../../application/sesiones/casos/cambiar-contrasena.js";
import { CrearAdministrador } from "../../application/sesiones/casos/crear-administrador.js";
import { DuenoAdminControlador } from "../http/sesiones/dueno-admin.controlador.js";
import { CerrarSesion } from "../../application/sesiones/casos/cerrar-sesion.js";
import { IniciarSesion } from "../../application/sesiones/casos/iniciar-sesion.js";
import { ValidarSesion } from "../../application/sesiones/casos/validar-sesion.js";
import { BLOQUEO_INTENTOS_MS, INTENTOS_FALLIDOS_MAXIMOS } from "../../domain/sesiones/duracion-sesion.js";
import { ROLES } from "../../domain/sesiones/rol.js";
import { RepositorioAdministradoresPrisma } from "../../infrastructure/persistencia/sesiones/repositorio-administradores-prisma.js";
import { RepositorioSesionesPrisma } from "../../infrastructure/persistencia/sesiones/repositorio-sesiones-prisma.js";
import { GeneradorTokensCripto } from "../../infrastructure/seguridad/generador-tokens-cripto.js";
import { HasheadorScrypt } from "../../infrastructure/seguridad/hasheador-scrypt.js";
import { LimitadorIntentosMemoria } from "../../infrastructure/seguridad/limitador-intentos-memoria.js";
import { SesionControlador } from "../http/sesiones/sesion.controlador.js";
import { exigirCabeceraPanel, requerirBarberiaPropia, requerirEquipoBarberia, requerirRol, requerirSesion } from "../http/sesiones/requerir-administrador.js";
import { registrarRutaInicioSesion, registrarRutasDuenoAdmin, registrarRutasSesion, registrarRutasUsuarioAdmin } from "../http/sesiones/sesion.rutas.js";
import { AdministrarUsuarios } from "../../application/sesiones/casos/administrar-usuarios.js";
import { UsuarioAdminControlador } from "../http/sesiones/usuario-admin.controlador.js";

import { ListarAuditoria } from "../../application/auditoria/casos/listar-auditoria.js";
import { ConsultasAuditoriaPrisma } from "../../infrastructure/persistencia/auditoria/consultas-auditoria-prisma.js";
import { AuditoriaControlador } from "../http/auditoria/auditoria.controlador.js";
import { registrarRutasAuditoria } from "../http/auditoria/auditoria.rutas.js";

import { AdministrarAgenda } from "../../application/reservas/casos/administrar-agenda.js";
import { ConsultasAgendaPrisma } from "../../infrastructure/persistencia/reservas/consultas-agenda-prisma.js";
import { AgendaAdminControlador } from "../http/reservas/agenda-admin.controlador.js";
import { registrarRutasAgendaAdmin } from "../http/reservas/agenda-admin.rutas.js";
import { AdministrarClientes } from "../../application/clientes/casos/administrar-clientes.js";
import { ConsultasClientesAdminPrisma } from "../../infrastructure/persistencia/clientes/consultas-clientes-admin-prisma.js";
import { ClienteAdminControlador } from "../http/clientes/cliente-admin.controlador.js";
import { registrarRutasClienteAdmin } from "../http/clientes/cliente-admin.rutas.js";

import { ConsultarDisponibilidad } from "../../application/disponibilidad/casos/consultar-disponibilidad.js";
import { FuenteDatosDisponibilidadPrisma } from "../../infrastructure/persistencia/disponibilidad/fuente-datos-disponibilidad-prisma.js";
import { DisponibilidadControlador } from "../http/disponibilidad/disponibilidad.controlador.js";
import { registrarRutasDisponibilidad } from "../http/disponibilidad/disponibilidad.rutas.js";

import { AsegurarCliente } from "../../application/clientes/casos/asegurar-cliente.js";
import { RepositorioClientesPrisma } from "../../infrastructure/persistencia/clientes/repositorio-clientes-prisma.js";

import { AccesoReserva } from "../../application/reservas/casos/acceso-reserva.js";
import { AdministrarCobro } from "../../application/adelantos/casos/administrar-cobro.js";
import { AdelantoAdminControlador } from "../http/adelantos/adelanto-admin.controlador.js";
import { registrarRutasAdelantoDueno, registrarRutasAdelantoEquipo } from "../http/adelantos/adelanto-admin.rutas.js";
import { CobrarAdelanto } from "../../application/adelantos/casos/cobrar-adelanto.js";
import { AdelantosChat } from "../../application/bot-whatsapp/casos/adelantos-chat.js";
import { RepositorioAdelantosPrisma } from "../../infrastructure/persistencia/adelantos/repositorio-adelantos-prisma.js";
import { CancelarReserva, ConfirmarReserva } from "../../application/reservas/casos/cambiar-estado-reserva.js";
import { CrearReserva, type DependenciasCrearReserva } from "../../application/reservas/casos/crear-reserva.js";
import { LeerInvitacion } from "../../application/reservas/casos/leer-invitacion.js";
import { ObtenerContactoReserva } from "../../application/reservas/casos/obtener-contacto-reserva.js";
import { ObtenerReserva } from "../../application/reservas/casos/obtener-reserva.js";
import { VerificadorHorarioDisponibilidad } from "../../infrastructure/adaptadores/verificador-horario-disponibilidad.js";
import { CatalogoReservasPrisma } from "../../infrastructure/persistencia/reservas/catalogo-reservas-prisma.js";
import { ConsultasReservaPrisma } from "../../infrastructure/persistencia/reservas/consultas-reserva-prisma.js";
import { RepositorioReservasPrisma } from "../../infrastructure/persistencia/reservas/repositorio-reservas-prisma.js";
import { NotificadorReservasCola } from "../../infrastructure/mensajeria/notificador-reservas-cola.js";
import { ReservaControlador } from "../http/reservas/reserva.controlador.js";
import { registrarRutasReserva } from "../http/reservas/reserva.rutas.js";

import { GenerarTarjetaReserva } from "../../application/tarjetas/casos/generar-tarjeta-reserva.js";
import { RecordatorioRedes } from "../../application/bot-whatsapp/casos/recordatorio-redes.js";
import { RenderizadorTarjetaRedesSatori } from "../../infrastructure/tarjetas/tarjeta-redes.js";
import { RenderizadorSatori } from "../../infrastructure/tarjetas/renderizador-satori.js";
import { TarjetaControlador } from "../http/tarjetas/tarjeta.controlador.js";
import { registrarRutasTarjeta } from "../http/tarjetas/tarjeta.rutas.js";

import { AtenderMensajeEntrante } from "../../application/bot-whatsapp/casos/atender-mensaje-entrante.js";
import { CatalogoChatCache } from "../../infrastructure/persistencia/bot-whatsapp/catalogo-chat-cache.js";
import { AvisarCancelacionBarberia } from "../../application/bot-whatsapp/casos/avisar-cancelacion-barberia.js";
import { AvisarEquipo } from "../../application/bot-whatsapp/casos/avisar-equipo.js";
import { EnviarRecordatorio } from "../../application/bot-whatsapp/casos/enviar-recordatorio.js";
import { NotificarReservaCreada } from "../../application/bot-whatsapp/casos/notificar-reserva-creada.js";
import type { ConfigMensajeria } from "../../application/bot-whatsapp/puertos/config-mensajeria.js";
import { EnviadorMensajes } from "../../application/bot-whatsapp/casos/enviador-mensajes.js";
import { GeneradorTarjetasAdaptador } from "../../infrastructure/mensajeria/whatsapp/generador-tarjetas-adaptador.js";
import { ReservasClienteAdaptador } from "../../infrastructure/mensajeria/whatsapp/reservas-cliente-adaptador.js";
import { DirectorioBarberiasPrisma } from "../../infrastructure/persistencia/bot-whatsapp/directorio-barberias-prisma.js";
import { RegistroMensajesPrisma } from "../../infrastructure/persistencia/bot-whatsapp/registro-mensajes-prisma.js";
import { ProgramadorAvisosCola } from "../../infrastructure/mensajeria/whatsapp/programador-avisos-cola.js";
import { CanalWhatsappConsola } from "../../infrastructure/mensajeria/whatsapp/canal-whatsapp-consola.js";
import { CanalWhatsappPorBarberia } from "../../infrastructure/mensajeria/whatsapp/canal-whatsapp-por-barberia.js";
import { MediosWhatsapp } from "../../infrastructure/mensajeria/whatsapp/medios-whatsapp.js";
import { dibujarTarjetaSellos } from "../../infrastructure/tarjetas/tarjeta-sellos.js";
import { ConexionesWhatsappPrisma } from "../../infrastructure/persistencia/bot-whatsapp/conexiones-whatsapp-prisma.js";
import { ConversacionesWhatsappPrisma } from "../../infrastructure/persistencia/bot-whatsapp/conversaciones-whatsapp-prisma.js";
import { AdministrarWhatsapp } from "../../application/bot-whatsapp/casos/administrar-whatsapp.js";
import { ConversarWhatsapp } from "../../application/bot-whatsapp/casos/conversar-whatsapp.js";
import { registrarRutasWhatsappAdmin } from "../http/bot-whatsapp/whatsapp-admin.rutas.js";
import { registrarIaAdmin } from "../http/bot-whatsapp/ia-admin.rutas.js";
import { registrarAtencionAdmin } from "../http/bot-whatsapp/atencion-admin.rutas.js";
import { AtencionWhatsapp } from "../../application/bot-whatsapp/casos/atencion-whatsapp.js";
import { BandejaWhatsappPrisma } from "../../infrastructure/persistencia/bot-whatsapp/bandeja-whatsapp-prisma.js";
import { ReprogramarReservaCliente } from "../../application/reservas/casos/reprogramar-reserva-cliente.js";
import { ReasignarReserva } from "../../application/reservas/casos/reasignar-reserva.js";
import { ReubicarCitas } from "../../application/bot-whatsapp/casos/reubicar-citas.js";
import { TraspasarCitas } from "../../application/bot-whatsapp/casos/traspasar-citas.js";
import { TraspasosCitasPrisma } from "../../infrastructure/persistencia/bot-whatsapp/traspasos-citas-prisma.js";
import { PropuestasReubicacionPrisma } from "../../infrastructure/persistencia/bot-whatsapp/propuestas-reubicacion-prisma.js";
import { componerIaWhatsapp } from "./ia-whatsapp.js";
import { componerAltaWhatsapp } from "./alta-whatsapp.js";
import { CifradoTokenWhatsapp } from "../../infrastructure/persistencia/bot-whatsapp/cifrado-token-whatsapp.js";
import { firmaWebhookValida } from "../../infrastructure/mensajeria/whatsapp/firma-webhook.js";
import { WebhookControlador } from "../http/bot-whatsapp/webhook.controlador.js";
import { registrarRutasWhatsapp } from "../http/bot-whatsapp/whatsapp.rutas.js";
import { PortalPrivacidad } from "../../application/privacidad/casos/portal-privacidad.js";
import { AdministrarPrivacidad } from "../../application/privacidad/casos/administrar-privacidad.js";
import { CodigosPrivacidadNode } from "../../infrastructure/seguridad/codigos-privacidad.js";
import { SolicitudesPrivacidadPrisma } from "../../infrastructure/persistencia/privacidad/solicitudes-privacidad-prisma.js";
import { registrarPrivacidadAdmin, registrarPrivacidadPublica } from "../http/privacidad/privacidad.rutas.js";
import { registrarTrabajadoresMensajeria } from "../workers/trabajadores-mensajeria.js";
import { AdministrarAccesoBarbero } from "../../application/sesiones/casos/administrar-acceso-barbero.js";
import { ConsultarAgendaBarbero } from "../../application/reservas/casos/consultar-agenda-barbero.js";
import { registrarRutasAccesoBarbero } from "../http/sesiones/acceso-barbero.rutas.js";
import { registrarRutaAgendaBarbero } from "../http/reservas/agenda-barbero.rutas.js";

import { AdministrarAcuerdos } from "../../application/pagos/casos/administrar-acuerdos.js";
import { RepositorioAcuerdosPrisma } from "../../infrastructure/persistencia/pagos/repositorio-acuerdos-prisma.js";
import { AcuerdoAdminControlador } from "../http/pagos/acuerdo-admin.controlador.js";
import { registrarRutasAcuerdoAdmin } from "../http/pagos/acuerdo-admin.rutas.js";
import { AdministrarCaja } from "../../application/caja/casos/administrar-caja.js";
import { CerrarCita } from "../../application/caja/casos/cerrar-cita.js";
import { RepositorioCajaPrisma } from "../../infrastructure/persistencia/caja/repositorio-caja-prisma.js";
import { RepositorioCobrosPrisma } from "../../infrastructure/persistencia/caja/repositorio-cobros-prisma.js";
import { ConsultasDiaCajaPrisma } from "../../infrastructure/persistencia/caja/consultas-dia-caja-prisma.js";
import { RepositorioCitaRapidaPrisma } from "../../infrastructure/persistencia/caja/repositorio-cita-rapida-prisma.js";
import { RegistrarCitaRapida } from "../../application/caja/casos/registrar-cita-rapida.js";
import { CitaRapidaChat } from "../../application/bot-whatsapp/casos/cita-rapida-chat.js";
import { NotificadorCajaCola } from "../../infrastructure/mensajeria/notificador-caja-cola.js";
import { AvisarCierreCaja } from "../../application/bot-whatsapp/casos/avisar-cierre-caja.js";
import { ResumenesCajaAdaptador } from "../../infrastructure/mensajeria/whatsapp/resumenes-caja-adaptador.js";
import { RegistrarDevolucion } from "../../application/caja/casos/registrar-devolucion.js";
import { RepositorioDevolucionesPrisma } from "../../infrastructure/persistencia/caja/repositorio-devoluciones-prisma.js";
import { DevolucionAdminControlador } from "../http/caja/devolucion-admin.controlador.js";
import { registrarRutasDevolucionAdmin } from "../http/caja/devolucion-admin.rutas.js";
import { LiquidarPagos } from "../../application/pagos/casos/liquidar-pagos.js";
import { ConsultasTrabajoBarberoPrisma } from "../../infrastructure/persistencia/pagos/consultas-trabajo-barbero-prisma.js";
import { RepositorioLiquidacionesPrisma } from "../../infrastructure/persistencia/pagos/repositorio-liquidaciones-prisma.js";
import { PagosAdminControlador } from "../http/pagos/pagos-admin.controlador.js";
import { registrarRutaMisPagos, registrarRutasPagosAdmin } from "../http/pagos/pagos-admin.rutas.js";
import { TarjetaSellos } from "../../application/fidelidad/casos/tarjeta-sellos.js";
import { RepositorioSellosPrisma } from "../../infrastructure/persistencia/fidelidad/repositorio-sellos-prisma.js";
import { NotificadorSellosCola } from "../../infrastructure/mensajeria/notificador-sellos-cola.js";
import { AvisarSello } from "../../application/bot-whatsapp/casos/avisar-sello.js";
import { InvitarRedes } from "../../application/bot-whatsapp/casos/invitar-redes.js";
import { InvitacionesRedesPrisma } from "../../infrastructure/persistencia/bot-whatsapp/invitaciones-redes-prisma.js";
import { TarjetasClientesAdaptador } from "../../infrastructure/mensajeria/whatsapp/tarjetas-clientes-adaptador.js";
import { SellosAdminControlador } from "../http/fidelidad/sellos-admin.controlador.js";
import { registrarRutaTarjetaReserva, registrarRutasSellosCliente } from "../http/fidelidad/sellos-admin.rutas.js";

export interface Infraestructura {
  db: BaseDatos;
  cola: ColaTareas;
  entorno: Entorno;
  logger: Logger;
}

/** Composición de dependencias: el único lugar que conoce las implementaciones concretas. */
export async function registrarModulos(servidor: FastifyInstance, { db, cola, entorno, logger }: Infraestructura): Promise<void> {
  const reloj = new RelojSistema();
  const ids = new GeneradorUuid();
  const firmador = new FirmadorEnlacesJose(entorno.SECRETO_ENLACES);
  const notificadorReservas = new NotificadorReservasCola(cola, logger, () => reloj.ahora());
  const archivos = new AlmacenArchivosDisco(CARPETA_ARCHIVOS_PUBLICOS, entorno.URL_ARCHIVOS);

  // ── barberias ──
  const consultasBarberia = new ConsultasBarberiaPrisma(db);
  const resolverBarberia = new ResolverBarberia(consultasBarberia);
  const obtenerBarberiaPublica = new ObtenerBarberiaPublica(consultasBarberia, archivos);
  const barberiaControlador = new BarberiaControlador(obtenerBarberiaPublica);

  // ── disponibilidad ──
  const consultarDisponibilidad = new ConsultarDisponibilidad(new FuenteDatosDisponibilidadPrisma(db), reloj);
  const disponibilidadControlador = new DisponibilidadControlador(resolverBarberia, consultarDisponibilidad);

  // ── reglas y tarjeta de sellos ── (antes que las reservas: la invitación muestra la tarjeta)
  const auditoria = new RegistroAuditoriaPrisma(db, logger);
  const reglas = new AdministrarReglas({ repositorio: new RepositorioReglasBarberiaPrisma(db), auditoria });
  const tarjetaSellos = new TarjetaSellos({
    sellos: new RepositorioSellosPrisma(db),
    reglas,
    notificador: new NotificadorSellosCola(cola, logger),
    auditoria,
    reloj,
  });

  // ── clientes ──
  const asegurarCliente = new AsegurarCliente(new RepositorioClientesPrisma(db));

  // ── reservas ──
  const repositorioReservas = new RepositorioReservasPrisma(db);
  const consultasReserva = new ConsultasReservaPrisma(db);
  const obtenerReserva = new ObtenerReserva(consultasReserva, archivos);
  const repositorioAdelantos = new RepositorioAdelantosPrisma(db);
  const cobrarAdelanto = new CobrarAdelanto({ adelantos: repositorioAdelantos, reservas: repositorioReservas, cola, ids, reloj,
    alFallarAviso: (error) => logger.warn({ err: error }, "No se pudo enviar un aviso del adelanto") });
  const confirmarReserva = new ConfirmarReserva(repositorioReservas, obtenerReserva, reloj, notificadorReservas).conAdelantos(cobrarAdelanto);
  const cancelarReserva = new CancelarReserva(repositorioReservas, obtenerReserva, reloj, notificadorReservas);
  const dependenciasCrear: DependenciasCrearReserva = {
    catalogo: new CatalogoReservasPrisma(db),
    verificador: new VerificadorHorarioDisponibilidad(consultarDisponibilidad),
    asegurarCliente,
    reservas: repositorioReservas,
    obtenerReserva,
    notificador: notificadorReservas,
    reloj,
    ids,
    adelanto: cobrarAdelanto,
  };
  const crearReserva = new CrearReserva(dependenciasCrear);
  const avisarLlegada = new AvisarLlegada(new RepositorioLlegadasPrisma(db), reloj);
  const reservaControlador = new ReservaControlador({
    resolverBarberia,
    obtener: obtenerReserva,
    crear: crearReserva,
    confirmar: confirmarReserva,
    cancelar: cancelarReserva,
    acceso: new AccesoReserva(firmador),
    leerInvitacion: new LeerInvitacion(firmador),
    avisarLlegada,
    tarjetaSellos,
  });

  // ── tarjetas ──
  const generarTarjeta = new GenerarTarjetaReserva(new RenderizadorSatori());

  // ── mensajeria (WhatsApp) ──
  const cifradoWhatsapp = entorno.WHATSAPP_SIGNUP_CLAVE ? new CifradoTokenWhatsapp(
    Buffer.from(entorno.WHATSAPP_SIGNUP_CLAVE, "hex"),
    entorno.WHATSAPP_SIGNUP_CLAVE_ANTERIOR ? Buffer.from(entorno.WHATSAPP_SIGNUP_CLAVE_ANTERIOR, "hex") : undefined,
  ) : undefined;
  const conexionesWhatsapp = new ConexionesWhatsappPrisma(db, cifradoWhatsapp);
  const altaWhatsapp = componerAltaWhatsapp(entorno, db, conexionesWhatsapp, reloj, cifradoWhatsapp);
  const modoSimuladoLegado = !entorno.WHATSAPP_TOKEN && (entorno.NODE_ENV !== "production" || entorno.PERMITIR_WHATSAPP_SIMULADO);
  const canal = new CanalWhatsappPorBarberia(conexionesWhatsapp, entorno.WHATSAPP_VERSION_API, {
    barberiaId: entorno.WHATSAPP_LEGACY_BARBERIA_ID, token: entorno.WHATSAPP_TOKEN,
    simulado: modoSimuladoLegado ? new CanalWhatsappConsola(logger, resolve("almacenamiento", "whatsapp-simulado")) : null,
  }, (referencia) => process.env[referencia], conexionesWhatsapp.tokenActivo.bind(conexionesWhatsapp),
    conexionesWhatsapp.tokenManual.bind(conexionesWhatsapp), new MediosWhatsapp(archivos));
  const administrarWhatsapp = new AdministrarWhatsapp(conexionesWhatsapp, canal, reloj);
  if (!entorno.WHATSAPP_APP_SECRET && entorno.NODE_ENV === "production") logger.warn("Webhook de WhatsApp deshabilitado sin App Secret");

  const configMensajeria: ConfigMensajeria = {
    urlFrontend: entorno.URL_FRONTEND,
    horasRecordatorio: entorno.RECORDATORIO_HORAS_ANTES,
    plantillas: {
      idioma: entorno.WHATSAPP_IDIOMA_PLANTILLAS,
      confirmacion: entorno.WHATSAPP_PLANTILLA_CONFIRMACION || null,
      recordatorio: entorno.WHATSAPP_PLANTILLA_RECORDATORIO || null,
      cancelacion: entorno.WHATSAPP_PLANTILLA_CANCELACION || null,
      equipo: entorno.WHATSAPP_PLANTILLA_EQUIPO || null,
      cierreCaja: entorno.WHATSAPP_PLANTILLA_CIERRE_CAJA || null,
      sellos: entorno.WHATSAPP_PLANTILLA_SELLOS || null,
      redes: entorno.WHATSAPP_PLANTILLA_REDES || null,
    },
  };
  const directorio = new DirectorioBarberiasPrisma(db, conexionesWhatsapp,
    (barberiaId) => modoSimuladoLegado || (!!entorno.WHATSAPP_TOKEN && barberiaId === entorno.WHATSAPP_LEGACY_BARBERIA_ID));
  const registroMensajes = new RegistroMensajesPrisma(db);
  const mediaServicios = new RepositorioMediaServicioPrisma(db);
  const enviador = new EnviadorMensajes(canal, registroMensajes);
  const atencionWhatsapp = new AtencionWhatsapp(new BandejaWhatsappPrisma(db), directorio, registroMensajes, canal, reloj, {
    cola, enlace: async (barberia, telefono) => enlaceReserva(configMensajeria.urlFrontend, barberia.slug,
      await firmador.firmarInvitacion({ barberiaId: barberia.id, telefono, nombre: null })) });
  const obtenerContacto = new ObtenerContactoReserva(consultasReserva);
  const programadorAvisos = new ProgramadorAvisosCola(cola);
  const reprogramarReserva = new ReprogramarReservaCliente({
    reservas: repositorioReservas, contacto: obtenerContacto, catalogo: dependenciasCrear.catalogo,
    verificador: dependenciasCrear.verificador, reloj,
  });
  const reservasCliente = new ReservasClienteAdaptador({
    obtener: obtenerReserva,
    obtenerContacto,
    confirmar: confirmarReserva,
    cancelar: cancelarReserva,
  });
  const ia = componerIaWhatsapp(entorno, db, reloj);
  const conversacionesWhatsapp = new ConversacionesWhatsappPrisma(db);
  const depurarMemoria = () => { void conversacionesWhatsapp.depurar(reloj.ahora()).catch(() => logger.warn("No se pudo depurar contexto de WhatsApp")); };
  const depuracionMemoria = setInterval(depurarMemoria, 60_000).unref();
  servidor.addHook("onReady", async () => { depurarMemoria(); });
  servidor.addHook("onClose", async () => { clearInterval(depuracionMemoria); });
  const guionBot = new GuionBotPrisma(db, new TarjetasClientesAdaptador(tarjetaSellos));
  const avisosGuion = new AvisosGuion({ directorio, registro: registroMensajes, enviador, reloj, config: configMensajeria });
  const adelantosChat = new AdelantosChat({
    cobro: cobrarAdelanto, adelantos: repositorioAdelantos, directorio, avisos: avisosGuion, enviador, registro: registroMensajes,
    fotos: { canal, archivos, optimizador: new OptimizadorImagenesSharp() }, ids, reloj,
    citaPagada: (barberiaId, reservaId) => notificadorReservas.adelantoVerificado({ barberiaId, reservaId }),
  });
  cobrarAdelanto.conNotificador(adelantosChat);
  const agendaEquipo = new AgendaEquipoPrisma(db);
  const consultasEquipo = new ConsultasEquipo({ repo: new ConsultasEquipoPrisma(db), directorio, registro: registroMensajes, enviador,
    avisos: avisosGuion, fichas: guionBot, atencion: atencionWhatsapp, cola, reloj,
    enlaceReserva: async (barberia, telefono, nombre) => enlaceReserva(configMensajeria.urlFrontend, barberia.slug,
      await firmador.firmarInvitacion({ barberiaId: barberia.id, telefono, nombre })) });
  const invitacionesRedes = new InvitacionesRedesPrisma(db);
  const tarjetaRedes = new RenderizadorTarjetaRedesSatori();
  const recordatorioRedes = new RecordatorioRedes({
    barberias: () => agendaEquipo.barberiasConWhatsapp(), directorio, fichas: guionBot, clientes: invitacionesRedes,
    invitaciones: invitacionesRedes, enviador, tarjeta: tarjetaRedes, cola, reloj, config: configMensajeria,
  });
  const equipoGuion = new EquipoGuion({ agenda: agendaEquipo, directorio, reservas: reservasCliente, avisos: avisosGuion, datos: guionBot, cola, reloj,
    urlPanel: entorno.URL_PANEL_ADMIN });
  // Las acciones usan casos de uso compuestos más abajo; solo se llaman al llegar un mensaje.
  const accionesAgendaEquipo = {
    llego: async (barberiaId: string, reservaId: string) => { await avisarLlegada.ejecutar(barberiaId, reservaId, "llego"); },
    noAsistio: async (barberiaId: string, reservaId: string) => {
      await administrarAgenda.cambiarDesdeWhatsapp(barberiaId, reservaId, "no-asistio", { rol: "barbero" });
    },
    bloquear: async (barberiaId: string, barberoId: string, inicio: Date, fin: Date) => {
      await administrarHorarios.crearBloqueo(null, barberiaId, barberoId, { inicio, fin, motivo: "Bloqueado por WhatsApp" });
    },
  };
  const reasignarReserva = new ReasignarReserva({ reservas: repositorioReservas, catalogo: dependenciasCrear.catalogo,
    verificador: dependenciasCrear.verificador, auditoria, reloj });
  /** Tras mover una cita (otra hora u otro barbero), su recordatorio y la pregunta de llegada siguen a la nueva hora. */
  const reprogramarAvisos = async (barberiaId: string, reservaId: string, inicio: Date) => {
    await equipoGuion.programarLlegada(barberiaId, reservaId).catch(() => logger.warn("No se pudo programar la pregunta de llegada"));
    const cuando = new Date(inicio.getTime() - configMensajeria.horasRecordatorio * 3_600_000);
    if (cuando > reloj.ahora()) {
      await programadorAvisos.programarRecordatorio({ barberiaId, reservaId, inicio }, cuando)
        .catch(() => logger.warn("No se pudo programar el recordatorio de una cita movida"));
    }
  };
  const reubicarCitas = new ReubicarCitas({
    agenda: agendaEquipo, propuestas: new PropuestasReubicacionPrisma(db), registro: registroMensajes, enviador, directorio,
    avisos: avisosGuion, cola, reloj, reservas: reservasCliente, bloquear: accionesAgendaEquipo.bloquear,
    libre: (barberiaId, barberoId, servicioId, inicio, zonaHoraria) =>
      dependenciasCrear.verificador.estaDisponible({ barberiaId, barberoId, servicioId, inicio, zonaHoraria }),
    huecos: async (barberia, servicioId, excluirBarberoId, desde) => {
      // Próximos 3 días desde la cita, con los demás barberos que hacen el servicio.
      const otros = (await agendaEquipo.barberosActivos(barberia.id)).filter((b) => b.id !== excluirBarberoId && b.servicioIds.includes(servicioId));
      const ahora = reloj.ahora();
      const dias = [0, 1, 2].map((n) => sumarDias(desde, n));
      const libres = await Promise.all(otros.flatMap((b) => dias.map(async (fecha) => {
        const { horarios } = await consultarDisponibilidad.ejecutar({ barberiaId: barberia.id, barberoId: b.id, servicioId, fecha }).catch(() => ({ horarios: [] }));
        return horarios.filter((h) => h.disponible).map((h) => ({ barberoId: b.id, nombre: b.nombre, inicio: new Date(h.inicio) }));
      })));
      return libres.flat().filter((h) => h.inicio > ahora).sort((a, b) => +a.inicio - +b.inicio);
    },
    reasignar: async (datos) => {
      await reasignarReserva.ejecutar({ ...datos, origen: "whatsapp-cliente" });
      await reprogramarAvisos(datos.barberiaId, datos.reservaId, datos.inicio);
    },
    enlaceReserva: async (barberia, telefono) => enlaceReserva(configMensajeria.urlFrontend, barberia.slug,
      await firmador.firmarInvitacion({ barberiaId: barberia.id, telefono, nombre: null })),
  });
  const traspasarCitas = new TraspasarCitas({
    agenda: agendaEquipo, traspasos: new TraspasosCitasPrisma(db), reubicar: reubicarCitas, bloquear: accionesAgendaEquipo.bloquear,
    directorio, avisos: avisosGuion, cola, reloj,
    libre: (barberiaId, barberoId, servicioId, inicio, zonaHoraria) =>
      dependenciasCrear.verificador.estaDisponible({ barberiaId, barberoId, servicioId, inicio, zonaHoraria }),
  });
  const dependenciasConversar = {
    conversaciones: conversacionesWhatsapp, catalogo: new CatalogoChatCache(obtenerBarberiaPublica), disponibilidad: consultarDisponibilidad,
    horizonteAgenda: entorno.WHATSAPP_HORIZONTE_AGENDA_DIAS, medicion: ia.medicion,
    crear: crearReserva, reservas: reservasCliente, reloj, listar: consultasReserva.listarVigentesDelCliente.bind(consultasReserva),
    interpretador: ia.byok, guion: guionBot,
  };
  const conversar = new ConversarWhatsapp({
    ...dependenciasConversar,
    proteccion: ia.proteccion,
    reprogramar: async (datos) => {
      await reprogramarReserva.ejecutar(datos);
      await reprogramarAvisos(datos.barberiaId, datos.reservaId, datos.inicio);
    },
  });
  const baseLocal = ["localhost", "127.0.0.1", "[::1]"].includes(new URL(entorno.DATABASE_URL).hostname);
  const sinAvisos = {
    reservaCreada: async () => {}, reservaConfirmada: async () => {},
    reservaCanceladaPorCliente: async () => {}, reservaCanceladaPorBarberia: async () => {},
  };
  const cancelarSimulada = new CancelarReserva(repositorioReservas, obtenerReserva, reloj, sinAvisos);
  const confirmarSimulada = new ConfirmarReserva(repositorioReservas, obtenerReserva, reloj, sinAvisos);
  const simulador = entorno.NODE_ENV === "development" && baseLocal ? new ConversarWhatsapp({
    ...dependenciasConversar,
    interpretador: ia.interpretador,
    crear: new CrearReserva({ ...dependenciasCrear, notificador: sinAvisos, adelanto: undefined }),
    reservas: {
      obtener: reservasCliente.obtener.bind(reservasCliente),
      confirmar: async (barberiaId, reservaId) => {
        await confirmarSimulada.ejecutar(barberiaId, reservaId);
      },
      cancelar: async (barberiaId, reservaId) => {
        await cancelarSimulada.ejecutar(barberiaId, reservaId);
      },
    },
  }) : null;

  const appSecret = entorno.WHATSAPP_APP_SECRET;
  const webhookControlador = new WebhookControlador(
    new AtenderMensajeEntrante({ directorio, registro: registroMensajes, reservas: reservasCliente, firmador, enviador, config: configMensajeria, conversar,
      redes: recordatorioRedes,
      tarjetaSellos: tarjetaSellos.porTelefono.bind(tarjetaSellos),
      imagenSellos: dibujarTarjetaSellos,
      ultimasVisitas: consultasReserva.ultimasVisitasDelCliente.bind(consultasReserva),
      agendaEquipo: async (barberia, telefono, fecha, deBarbero) => {
        const [propios, telefonoDueno] = await Promise.all([
          db.barbero.findMany({ where: { barberiaId: barberia.id, activo: true, whatsapp: telefono }, take: 2, select: { id: true } }),
          directorio.telefonoDueno(barberia.id),
        ]);
        // Un alcance explícito (incluso null, toda la barbería) requiere el número del dueño.
        const vistaDueno = deBarbero !== undefined || !propios.length;
        const funciones = barberia.ajustesWhatsapp?.funciones;
        if (vistaDueno ? telefonoDueno !== telefono || funciones?.avisarDueno === false
          : propios.length !== 1 || funciones?.avisarBarbero === false) return null;
        const barberoId = vistaDueno ? deBarbero ?? undefined : propios[0]!.id;
        const zona = barberia.zonaHoraria;
        const dia = fecha ?? fechaLocal(reloj.ahora(), zona);
        const citas = await consultasAgenda.listar({ barberiaId: barberia.id, barberoId,
          desde: instanteDesdeHoraLocal(dia, 0, zona), hasta: instanteDesdeHoraLocal(sumarDias(dia, 1), 0, zona) });
        return citas.filter((c) => c.estado === "PENDIENTE" || c.estado === "CONFIRMADA")
          .map((c) => ({ inicio: c.inicio, servicio: c.servicio.nombre, barbero: c.barbero.nombre, cliente: c.cliente?.nombre ?? null }));
      },
      horasLibres: async (barberia, barberoId, fecha) => {
        // Las horas se calculan con el servicio más corto que hace el barbero: es cuando todavía le cabe algo.
        const servicio = await db.servicio.findFirst({ where: { barberiaId: barberia.id, activo: true, barberos: { some: { barberoId } } },
          orderBy: { duracionMin: "asc" }, select: { id: true } });
        if (!servicio) return [];
        const { horarios } = await consultarDisponibilidad.ejecutar({ barberiaId: barberia.id, barberoId, servicioId: servicio.id, fecha });
        return horarios.filter((h) => h.disponible).map((h) => h.hora);
      },
      transcribir: (clave, operacion, audioId, vigente) => ia.transcribir(clave, operacion,
        () => canal.descargarNotaVoz(clave.barberiaId, clave.phoneNumberId, audioId), async () => {
          const actual = await directorio.porPhoneNumberId(clave.phoneNumberId);
          return actual?.id === clave.barberiaId && actual.ajustesWhatsapp?.transcribirVoz === true &&
            !!actual.ajustesWhatsapp.chatbot && actual.ajustesWhatsapp.botHabilitado !== false &&
            actual.ajustesWhatsapp.modalidad !== "manual" && !actual.ajustesWhatsapp.atencionHumana && await vigente();
        }),
      fotoServicio: async (barberiaId, servicioId) => {
        const media = await mediaServicios.obtener(barberiaId, servicioId);
        const clave = media?.tipo === "foto" ? media.clave : media?.portada;
        return clave ? { clave } : undefined;
      },
      // Se declara más abajo; solo se usa al llegar un mensaje, con todo ya compuesto.
      equipo: { cambiar: async (barberiaId, reservaId, accion, quien) => { await administrarAgenda.cambiarDesdeWhatsapp(barberiaId, reservaId, accion, quien); } },
      consultas: consultasEquipo,
      reubicar: reubicarCitas,
      traspasar: traspasarCitas,
      adelantos: adelantosChat,
      // El caso se compone más abajo (pagos y caja); solo se usa al llegar un mensaje.
      citaRapida: new CitaRapidaChat({
        casos: {
          opciones: (barberiaId) => repositorioCitaRapida.opciones(barberiaId),
          registrar: async (barberiaId, datos) => {
            // Queda a nombre de la cuenta del dueño en el panel (auditoría y «registrado por»).
            const dueno = await db.administrador.findFirst({ where: { barberiaId, rol: "DUENO", activo: true }, orderBy: { creadoEn: "asc" }, select: { id: true } });
            if (!dueno) throw new ErrorNoAutorizado("Primero crea la cuenta del dueño en el panel");
            return registrarCitaRapida.ejecutar({ administradorId: dueno.id, ip: null, rol: "DUENO" }, barberiaId, datos);
          },
        },
        directorio, registro: registroMensajes, ids,
      }),
       atencion: atencionWhatsapp, proteccion: { control: ia.proteccion, reloj }, medicion: ia.medicion,
       guion: { avisos: avisosGuion, datos: guionBot, fotos: { canal, archivos, optimizador: new OptimizadorImagenesSharp() },
         agenda: { consultas: agendaEquipo, acciones: accionesAgendaEquipo, equipo: equipoGuion } } }),
    {
      tokenVerificacion: entorno.WHATSAPP_TOKEN_VERIFICACION,
      verificarFirma: appSecret ? (crudo, cabecera) => firmaWebhookValida(crudo, cabecera, appSecret) : entorno.NODE_ENV === "production" ? () => false : null,
      appId: entorno.WHATSAPP_SIGNUP_APP_ID,
      revocarCuenta: (cuenta, fecha) => conexionesWhatsapp.revocarCuentaMeta(cuenta, fecha),
      atencion: atencionWhatsapp,
       sincronizacion: altaWhatsapp.sincronizacion,
       medicion: ia.medicion,
      cicloCoexistencia: (cuenta, fecha, evento) => conexionesWhatsapp.cicloCoexistencia(cuenta, fecha, evento,
        altaWhatsapp.servicio?.comprobar.bind(altaWhatsapp.servicio)),
    },
  );

  // ── pagos y caja ── (antes que los trabajadores: el aviso de cierre lee la caja)
  const repositorioAcuerdos = new RepositorioAcuerdosPrisma(db);
  const repositorioCaja = new RepositorioCajaPrisma(db);
  const repositorioCobros = new RepositorioCobrosPrisma(db);
  const administrarCaja = new AdministrarCaja({
    caja: repositorioCaja,
    cobros: repositorioCobros,
    dia: new ConsultasDiaCajaPrisma(db),
    notificador: new NotificadorCajaCola(cola, logger),
    auditoria,
    reloj,
  });
  const repositorioCitaRapida = new RepositorioCitaRapidaPrisma(db);
  const registrarCitaRapida = new RegistrarCitaRapida({
    repositorio: repositorioCitaRapida, cobros: repositorioCobros, caja: repositorioCaja, acuerdos: repositorioAcuerdos, reglas, ids, auditoria, reloj,
  });
  const cajaAdminControlador = new CajaAdminControlador({
    caja: administrarCaja,
    citaRapida: registrarCitaRapida,
    cerrarCita: new CerrarCita({
      reservas: repositorioReservas,
      cobros: repositorioCobros,
      caja: repositorioCaja,
      acuerdos: repositorioAcuerdos,
      reglas,
      tarjeta: tarjetaSellos,
      auditoria,
      reloj,
      adelantos: repositorioAdelantos,
    }),
  });
  const acuerdoAdminControlador = new AcuerdoAdminControlador(
    new AdministrarAcuerdos({ repositorio: repositorioAcuerdos, reglas, auditoria, reloj }),
  );
  const devolucionAdminControlador = new DevolucionAdminControlador(
    new RegistrarDevolucion({
      devoluciones: new RepositorioDevolucionesPrisma(db),
      caja: administrarCaja,
      reglas,
      monedaDe: async (id) => (await repositorioCaja.barberia(id))?.moneda ?? null,
      auditoria,
      reloj,
    }),
  );
  const adelantoAdminControlador = new AdelantoAdminControlador(new AdministrarCobro({
    adelantos: repositorioAdelantos, cobro: cobrarAdelanto, archivos, optimizador: new OptimizadorImagenesSharp(), ids, auditoria, reloj,
    barberia: (id) => db.barberia.findUnique({ where: { id }, select: { zonaHoraria: true } }),
  }));
  const pagosAdminControlador = new PagosAdminControlador(
    new LiquidarPagos({ repositorio: new RepositorioLiquidacionesPrisma(db), reglas, auditoria, reloj, trabajo: new ConsultasTrabajoBarberoPrisma(db) }),
  );

  await registrarTrabajadoresMensajeria(
    cola,
    {
      notificar: new NotificarReservaCreada({
        directorio,
        reservas: reservasCliente,
        registro: registroMensajes,
        tarjetas: new GeneradorTarjetasAdaptador(generarTarjeta),
         programador: programadorAvisos,
        enviador,
        reloj,
        config: configMensajeria,
        adelanto: adelantosChat,
      }),
      recordar: new EnviarRecordatorio({ directorio, reservas: reservasCliente, registro: registroMensajes, enviador, reloj, config: configMensajeria }),
      avisarCancelacion: new AvisarCancelacionBarberia({
        directorio,
        reservas: reservasCliente,
        registro: registroMensajes,
        firmador,
        enviador,
        reloj,
        config: configMensajeria,
      }),
      avisarEquipo: new AvisarEquipo({ directorio, reservas: reservasCliente, registro: registroMensajes, enviador, reloj, config: configMensajeria }),
      avisarCierreCaja: new AvisarCierreCaja({
        directorio,
        resumenes: new ResumenesCajaAdaptador(administrarCaja),
        registro: registroMensajes,
        enviador,
        reloj,
        config: configMensajeria,
      }),
      avisarSello: new AvisarSello({
        directorio,
        tarjetas: new TarjetasClientesAdaptador(tarjetaSellos),
        registro: registroMensajes,
        enviador,
        reloj,
        config: configMensajeria,
        dibujar: dibujarTarjetaSellos,
        enlaceReserva: async (barberia, telefono, nombre) => enlaceReserva(configMensajeria.urlFrontend, barberia.slug,
          await firmador.firmarInvitacion({ barberiaId: barberia.id, telefono, nombre })),
      }),
      invitarRedes: new InvitarRedes({
        directorio, reservas: reservasCliente, fichas: guionBot, invitaciones: invitacionesRedes,
        registro: registroMensajes, enviador, reloj, redactor: ia.byok,
        tarjeta: tarjetaRedes, urlFrontend: configMensajeria.urlFrontend,
      }),
      recordatorioRedes,
      equipoGuion,
      consultasEquipo,
      reubicacion: { vencer: async (datos) => reubicarCitas.vencer(datos, await directorio.porId(datos.barberiaId)) },
      traspasos: { vencer: async (datos) => traspasarCitas.vencer(datos, await directorio.porId(datos.barberiaId)) },
      adelantos: { vencer: (datos) => cobrarAdelanto.vencer(datos) },
      atencion: atencionWhatsapp,
    },
    logger,
  );
  // El resumen del día sale a las 08:00 de cada barbería: se revisa cada 10 minutos y la cola evita duplicados.
  const revisarResumenes = () => {
    void equipoGuion.revisarResumenes().catch((error: unknown) => logger.warn({ err: error }, "No se pudo revisar el resumen del día"));
    void recordatorioRedes.revisar().catch((error: unknown) => logger.warn({ err: error }, "No se pudo revisar el recordatorio de redes"));
  };
  const intervaloResumenes = setInterval(revisarResumenes, 10 * 60_000).unref();
  servidor.addHook("onReady", async () => { revisarResumenes(); });
  servidor.addHook("onClose", async () => { clearInterval(intervaloResumenes); });

  const administrarGuion = new AdministrarGuion({
    guion: guionBot, fichas: guionBot, noEntendidas: guionBot, datos: guionBot,
    catalogo: async (barberiaId) => {
      const fila = await db.barberia.findUnique({ where: { id: barberiaId }, select: { slug: true } });
      return fila ? obtenerBarberiaPublica.ejecutar(fila.slug) : null;
    },
    ajustes: async (barberiaId) => (await conexionesWhatsapp.porBarberia(barberiaId))?.ajustes ?? null,
    disponibilidad: consultarDisponibilidad, archivos, auditoria, reloj, urlFrontend: configMensajeria.urlFrontend,
  });

  // ── panel de administración ──
  const administradores = new RepositorioAdministradoresPrisma(db);
  const sesiones = new RepositorioSesionesPrisma(db);
  const hasheador = new HasheadorScrypt();
  const crearAdministrador = new CrearAdministrador({ administradores, hasheador, auditoria });
  const accesoBarbero = new AdministrarAccesoBarbero({ accesos: administradores, crearAdministrador, hasheador, auditoria });
  const tokens = new GeneradorTokensCripto();
  const validarSesion = new ValidarSesion({ administradores, sesiones, tokens, reloj });
  const sesionControlador = new SesionControlador(
    {
      iniciar: new IniciarSesion({
        administradores,
        sesiones,
        hasheador,
        tokens,
        limitador: new LimitadorIntentosMemoria(reloj, INTENTOS_FALLIDOS_MAXIMOS, BLOQUEO_INTENTOS_MS),
        auditoria,
        reloj,
      }),
      cerrar: new CerrarSesion(sesiones, auditoria),
      cambiarContrasena: new CambiarContrasena({ administradores, sesiones, hasheador, auditoria }),
    },
    { segura: entorno.NODE_ENV === "production" },
  );
  const usuarioAdminControlador = new UsuarioAdminControlador(
    new AdministrarUsuarios({ administradores, crear: crearAdministrador, accesoBarbero, auditoria }),
  );
  const reglasAdminControlador = new ReglasAdminControlador(reglas);
  const duenoAdminControlador = new DuenoAdminControlador(
    new AdministrarDuenos({ administradores, sesiones, crear: crearAdministrador, auditoria }),
  );
  const fotosBarbero = new RepositorioFotosBarberoPrisma(db);
  const repositorioBarberiasAdmin = new RepositorioBarberiasAdminPrisma(db);
  const barberiaAdminControlador = new BarberiaAdminControlador(
    new AdministrarBarberias({ repositorio: repositorioBarberiasAdmin, auditoria, reloj, archivos, urlFrontend: entorno.URL_FRONTEND }),
    new FotoEntrada({ repositorio: repositorioBarberiasAdmin, optimizador: new OptimizadorImagenesSharp(), archivos, ids, auditoria }),
  );
  const servicioAdminControlador = new ServicioAdminControlador(
    new AdministrarServicios(new RepositorioServiciosAdminPrisma(db), auditoria, archivos, reglas),
    new MediaServicio({
      repositorio: mediaServicios,
      optimizador: new OptimizadorImagenesSharp(),
      video: new ProcesadorVideoFfmpeg(),
      archivos,
      ids,
      auditoria,
    }),
  );
  const barberoAdminControlador = new BarberoAdminControlador({
    barberos: new AdministrarBarberos({ repositorio: new RepositorioBarberosAdminPrisma(db), archivos, auditoria, reloj, reglas }),
    actualizarFoto: new ActualizarFotoBarbero({ fotos: fotosBarbero, optimizador: new OptimizadorImagenesSharp(), archivos, ids, auditoria }),
    eliminarFoto: new EliminarFotoBarbero({ fotos: fotosBarbero, archivos, auditoria }),
    trabajos: new TrabajosBarbero({ repositorio: new RepositorioTrabajosBarberoPrisma(db), optimizador: new OptimizadorImagenesSharp(), archivos, ids, auditoria }),
  });
  const administrarHorarios = new AdministrarHorarios({ repositorio: new RepositorioHorariosAdminPrisma(db), auditoria, reloj });
  const horarioAdminControlador = new HorarioAdminControlador(administrarHorarios);
  const auditoriaControlador = new AuditoriaControlador(new ListarAuditoria(new ConsultasAuditoriaPrisma(db)));
  const consultasAgenda = new ConsultasAgendaPrisma(db);
  const agendaBarbero = new ConsultarAgendaBarbero(consultasAgenda, reloj);
  const administrarAgenda = new AdministrarAgenda({ consultas: consultasAgenda, reservas: repositorioReservas, auditoria, notificador: notificadorReservas, reloj, permisos: reglas });
  const agendaAdminControlador = new AgendaAdminControlador(administrarAgenda);
  const clienteAdminControlador = new ClienteAdminControlador(new AdministrarClientes(new ConsultasClientesAdminPrisma(db), reloj, tarjetaSellos));
  const sellosAdminControlador = new SellosAdminControlador(tarjetaSellos);
  const solicitudesPrivacidad = new SolicitudesPrivacidadPrisma(db);
  const portalPrivacidad = new PortalPrivacidad(solicitudesPrivacidad, new CodigosPrivacidadNode(entorno.SECRETO_ENLACES), reloj);
  const administrarPrivacidad = new AdministrarPrivacidad(solicitudesPrivacidad, reloj);

  // Solo se publica la carpeta si la URL es local; con un CDN/S3 la sirve el proveedor.
  if (entorno.URL_ARCHIVOS.startsWith("/")) await registrarArchivosPublicos(servidor, CARPETA_ARCHIVOS_PUBLICOS, entorno.URL_ARCHIVOS);

  await servidor.register(
    async (api) => {
      registrarRutasBarberia(api, barberiaControlador);
      registrarRutasDisponibilidad(api, disponibilidadControlador);
      registrarRutasReserva(api, reservaControlador);
      await api.register(async (privacidad) => registrarPrivacidadPublica(privacidad, portalPrivacidad, entorno.URL_FRONTEND));
      if (entorno.NODE_ENV !== "production") registrarRutasTarjeta(api, new TarjetaControlador(generarTarjeta));
      // Plugin aparte: su lector de JSON (que guarda los bytes para la firma) no afecta a las demás rutas.
      await api.register(async (webhook) => registrarRutasWhatsapp(webhook, webhookControlador));

      // Panel: /api/admin/...
      await api.register(
        async (admin) => {
          await admin.register(fastifyCookie);
          admin.addHook("onRequest", exigirCabeceraPanel);
          registrarRutaInicioSesion(admin, sesionControlador);

          await admin.register(async (conSesion) => {
            conSesion.addHook("onRequest", requerirSesion(validarSesion));
            conSesion.addHook("onRequest", requerirRol(ROLES));
             registrarRutasSesion(conSesion, sesionControlador);
             registrarRutaAgendaBarbero(conSesion, agendaBarbero);
            registrarRutaMisPagos(conSesion, pagosAdminControlador);
            registrarRutaMiBarberia(conSesion, barberiaAdminControlador);

            await conSesion.register(async (superadmin) => {
              superadmin.addHook("onRequest", requerirRol(["SUPERADMIN"]));
              registrarRutasBarberiaAdmin(superadmin, barberiaAdminControlador);
              registrarRutasAuditoria(superadmin, auditoriaControlador);
              await superadmin.register(async (privacidad) => registrarPrivacidadAdmin(privacidad, administrarPrivacidad, entorno.URL_PANEL_ADMIN));
              registrarRutasDuenoAdmin(superadmin, duenoAdminControlador);
              registrarRutasUsuarioAdmin(superadmin, usuarioAdminControlador);
               registrarRutaGuardarReglas(superadmin, reglasAdminControlador);
               registrarRutasWhatsappAdmin(superadmin, {
                 administrar: administrarWhatsapp, simulador,
                 alta: { ...altaWhatsapp, tokenActivo: conexionesWhatsapp.tokenActivo.bind(conexionesWhatsapp) }, auditoria,
                 consultarIa: ia.consultar,
                 slugBarberia: async (id) => (await db.barberia.findUnique({ where: { id }, select: { slug: true } }))?.slug ?? null,
               });
                registrarRutasGuionBot(superadmin, administrarGuion, new URL(entorno.URL_PANEL_ADMIN).origin);
                registrarIaAdmin(superadmin, ia.byok, new URL(entorno.URL_PANEL_ADMIN).origin, ia.resumen, directorio, dependenciasConversar.conversaciones);
            });

            // SUPERADMIN o el equipo de esa barbería que atiende la caja (dueño y cajero).
            await conSesion.register(async (equipo) => {
              equipo.addHook("onRequest", requerirEquipoBarberia(["DUENO", "CAJERO"]));
              registrarRutaVerBarberia(equipo, barberiaAdminControlador);
              registrarRutaLeerReglas(equipo, reglasAdminControlador);
              registrarRutasAgendaAdmin(equipo, agendaAdminControlador);
              registrarRutaListarBarberos(equipo, barberoAdminControlador);
              registrarRutasCajaAdmin(equipo, cajaAdminControlador);
              registrarRutasDevolucionAdmin(equipo, devolucionAdminControlador);
               registrarRutaTarjetaReserva(equipo, sellosAdminControlador);
               registrarAtencionAdmin(equipo, atencionWhatsapp, new URL(entorno.URL_PANEL_ADMIN).origin, auditoria);
              registrarRutasAdelantoEquipo(equipo, adelantoAdminControlador);
            });

            // SUPERADMIN o el dueño de esa barbería.
            await conSesion.register(async (barberia) => {
              barberia.addHook("onRequest", requerirBarberiaPropia);
              await barberia.register(fastifyMultipart, { limits: { fileSize: Math.max(BYTES_MAX_FOTO_ORIGINAL, BYTES_MAX_VIDEO_SERVICIO), files: 1, fields: 5 } });
              registrarRutasBarberiaPropia(barberia, barberiaAdminControlador);
              registrarRutasServicioAdmin(barberia, servicioAdminControlador);
               registrarRutasBarberoAdmin(barberia, barberoAdminControlador);
               registrarRutasAccesoBarbero(barberia, accesoBarbero);
              registrarRutasHorarioAdmin(barberia, horarioAdminControlador);
              registrarRutasClienteAdmin(barberia, clienteAdminControlador);
              registrarRutasSellosCliente(barberia, sellosAdminControlador);
              registrarRutasAcuerdoAdmin(barberia, acuerdoAdminControlador);
              registrarRutasPagosAdmin(barberia, pagosAdminControlador);
              registrarRutasAdelantoDueno(barberia, adelantoAdminControlador);
              registrarRutasFichaBot(barberia, administrarGuion, new URL(entorno.URL_PANEL_ADMIN).origin, recordatorioRedes);
            });
          });
        },
        { prefix: "/admin" },
      );
    },
    { prefix: "/api" },
  );
}
