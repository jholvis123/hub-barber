import { resolve } from "node:path";
import fastifyCookie from "@fastify/cookie";
import fastifyMultipart from "@fastify/multipart";
import type { FastifyInstance } from "fastify";
import type { Logger } from "pino";
import type { ColaTareas } from "../compartido/contratos/cola-tareas.js";
import type { BaseDatos } from "../compartido/infra/base-datos/prisma.js";
import type { Entorno } from "../compartido/infra/entorno.js";
import { AlmacenArchivosDisco } from "../compartido/infra/almacen-archivos-disco.js";
import { CARPETA_ARCHIVOS_PUBLICOS } from "../compartido/infra/carpetas.js";
import { RegistroAuditoriaPrisma } from "../compartido/infra/registro-auditoria-prisma.js";
import { GeneradorUuid } from "../compartido/infra/generador-uuid.js";
import { registrarArchivosPublicos } from "../compartido/http/archivos-publicos.js";
import { RelojSistema } from "../compartido/infra/reloj-sistema.js";
import { FirmadorEnlacesJose } from "../compartido/infra/firmador-enlaces-jose.js";

import { AdministrarBarberias } from "../modulos/barberias/casos/administrar-barberias.js";
import { RepositorioBarberiasAdminPrisma } from "../modulos/barberias/infra/repositorio-barberias-admin-prisma.js";
import { BarberiaAdminControlador } from "../modulos/barberias/entrada/barberia-admin.controlador.js";
import { FotoEntrada } from "../modulos/barberias/casos/foto-entrada.js";
import { AvisarLlegada } from "../modulos/reservas/casos/avisar-llegada.js";
import { RepositorioLlegadasPrisma } from "../modulos/reservas/infra/repositorio-llegadas-prisma.js";
import { registrarRutasBarberiaAdmin, registrarRutasBarberiaPropia } from "../modulos/barberias/entrada/barberia-admin.rutas.js";
import { ObtenerBarberiaPublica } from "../modulos/barberias/casos/obtener-barberia-publica.js";
import { ResolverBarberia } from "../modulos/barberias/casos/resolver-barberia.js";
import { ConsultasBarberiaPrisma } from "../modulos/barberias/infra/consultas-barberia-prisma.js";
import { BarberiaControlador } from "../modulos/barberias/entrada/barberia.controlador.js";
import { registrarRutasBarberia } from "../modulos/barberias/entrada/barberia.rutas.js";

import { ActualizarFotoBarbero } from "../modulos/barberos/casos/actualizar-foto-barbero.js";
import { AdministrarBarberos } from "../modulos/barberos/casos/administrar-barberos.js";
import { EliminarFotoBarbero } from "../modulos/barberos/casos/eliminar-foto-barbero.js";
import { BYTES_MAX_FOTO_ORIGINAL } from "../modulos/barberos/reglas/tipo-foto.js";
import { OptimizadorImagenesSharp } from "../modulos/barberos/infra/optimizador-imagenes-sharp.js";
import { RepositorioBarberosAdminPrisma } from "../modulos/barberos/infra/repositorio-barberos-admin-prisma.js";
import { RepositorioFotosBarberoPrisma } from "../modulos/barberos/infra/repositorio-fotos-barbero-prisma.js";
import { BarberoAdminControlador } from "../modulos/barberos/entrada/barbero-admin.controlador.js";
import { registrarRutasBarberoAdmin } from "../modulos/barberos/entrada/barbero-admin.rutas.js";

import { AdministrarServicios } from "../modulos/servicios/casos/administrar-servicios.js";
import { RepositorioServiciosAdminPrisma } from "../modulos/servicios/infra/repositorio-servicios-admin-prisma.js";
import { MediaServicio } from "../modulos/servicios/casos/media-servicio.js";
import { ProcesadorVideoFfmpeg } from "../modulos/servicios/infra/procesador-video-ffmpeg.js";
import { RepositorioMediaServicioPrisma } from "../modulos/servicios/infra/repositorio-media-servicio-prisma.js";
import { BYTES_MAX_VIDEO_SERVICIO } from "../modulos/servicios/reglas/media-servicio.js";
import { ServicioAdminControlador } from "../modulos/servicios/entrada/servicio-admin.controlador.js";
import { registrarRutasServicioAdmin } from "../modulos/servicios/entrada/servicio-admin.rutas.js";

