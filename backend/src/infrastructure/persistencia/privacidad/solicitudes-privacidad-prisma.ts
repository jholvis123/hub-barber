import type { SolicitudPrivacidad, Prisma } from "../generado/client.js";
import type { BaseDatos } from "../prisma.js";
import type { Actor } from "../../../application/compartido/seguridad/actor.js";
import type { AltaPrivacidad, DetallePrivacidad, EstadoPrivacidad, GestionPrivacidad, RevisionPrivacidad, SeguimientoPrivacidad, SolicitudesPrivacidad } from "../../../application/privacidad/puertos/solicitudes-privacidad.js";
import { ErrorConflicto, ErrorNoEncontrado, ErrorReglaNegocio } from "../../../domain/compartido/error-dominio.js";
import { solicitudAbierta } from "../../../domain/privacidad/estados.js";

const LIMITE_BUZON = 100;

function resumen(fila: SolicitudPrivacidad) {
  const { id, tipo, estado, version, creadoEn, barberiaId, barberiaNombre } = fila;
  return {
    id, referencia: id.slice(0, 8).toUpperCase(), tipo, estado, version, fecha: creadoEn.toISOString(),
    barberia: barberiaId && barberiaNombre ? { id: barberiaId, nombre: barberiaNombre } : null,
  };
}

function mensaje(item: { texto: string; creadoEn: Date }) {
  return { texto: item.texto, fecha: item.creadoEn.toISOString() };
}

async function versionar(tx: Prisma.TransactionClient, id: string, version: number, cambios: Prisma.SolicitudPrivacidadUpdateManyMutationInput = {}) {
  const resultado = await tx.solicitudPrivacidad.updateMany({ where: { id, version }, data: { ...cambios, version: { increment: 1 } } });
  if (!resultado.count) throw new ErrorConflicto("La solicitud cambió. Recarga y vuelve a intentar.");
}

async function auditar(tx: Prisma.TransactionClient, actor: Actor, fila: SolicitudPrivacidad, accion: string, detalles: Prisma.InputJsonObject) {
  await tx.registroAuditoria.create({ data: {
    administradorId: actor.administradorId, ip: actor.ip, entidad: "solicitud-privacidad",
    entidadId: fila.id, barberiaId: fila.barberiaId, accion, detalles,
  } });
}

export class SolicitudesPrivacidadPrisma implements SolicitudesPrivacidad {
  constructor(private readonly db: BaseDatos) {}

  async crear({ slug, ...datos }: AltaPrivacidad, codigoHash: string) {
    const barberia = slug ? await this.db.barberia.findFirst({ where: { slug, activa: true }, select: { id: true, nombre: true } }) : null;
    if (slug && !barberia) throw new ErrorReglaNegocio("No encontramos la barbería. Selecciónala de la lista o deja el campo vacío.");
    await this.db.$transaction([
      this.db.solicitudPrivacidad.create({ data: { ...datos, codigoHash, barberiaId: barberia?.id, barberiaNombre: barberia?.nombre } }),
      this.db.limitePrivacidad.deleteMany({ where: { ventana: { lt: new Date(Date.now() - 172_800_000) } } }),
    ]);
  }

  barberias(termino: string) {
    return this.db.barberia.findMany({
      where: { activa: true, OR: [{ nombre: { contains: termino, mode: "insensitive" } }, { slug: { startsWith: termino, mode: "insensitive" } }] },
      select: { slug: true, nombre: true }, orderBy: { slug: "asc" }, take: 12,
    });
  }

  async seguimiento(codigoHash: string, texto?: string): Promise<SeguimientoPrivacidad> {
    return this.db.$transaction(async (tx) => {
      const fila = await tx.solicitudPrivacidad.findUnique({
        where: { codigoHash }, select: { id: true, estado: true, version: true },
      });
      if (!fila) throw new ErrorNoEncontrado("Código de seguimiento no válido.");
      if (texto) {
        if (!solicitudAbierta(fila.estado)) throw new ErrorReglaNegocio("La solicitud está cerrada.");
        await versionar(tx, fila.id, fila.version);
        const cuenta = await tx.mensajePrivacidad.count({ where: { solicitudId: fila.id, autor: "solicitante" } });
        if (cuenta >= LIMITE_BUZON) throw new ErrorReglaNegocio("Se alcanzó el límite de mensajes para esta solicitud.");
        await tx.mensajePrivacidad.create({ data: { solicitudId: fila.id, autor: "solicitante", texto } });
      }
      const mensajes = await tx.mensajePrivacidad.findMany({
        // El código nunca devuelve contacto, descripción, notas internas ni datos de clientes.
        where: { solicitudId: fila.id, autor: "equipo" }, orderBy: [{ creadoEn: "desc" }, { id: "desc" }], take: LIMITE_BUZON,
      });
      return { estado: fila.estado, mensajes: mensajes.reverse().map((x) => ({ ...mensaje(x), autor: "equipo" })) };
    });
  }

  async listar({ estado, barberiaId, desde }: { estado?: EstadoPrivacidad; barberiaId?: string; desde?: string }) {
    const filas = await this.db.solicitudPrivacidad.findMany({
      where: { estado, barberiaId }, orderBy: [{ creadoEn: "desc" }, { id: "desc" }],
      ...(desde ? { cursor: { id: desde }, skip: 1 } : {}), take: 31,
    });
    return { solicitudes: filas.slice(0, 30).map(resumen), siguiente: filas.length > 30 ? filas[29]!.id : null };
  }

