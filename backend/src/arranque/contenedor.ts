import { resolve } from "node:path";
import fastifyCookie from "@fastify/cookie";
import fastifyMultipart from "@fastify/multipart";
import type { FastifyInstance } from "fastify";
import type { Logger } from "pino";
import type { ColaTareas } from "../compartido/aplicacion/puertos/cola-tareas.js";
import type { BaseDatos } from "../compartido/infraestructura/base-datos/prisma.js";
import type { Entorno } from "../compartido/infraestructura/config/entorno.js";
import { AlmacenArchivosDisco } from "../compartido/infraestructura/almacenamiento/almacen-archivos-disco.js";
import { CARPETA_ARCHIVOS_PUBLICOS } from "../compartido/infraestructura/almacenamiento/carpetas.js";
import { RegistroAuditoriaPrisma } from "../compartido/infraestructura/auditoria/registro-auditoria-prisma.js";
import { GeneradorUuid } from "../compartido/infraestructura/identificadores/generador-uuid.js";
import { registrarArchivosPublicos } from "../compartido/presentacion/http/plugins/archivos-publicos.js";
import { RelojSistema } from "../compartido/infraestructura/reloj/reloj-sistema.js";
import { FirmadorEnlacesJose } from "../compartido/infraestructura/seguridad/firmador-enlaces-jose.js";

import { AdministrarBarberias } from "../modulos/barberias/aplicacion/casos-uso/admin/administrar-barberias.js";
import { RepositorioBarberiasAdminPrisma } from "../modulos/barberias/infraestructura/repositorios/repositorio-barberias-admin-prisma.js";
import { BarberiaAdminControlador } from "../modulos/barberias/presentacion/controladores/barberia-admin.controlador.js";
import { registrarRutasBarberiaAdmin } from "../modulos/barberias/presentacion/rutas/barberia-admin.rutas.js";
import { ObtenerBarberiaPublica } from "../modulos/barberias/aplicacion/casos-uso/obtener-barberia-publica.js";
import { ResolverBarberia } from "../modulos/barberias/aplicacion/casos-uso/resolver-barberia.js";
import { ConsultasBarberiaPrisma } from "../modulos/barberias/infraestructura/repositorios/consultas-barberia-prisma.js";
import { BarberiaControlador } from "../modulos/barberias/presentacion/controladores/barberia.controlador.js";
import { registrarRutasBarberia } from "../modulos/barberias/presentacion/rutas/barberia.rutas.js";

import { ActualizarFotoBarbero } from "../modulos/barberos/aplicacion/casos-uso/actualizar-foto-barbero.js";
import { AdministrarBarberos } from "../modulos/barberos/aplicacion/casos-uso/admin/administrar-barberos.js";
import { EliminarFotoBarbero } from "../modulos/barberos/aplicacion/casos-uso/eliminar-foto-barbero.js";
import { BYTES_MAX_FOTO_ORIGINAL } from "../modulos/barberos/dominio/objetos-valor/tipo-foto.js";
import { OptimizadorImagenesSharp } from "../modulos/barberos/infraestructura/imagenes/optimizador-imagenes-sharp.js";
import { RepositorioBarberosAdminPrisma } from "../modulos/barberos/infraestructura/repositorios/repositorio-barberos-admin-prisma.js";
import { RepositorioFotosBarberoPrisma } from "../modulos/barberos/infraestructura/repositorios/repositorio-fotos-barbero-prisma.js";
import { BarberoAdminControlador } from "../modulos/barberos/presentacion/controladores/barbero-admin.controlador.js";
import { registrarRutasBarberoAdmin } from "../modulos/barberos/presentacion/rutas/barbero-admin.rutas.js";

import { AdministrarServicios } from "../modulos/servicios/aplicacion/casos-uso/admin/administrar-servicios.js";
import { RepositorioServiciosAdminPrisma } from "../modulos/servicios/infraestructura/repositorios/repositorio-servicios-admin-prisma.js";
import { ServicioAdminControlador } from "../modulos/servicios/presentacion/controladores/servicio-admin.controlador.js";
import { registrarRutasServicioAdmin } from "../modulos/servicios/presentacion/rutas/servicio-admin.rutas.js";

import { AdministrarHorarios } from "../modulos/horarios/aplicacion/casos-uso/admin/administrar-horarios.js";
import { RepositorioHorariosAdminPrisma } from "../modulos/horarios/infraestructura/repositorios/repositorio-horarios-admin-prisma.js";
import { HorarioAdminControlador } from "../modulos/horarios/presentacion/controladores/horario-admin.controlador.js";
import { registrarRutasHorarioAdmin } from "../modulos/horarios/presentacion/rutas/horario-admin.rutas.js";