import { AdministrarHorarios } from "../modulos/horarios/casos/administrar-horarios.js";
import { RepositorioHorariosAdminPrisma } from "../modulos/horarios/infra/repositorio-horarios-admin-prisma.js";
import { HorarioAdminControlador } from "../modulos/horarios/entrada/horario-admin.controlador.js";
import { registrarRutasHorarioAdmin } from "../modulos/horarios/entrada/horario-admin.rutas.js";

import { AdministrarDuenos } from "../modulos/sesiones/casos/administrar-duenos.js";
import { CambiarContrasena } from "../modulos/sesiones/casos/cambiar-contrasena.js";
import { CrearAdministrador } from "../modulos/sesiones/casos/crear-administrador.js";
import { DuenoAdminControlador } from "../modulos/sesiones/entrada/dueno-admin.controlador.js";
import { CerrarSesion } from "../modulos/sesiones/casos/cerrar-sesion.js";
import { IniciarSesion } from "../modulos/sesiones/casos/iniciar-sesion.js";
import { ValidarSesion } from "../modulos/sesiones/casos/validar-sesion.js";
import { BLOQUEO_INTENTOS_MS, INTENTOS_FALLIDOS_MAXIMOS } from "../modulos/sesiones/reglas/duracion-sesion.js";
import { ROLES } from "../modulos/sesiones/reglas/rol.js";
import { RepositorioAdministradoresPrisma } from "../modulos/sesiones/infra/repositorio-administradores-prisma.js";
import { RepositorioSesionesPrisma } from "../modulos/sesiones/infra/repositorio-sesiones-prisma.js";
import { GeneradorTokensCripto } from "../modulos/sesiones/infra/generador-tokens-cripto.js";
import { HasheadorScrypt } from "../modulos/sesiones/infra/hasheador-scrypt.js";
import { LimitadorIntentosMemoria } from "../modulos/sesiones/infra/limitador-intentos-memoria.js";
import { SesionControlador } from "../modulos/sesiones/entrada/sesion.controlador.js";
import { exigirCabeceraPanel, requerirBarberiaPropia, requerirRol, requerirSesion } from "../modulos/sesiones/entrada/requerir-administrador.js";
import { registrarRutaInicioSesion, registrarRutasDuenoAdmin, registrarRutasSesion } from "../modulos/sesiones/entrada/sesion.rutas.js";

import { ListarAuditoria } from "../modulos/auditoria/casos/listar-auditoria.js";
import { ConsultasAuditoriaPrisma } from "../modulos/auditoria/infra/consultas-auditoria-prisma.js";
import { AuditoriaControlador } from "../modulos/auditoria/entrada/auditoria.controlador.js";
import { registrarRutasAuditoria } from "../modulos/auditoria/entrada/auditoria.rutas.js";

import { AdministrarAgenda } from "../modulos/reservas/casos/administrar-agenda.js";
import { ConsultasAgendaPrisma } from "../modulos/reservas/infra/consultas-agenda-prisma.js";
import { AgendaAdminControlador } from "../modulos/reservas/entrada/agenda-admin.controlador.js";
import { registrarRutasAgendaAdmin } from "../modulos/reservas/entrada/agenda-admin.rutas.js";
import { AdministrarClientes } from "../modulos/clientes/casos/administrar-clientes.js";
import { ConsultasClientesAdminPrisma } from "../modulos/clientes/infra/consultas-clientes-admin-prisma.js";
import { ClienteAdminControlador } from "../modulos/clientes/entrada/cliente-admin.controlador.js";
import { registrarRutasClienteAdmin } from "../modulos/clientes/entrada/cliente-admin.rutas.js";

import { ConsultarDisponibilidad } from "../modulos/disponibilidad/casos/consultar-disponibilidad.js";
import { FuenteDatosDisponibilidadPrisma } from "../modulos/disponibilidad/infra/fuente-datos-disponibilidad-prisma.js";
import { DisponibilidadControlador } from "../modulos/disponibilidad/entrada/disponibilidad.controlador.js";
import { registrarRutasDisponibilidad } from "../modulos/disponibilidad/entrada/disponibilidad.rutas.js";

import { AsegurarCliente } from "../modulos/clientes/casos/asegurar-cliente.js";
import { RepositorioClientesPrisma } from "../modulos/clientes/infra/repositorio-clientes-prisma.js";