  async detalle(id: string): Promise<DetallePrivacidad> {
    const fila = await this.db.solicitudPrivacidad.findUnique({
      where: { id }, include: { mensajes: { orderBy: [{ creadoEn: "desc" }, { id: "desc" }], take: LIMITE_BUZON * 3 } },
    });
    if (!fila) throw new ErrorNoEncontrado("Solicitud no encontrada.");
    const mensajes = fila.mensajes.reverse();
    return {
      ...resumen(fila), contacto: fila.contacto, descripcion: fila.descripcion,
      verificacion: fila.metodo && fila.nota ? { metodo: fila.metodo, nota: fila.nota } : null,
      observaciones: mensajes.filter((m) => m.autor === "interno").map(mensaje),
      mensajes: mensajes.flatMap((m) => m.autor === "interno" ? [] : [{ ...mensaje(m), autor: m.autor }]),
      revision: fila.revision as unknown as RevisionPrivacidad | null,
    };
  }

  async estadoGestion(id: string) {
    const fila = await this.db.solicitudPrivacidad.findUnique({ where: { id }, select: { estado: true, metodo: true, version: true } });
    if (!fila) throw new ErrorNoEncontrado("Solicitud no encontrada.");
    return { estado: fila.estado, verificada: !!fila.metodo, version: fila.version };
  }

  async gestionar(actor: Actor, id: string, g: GestionPrivacidad) {
    await this.db.$transaction(async (tx) => {
      const fila = await tx.solicitudPrivacidad.findUnique({ where: { id } });
      if (!fila) throw new ErrorNoEncontrado("Solicitud no encontrada.");
      await versionar(tx, id, g.version, { estado: g.estado, metodo: g.verificacion?.metodo, nota: g.verificacion?.nota });
      const mensajes = [
        ...(g.respuesta ? [{ solicitudId: id, autor: "equipo" as const, texto: g.respuesta }] : []),
        ...(g.observacion ? [{ solicitudId: id, autor: "interno" as const, texto: g.observacion }] : []),
      ];
      for (const m of mensajes) {
        const cuenta = await tx.mensajePrivacidad.count({ where: { solicitudId: id, autor: m.autor } });
        if (cuenta >= LIMITE_BUZON) throw new ErrorReglaNegocio("Se alcanzó el límite de mensajes para esta solicitud.");
      }
      if (mensajes.length) await tx.mensajePrivacidad.createMany({ data: mensajes });
      await auditar(tx, actor, fila, "privacidad.gestionar", {
        anterior: fila.estado, estado: g.estado ?? fila.estado, verificacion: g.verificacion?.metodo ?? null,
        respuesta: !!g.respuesta, observacion: !!g.observacion,
      });
    });
  }

  async preparar(actor: Actor, id: string, version: number, ahora: Date): Promise<RevisionPrivacidad> {
    return this.db.$transaction(async (tx) => {
      const fila = await tx.solicitudPrivacidad.findUnique({ where: { id } });
      if (!fila) throw new ErrorNoEncontrado("Solicitud no encontrada.");
      const { barberiaId, contacto: telefono } = fila;
      if (fila.tipo !== "eliminacion" || fila.estado !== "verificada" || !fila.metodo || !barberiaId || !telefono.startsWith("+")) {
        throw new ErrorReglaNegocio("La revisión requiere una solicitud de eliminación verificada, con barbería y teléfono.");
      }
      const reserva = { barberiaId, cliente: { telefono, barberiaId } };
      const [reservas, reservasVigentes, cobros, sellos, mensajesWhatsapp, conversacionesWhatsapp] = await Promise.all([
        tx.reserva.count({ where: reserva }),
        tx.reserva.count({ where: { ...reserva, estado: { in: ["PENDIENTE", "CONFIRMADA"] }, fin: { gt: ahora } } }),
        tx.cobro.count({ where: { barberiaId, reserva } }),
        tx.movimientoSello.count({ where: { barberiaId, cliente: { telefono, barberiaId } } }),
        tx.mensajeWhatsapp.count({ where: { barberiaId, telefono } }),
        tx.conversacionWhatsapp.count({ where: { barberiaId, canal: { startsWith: "meta:" }, interlocutor: telefono } }),
      ]);
      const revision = { fecha: ahora.toISOString(), reservas, reservasVigentes, cobros, sellos, mensajesWhatsapp, conversacionesWhatsapp };
      await versionar(tx, id, version, { revision });
      await auditar(tx, actor, fila, "privacidad.preparar-eliminacion", revision);
      return revision;
    });
  }

  async consumirLimite(clave: string, ahora: Date, maximo: number) {
    const ventana = new Date(Math.floor(ahora.getTime() / 3_600_000) * 3_600_000);
    const filas = await this.db.$queryRaw<{ cantidad: number }[]>`
      INSERT INTO limites_privacidad (clave, ventana, cantidad) VALUES (${clave}, ${ventana}, 1)
      ON CONFLICT (clave) DO UPDATE SET ventana = EXCLUDED.ventana,
        cantidad = CASE WHEN limites_privacidad.ventana < EXCLUDED.ventana THEN 1 ELSE limites_privacidad.cantidad + 1 END
      WHERE limites_privacidad.ventana < EXCLUDED.ventana OR limites_privacidad.cantidad < ${maximo}
      RETURNING cantidad
    `;
    return filas.length === 1;
  }
}