import { CambiarContrasena } from "../modulos/identidad/aplicacion/casos-uso/cambiar-contrasena.js";
import { CerrarSesion } from "../modulos/identidad/aplicacion/casos-uso/cerrar-sesion.js";
import { IniciarSesion } from "../modulos/identidad/aplicacion/casos-uso/iniciar-sesion.js";
import { ValidarSesion } from "../modulos/identidad/aplicacion/casos-uso/validar-sesion.js";
import { BLOQUEO_INTENTOS_MS, INTENTOS_FALLIDOS_MAXIMOS } from "../modulos/identidad/dominio/objetos-valor/duracion-sesion.js";
import { ROLES } from "../modulos/identidad/dominio/objetos-valor/rol.js";
import { RepositorioAdministradoresPrisma } from "../modulos/identidad/infraestructura/repositorios/repositorio-administradores-prisma.js";
import { RepositorioSesionesPrisma } from "../modulos/identidad/infraestructura/repositorios/repositorio-sesiones-prisma.js";
import { GeneradorTokensCripto } from "../modulos/identidad/infraestructura/seguridad/generador-tokens-cripto.js";
import { HasheadorScrypt } from "../modulos/identidad/infraestructura/seguridad/hasheador-scrypt.js";
import { LimitadorIntentosMemoria } from "../modulos/identidad/infraestructura/seguridad/limitador-intentos-memoria.js";
import { SesionControlador } from "../modulos/identidad/presentacion/controladores/sesion.controlador.js";
import { exigirCabeceraPanel, requerirRol, requerirSesion } from "../modulos/identidad/presentacion/middlewares/requerir-administrador.js";
import { registrarRutaInicioSesion, registrarRutasSesion } from "../modulos/identidad/presentacion/rutas/sesion.rutas.js";

import { ListarAuditoria } from "../modulos/auditoria/aplicacion/casos-uso/listar-auditoria.js";
import { ConsultasAuditoriaPrisma } from "../modulos/auditoria/infraestructura/repositorios/consultas-auditoria-prisma.js";
import { AuditoriaControlador } from "../modulos/auditoria/presentacion/controladores/auditoria.controlador.js";
import { registrarRutasAuditoria } from "../modulos/auditoria/presentacion/rutas/auditoria.rutas.js";

import { AdministrarAgenda } from "../modulos/reservas/aplicacion/casos-uso/admin/administrar-agenda.js";
import { ConsultasAgendaPrisma } from "../modulos/reservas/infraestructura/repositorios/consultas-agenda-prisma.js";
import { AgendaAdminControlador } from "../modulos/reservas/presentacion/controladores/agenda-admin.controlador.js";
import { registrarRutasAgendaAdmin } from "../modulos/reservas/presentacion/rutas/agenda-admin.rutas.js";
import { AdministrarClientes } from "../modulos/clientes/aplicacion/casos-uso/admin/administrar-clientes.js";
import { ConsultasClientesAdminPrisma } from "../modulos/clientes/infraestructura/repositorios/consultas-clientes-admin-prisma.js";
import { ClienteAdminControlador } from "../modulos/clientes/presentacion/controladores/cliente-admin.controlador.js";
import { registrarRutasClienteAdmin } from "../modulos/clientes/presentacion/rutas/cliente-admin.rutas.js";

import { ConsultarDisponibilidad } from "../modulos/disponibilidad/aplicacion/casos-uso/consultar-disponibilidad.js";
import { FuenteDatosDisponibilidadPrisma } from "../modulos/disponibilidad/infraestructura/repositorios/fuente-datos-disponibilidad-prisma.js";
import { DisponibilidadControlador } from "../modulos/disponibilidad/presentacion/controladores/disponibilidad.controlador.js";
import { registrarRutasDisponibilidad } from "../modulos/disponibilidad/presentacion/rutas/disponibilidad.rutas.js";

import { AsegurarCliente } from "../modulos/clientes/aplicacion/casos-uso/asegurar-cliente.js";
import { RepositorioClientesPrisma } from "../modulos/clientes/infraestructura/repositorios/repositorio-clientes-prisma.js";

import { AccesoReserva } from "../modulos/reservas/aplicacion/casos-uso/acceso-reserva.js";
import { CancelarReserva, ConfirmarReserva } from "../modulos/reservas/aplicacion/casos-uso/cambiar-estado-reserva.js";
import { CrearReserva } from "../modulos/reservas/aplicacion/casos-uso/crear-reserva.js";
import { LeerInvitacion } from "../modulos/reservas/aplicacion/casos-uso/leer-invitacion.js";
import { ObtenerContactoReserva } from "../modulos/reservas/aplicacion/casos-uso/obtener-contacto-reserva.js";
import { ObtenerReserva } from "../modulos/reservas/aplicacion/casos-uso/obtener-reserva.js";
import { VerificadorHorarioDisponibilidad } from "../modulos/reservas/infraestructura/adaptadores/verificador-horario-disponibilidad.js";
import { CatalogoReservasPrisma } from "../modulos/reservas/infraestructura/repositorios/catalogo-reservas-prisma.js";
import { ConsultasReservaPrisma } from "../modulos/reservas/infraestructura/repositorios/consultas-reserva-prisma.js";
import { RepositorioReservasPrisma } from "../modulos/reservas/infraestructura/repositorios/repositorio-reservas-prisma.js";
import { NotificadorReservasCola } from "../modulos/reservas/infraestructura/tareas/notificador-reservas-cola.js";
import { ReservaControlador } from "../modulos/reservas/presentacion/controladores/reserva.controlador.js";
import { registrarRutasReserva } from "../modulos/reservas/presentacion/rutas/reserva.rutas.js";