import { AccesoReserva } from "../modulos/reservas/casos/acceso-reserva.js";
import { CancelarReserva, ConfirmarReserva } from "../modulos/reservas/casos/cambiar-estado-reserva.js";
import { CrearReserva } from "../modulos/reservas/casos/crear-reserva.js";
import { LeerInvitacion } from "../modulos/reservas/casos/leer-invitacion.js";
import { ObtenerContactoReserva } from "../modulos/reservas/casos/obtener-contacto-reserva.js";
import { ObtenerReserva } from "../modulos/reservas/casos/obtener-reserva.js";
import { VerificadorHorarioDisponibilidad } from "../modulos/reservas/infra/verificador-horario-disponibilidad.js";
import { CatalogoReservasPrisma } from "../modulos/reservas/infra/catalogo-reservas-prisma.js";
import { ConsultasReservaPrisma } from "../modulos/reservas/infra/consultas-reserva-prisma.js";
import { RepositorioReservasPrisma } from "../modulos/reservas/infra/repositorio-reservas-prisma.js";
import { NotificadorReservasCola } from "../modulos/reservas/infra/notificador-reservas-cola.js";
import { ReservaControlador } from "../modulos/reservas/entrada/reserva.controlador.js";
import { registrarRutasReserva } from "../modulos/reservas/entrada/reserva.rutas.js";

import { GenerarTarjetaReserva } from "../modulos/tarjetas/casos/generar-tarjeta-reserva.js";
import { RenderizadorSatori } from "../modulos/tarjetas/infra/renderizador-satori.js";
import { TarjetaControlador } from "../modulos/tarjetas/entrada/tarjeta.controlador.js";
import { registrarRutasTarjeta } from "../modulos/tarjetas/entrada/tarjeta.rutas.js";