import { GenerarTarjetaReserva } from "../modulos/tarjetas/aplicacion/casos-uso/generar-tarjeta-reserva.js";
import { RenderizadorSatori } from "../modulos/tarjetas/infraestructura/generador/renderizador-satori.js";
import { TarjetaControlador } from "../modulos/tarjetas/presentacion/controladores/tarjeta.controlador.js";
import { registrarRutasTarjeta } from "../modulos/tarjetas/presentacion/rutas/tarjeta.rutas.js";

import { AtenderMensajeEntrante } from "../modulos/mensajeria/aplicacion/casos-uso/atender-mensaje-entrante.js";
import { AvisarCancelacionBarberia } from "../modulos/mensajeria/aplicacion/casos-uso/avisar-cancelacion-barberia.js";
import { AvisarEquipo } from "../modulos/mensajeria/aplicacion/casos-uso/avisar-equipo.js";
import { EnviarRecordatorio } from "../modulos/mensajeria/aplicacion/casos-uso/enviar-recordatorio.js";
import { NotificarReservaCreada } from "../modulos/mensajeria/aplicacion/casos-uso/notificar-reserva-creada.js";
import type { ConfigMensajeria } from "../modulos/mensajeria/aplicacion/dto/config-mensajeria.js";
import type { CanalWhatsapp } from "../modulos/mensajeria/aplicacion/puertos/canal-whatsapp.js";
import { EnviadorMensajes } from "../modulos/mensajeria/aplicacion/servicios/enviador-mensajes.js";
import { GeneradorTarjetasAdaptador } from "../modulos/mensajeria/infraestructura/adaptadores/generador-tarjetas-adaptador.js";
import { ReservasClienteAdaptador } from "../modulos/mensajeria/infraestructura/adaptadores/reservas-cliente-adaptador.js";
import { DirectorioBarberiasPrisma } from "../modulos/mensajeria/infraestructura/repositorios/directorio-barberias-prisma.js";
import { RegistroMensajesPrisma } from "../modulos/mensajeria/infraestructura/repositorios/registro-mensajes-prisma.js";
import { ProgramadorAvisosCola } from "../modulos/mensajeria/infraestructura/tareas/programador-avisos-cola.js";
import { CanalWhatsappCloud } from "../modulos/mensajeria/infraestructura/whatsapp/canal-whatsapp-cloud.js";
import { CanalWhatsappConsola } from "../modulos/mensajeria/infraestructura/whatsapp/canal-whatsapp-consola.js";
import { firmaWebhookValida } from "../modulos/mensajeria/infraestructura/whatsapp/firma-webhook.js";
import { WebhookControlador } from "../modulos/mensajeria/presentacion/controladores/webhook.controlador.js";
import { registrarRutasWhatsapp } from "../modulos/mensajeria/presentacion/rutas/whatsapp.rutas.js";
import { registrarTrabajadoresMensajeria } from "../modulos/mensajeria/presentacion/trabajadores/trabajadores-mensajeria.js";

export interface Infraestructura {
  db: BaseDatos;
  cola: ColaTareas;
  entorno: Entorno;
  logger: Logger;
}

/**
 * Composición de dependencias: el único lugar que conoce las implementaciones concretas.
 * Cada módulo nuevo agrega aquí su bloque: infraestructura -> casos de uso -> controlador -> rutas.
 */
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
  const fotosBarbero = new RepositorioFotosBarberoPrisma(db);
  const barberiaAdminControlador = new BarberiaAdminControlador(
    new AdministrarBarberias({ repositorio: new RepositorioBarberiasAdminPrisma(db), auditoria, reloj, urlFrontend: entorno.URL_FRONTEND }),
  );
  const servicioAdminControlador = new ServicioAdminControlador(new AdministrarServicios(new RepositorioServiciosAdminPrisma(db), auditoria));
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

      // Panel: /api/admin/... Todo exige cookie de sesión, salvo entrar.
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
              await superadmin.register(fastifyMultipart, { limits: { fileSize: BYTES_MAX_FOTO_ORIGINAL, files: 1, fields: 5 } });
              registrarRutasBarberiaAdmin(superadmin, barberiaAdminControlador);
              registrarRutasServicioAdmin(superadmin, servicioAdminControlador);
              registrarRutasBarberoAdmin(superadmin, barberoAdminControlador);
              registrarRutasHorarioAdmin(superadmin, horarioAdminControlador);
              registrarRutasAuditoria(superadmin, auditoriaControlador);
              registrarRutasAgendaAdmin(superadmin, agendaAdminControlador);
              registrarRutasClienteAdmin(superadmin, clienteAdminControlador);
            });
          });
        },
        { prefix: "/admin" },
      );
    },
    { prefix: "/api" },
  );
}