import { AtenderMensajeEntrante } from "../modulos/bot-whatsapp/casos/atender-mensaje-entrante.js";
import { AvisarCancelacionBarberia } from "../modulos/bot-whatsapp/casos/avisar-cancelacion-barberia.js";
import { AvisarEquipo } from "../modulos/bot-whatsapp/casos/avisar-equipo.js";
import { EnviarRecordatorio } from "../modulos/bot-whatsapp/casos/enviar-recordatorio.js";
import { NotificarReservaCreada } from "../modulos/bot-whatsapp/casos/notificar-reserva-creada.js";
import type { ConfigMensajeria } from "../modulos/bot-whatsapp/contratos/config-mensajeria.js";
import type { CanalWhatsapp } from "../modulos/bot-whatsapp/contratos/canal-whatsapp.js";
import { EnviadorMensajes } from "../modulos/bot-whatsapp/casos/enviador-mensajes.js";
import { GeneradorTarjetasAdaptador } from "../modulos/bot-whatsapp/infra/generador-tarjetas-adaptador.js";
import { ReservasClienteAdaptador } from "../modulos/bot-whatsapp/infra/reservas-cliente-adaptador.js";
import { DirectorioBarberiasPrisma } from "../modulos/bot-whatsapp/infra/directorio-barberias-prisma.js";
import { RegistroMensajesPrisma } from "../modulos/bot-whatsapp/infra/registro-mensajes-prisma.js";
import { ProgramadorAvisosCola } from "../modulos/bot-whatsapp/infra/programador-avisos-cola.js";
import { CanalWhatsappCloud } from "../modulos/bot-whatsapp/infra/canal-whatsapp-cloud.js";
import { CanalWhatsappConsola } from "../modulos/bot-whatsapp/infra/canal-whatsapp-consola.js";
import { firmaWebhookValida } from "../modulos/bot-whatsapp/infra/firma-webhook.js";
import { WebhookControlador } from "../modulos/bot-whatsapp/entrada/webhook.controlador.js";
import { registrarRutasWhatsapp } from "../modulos/bot-whatsapp/entrada/whatsapp.rutas.js";
import { registrarTrabajadoresMensajeria } from "../modulos/bot-whatsapp/entrada/trabajadores-mensajeria.js";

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
  const notificadorReservas = new NotificadorReservasCola(cola, logger);
  const archivos = new AlmacenArchivosDisco(CARPETA_ARCHIVOS_PUBLICOS, entorno.URL_ARCHIVOS);

  // ── barberias ──
  const consultasBarberia = new ConsultasBarberiaPrisma(db);
  const resolverBarberia = new ResolverBarberia(consultasBarberia);
  const barberiaControlador = new BarberiaControlador(new ObtenerBarberiaPublica(consultasBarberia, archivos));

  // ── disponibilidad ──
  const consultarDisponibilidad = new ConsultarDisponibilidad(new FuenteDatosDisponibilidadPrisma(db), reloj);
  const disponibilidadControlador = new DisponibilidadControlador(resolverBarberia, consultarDisponibilidad);

  // ── clientes ──
  const asegurarCliente = new AsegurarCliente(new RepositorioClientesPrisma(db));

  // ── reservas ──
  const repositorioReservas = new RepositorioReservasPrisma(db);
  const consultasReserva = new ConsultasReservaPrisma(db);
  const obtenerReserva = new ObtenerReserva(consultasReserva, archivos);
  const confirmarReserva = new ConfirmarReserva(repositorioReservas, obtenerReserva, reloj, notificadorReservas);
  const cancelarReserva = new CancelarReserva(repositorioReservas, obtenerReserva, reloj, notificadorReservas);
  const reservaControlador = new ReservaControlador({
    resolverBarberia,
    obtener: obtenerReserva,
    crear: new CrearReserva({
      catalogo: new CatalogoReservasPrisma(db),
      verificador: new VerificadorHorarioDisponibilidad(consultarDisponibilidad),
      asegurarCliente,
      reservas: repositorioReservas,
      obtenerReserva,
      notificador: notificadorReservas,
      reloj,
      ids,
    }),
    confirmar: confirmarReserva,
    cancelar: cancelarReserva,
    acceso: new AccesoReserva(firmador),
    leerInvitacion: new LeerInvitacion(firmador),
    avisarLlegada: new AvisarLlegada(new RepositorioLlegadasPrisma(db), reloj),
  });

  // ── tarjetas ──
  const generarTarjeta = new GenerarTarjetaReserva(new RenderizadorSatori());

  // ── mensajeria (WhatsApp) ──
  const canal: CanalWhatsapp = entorno.WHATSAPP_TOKEN
    ? new CanalWhatsappCloud({ token: entorno.WHATSAPP_TOKEN, versionApi: entorno.WHATSAPP_VERSION_API })
    : new CanalWhatsappConsola(logger, resolve("almacenamiento", "whatsapp-simulado"));
  if (!entorno.WHATSAPP_TOKEN) logger.warn("WhatsApp en modo simulado: los mensajes se muestran en el log (falta WHATSAPP_TOKEN)");
  if (!entorno.WHATSAPP_APP_SECRET) logger.warn("Webhook de WhatsApp sin verificar firma (falta WHATSAPP_APP_SECRET)");

  const configMensajeria: ConfigMensajeria = {
    urlFrontend: entorno.URL_FRONTEND,
    horasRecordatorio: entorno.RECORDATORIO_HORAS_ANTES,
    plantillas: {
      idioma: entorno.WHATSAPP_IDIOMA_PLANTILLAS,
      confirmacion: entorno.WHATSAPP_PLANTILLA_CONFIRMACION || null,
      recordatorio: entorno.WHATSAPP_PLANTILLA_RECORDATORIO || null,
      cancelacion: entorno.WHATSAPP_PLANTILLA_CANCELACION || null,
      equipo: entorno.WHATSAPP_PLANTILLA_EQUIPO || null,
    },
  };
  const directorio = new DirectorioBarberiasPrisma(db);
  const registroMensajes = new RegistroMensajesPrisma(db);
  const enviador = new EnviadorMensajes(canal, registroMensajes);
  const reservasCliente = new ReservasClienteAdaptador({
    obtener: obtenerReserva,
    obtenerContacto: new ObtenerContactoReserva(consultasReserva),
    confirmar: confirmarReserva,
    cancelar: cancelarReserva,
  });

  const appSecret = entorno.WHATSAPP_APP_SECRET;
  const webhookControlador = new WebhookControlador(
    new AtenderMensajeEntrante({ directorio, registro: registroMensajes, reservas: reservasCliente, firmador, enviador, config: configMensajeria }),
    {
      tokenVerificacion: entorno.WHATSAPP_TOKEN_VERIFICACION,
      verificarFirma: appSecret ? (crudo, cabecera) => firmaWebhookValida(crudo, cabecera, appSecret) : null,
    },
  );

  await registrarTrabajadoresMensajeria(
    cola,
    {
      notificar: new NotificarReservaCreada({
        directorio,
        reservas: reservasCliente,
        registro: registroMensajes,
        tarjetas: new GeneradorTarjetasAdaptador(generarTarjeta),
        programador: new ProgramadorAvisosCola(cola),
        enviador,
        reloj,
        config: configMensajeria,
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
    },
    logger,
  );

  // ── panel de administración ──
  const auditoria = new RegistroAuditoriaPrisma(db, logger);
  const administradores = new RepositorioAdministradoresPrisma(db);
  const sesiones = new RepositorioSesionesPrisma(db);
  const hasheador = new HasheadorScrypt();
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
  const duenoAdminControlador = new DuenoAdminControlador(
    new AdministrarDuenos({ administradores, sesiones, crear: new CrearAdministrador({ administradores, hasheador, auditoria }), auditoria }),
  );
  const fotosBarbero = new RepositorioFotosBarberoPrisma(db);
  const repositorioBarberiasAdmin = new RepositorioBarberiasAdminPrisma(db);
  const barberiaAdminControlador = new BarberiaAdminControlador(
    new AdministrarBarberias({ repositorio: repositorioBarberiasAdmin, auditoria, reloj, archivos, urlFrontend: entorno.URL_FRONTEND }),
    new FotoEntrada({ repositorio: repositorioBarberiasAdmin, optimizador: new OptimizadorImagenesSharp(), archivos, ids, auditoria }),
  );
  const servicioAdminControlador = new ServicioAdminControlador(
    new AdministrarServicios(new RepositorioServiciosAdminPrisma(db), auditoria, archivos),
    new MediaServicio({
      repositorio: new RepositorioMediaServicioPrisma(db),
      optimizador: new OptimizadorImagenesSharp(),
      video: new ProcesadorVideoFfmpeg(),
      archivos,
      ids,
      auditoria,
    }),
  );
  const barberoAdminControlador = new BarberoAdminControlador({
    barberos: new AdministrarBarberos({ repositorio: new RepositorioBarberosAdminPrisma(db), archivos, auditoria, reloj }),
    actualizarFoto: new ActualizarFotoBarbero({ fotos: fotosBarbero, optimizador: new OptimizadorImagenesSharp(), archivos, ids, auditoria }),
    eliminarFoto: new EliminarFotoBarbero({ fotos: fotosBarbero, archivos, auditoria }),
  });
  const horarioAdminControlador = new HorarioAdminControlador(
    new AdministrarHorarios({ repositorio: new RepositorioHorariosAdminPrisma(db), auditoria, reloj }),
  );
  const auditoriaControlador = new AuditoriaControlador(new ListarAuditoria(new ConsultasAuditoriaPrisma(db)));
  const agendaAdminControlador = new AgendaAdminControlador(
    new AdministrarAgenda({ consultas: new ConsultasAgendaPrisma(db), reservas: repositorioReservas, auditoria, notificador: notificadorReservas, reloj }),
  );
  const clienteAdminControlador = new ClienteAdminControlador(new AdministrarClientes(new ConsultasClientesAdminPrisma(db), reloj));

  // Solo se publica la carpeta si la URL es local; con un CDN/S3 la sirve el proveedor.
  if (entorno.URL_ARCHIVOS.startsWith("/")) await registrarArchivosPublicos(servidor, CARPETA_ARCHIVOS_PUBLICOS, entorno.URL_ARCHIVOS);

  await servidor.register(
    async (api) => {
      registrarRutasBarberia(api, barberiaControlador);
      registrarRutasDisponibilidad(api, disponibilidadControlador);
      registrarRutasReserva(api, reservaControlador);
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

            await conSesion.register(async (superadmin) => {
              superadmin.addHook("onRequest", requerirRol(["SUPERADMIN"]));
              registrarRutasBarberiaAdmin(superadmin, barberiaAdminControlador);
              registrarRutasAuditoria(superadmin, auditoriaControlador);
              registrarRutasDuenoAdmin(superadmin, duenoAdminControlador);
            });

            // SUPERADMIN o el dueño de esa barbería.
            await conSesion.register(async (barberia) => {
              barberia.addHook("onRequest", requerirBarberiaPropia);
              await barberia.register(fastifyMultipart, { limits: { fileSize: Math.max(BYTES_MAX_FOTO_ORIGINAL, BYTES_MAX_VIDEO_SERVICIO), files: 1, fields: 5 } });
              registrarRutasBarberiaPropia(barberia, barberiaAdminControlador);
              registrarRutasServicioAdmin(barberia, servicioAdminControlador);
              registrarRutasBarberoAdmin(barberia, barberoAdminControlador);
              registrarRutasHorarioAdmin(barberia, horarioAdminControlador);
              registrarRutasAgendaAdmin(barberia, agendaAdminControlador);
              registrarRutasClienteAdmin(barberia, clienteAdminControlador);
            });
          });
        },
        { prefix: "/admin" },
      );
    },
    { prefix: "/api" },
  );
}
