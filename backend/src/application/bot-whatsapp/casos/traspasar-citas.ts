import { ErrorReglaNegocio, ErrorValidacion } from "../../../domain/compartido/error-dominio.js";
import { etiquetaHora, fechaLocal, instanteDesdeHoraLocal, minutoLocal, sumarDias } from "../../../domain/compartido/zona-horaria.js";
import { NOMBRE_DIA, diaFicha } from "../../../domain/guion-bot/ficha-bot.js";
import { idBotonPasar, idBotonReubicar, idBotonSoloAdmin } from "../../../domain/guion-bot/bloqueo-chat.js";
import { MINUTOS_RESPUESTA_TRASPASO, idBotonTraspaso, textoMotivo, type MotivoReubicacion } from "../../../domain/reservas/reubicacion.js";
import type { ColaTareas } from "../../compartido/puertos/cola-tareas.js";
import type { Reloj } from "../../compartido/puertos/reloj.js";
import type { MensajeSaliente } from "../mensajes/mensaje-saliente.js";
import type { AgendaEquipo, BarberoActivo, CitaEquipo } from "../puertos/agenda-equipo.js";
import type { BarberiaMensajeria, DirectorioBarberias } from "../puertos/directorio-barberias.js";
import type { RepositorioTraspasos, TraspasoCitas } from "../puertos/traspasos-citas.js";
import type { AvisosGuion } from "./avisos-guion.js";
import type { ReubicarCitas } from "./reubicar-citas.js";

export const TAREA_VENCE_TRASPASO = "traspaso-sin-respuesta";
export interface DatosVenceTraspaso { barberiaId: string; traspasoId: string }

export interface DependenciasTraspasar {
  agenda: Pick<AgendaEquipo, "citas" | "barberosActivos">;
  traspasos: RepositorioTraspasos;
  /** El barbero está libre para ese servicio a esa hora (misma regla que al reservar en la web). */
  libre: (barberiaId: string, barberoId: string, servicioId: string, inicio: Date, zonaHoraria: string) => Promise<boolean>;
  reubicar: Pick<ReubicarCitas, "proponer">;
  bloquear: (barberiaId: string, barberoId: string, inicio: Date, fin: Date) => Promise<void>;
  directorio: Pick<DirectorioBarberias, "telefonoDueno">;
  avisos: Pick<AvisosGuion, "aEquipo">;
  cola: ColaTareas;
  reloj: Reloj;
}

interface Barbero { id: string; nombre: string; telefono: string }
interface Candidato { barbero: BarberoActivo; libres: Set<string> }

const primerNombre = (n: string) => n.trim().split(/\s+/)[0] ?? n;
const recortar = (t: string, max: number) => t.length <= max ? t : `${t.slice(0, max - 1)}…`;

/**
 * El barbero que no viene elige a otro barbero para todas sus citas del día. El elegido acepta o no:
 * si acepta, a cada cliente se le propone el elegido (donde esté libre) y el cliente decide, como en ReubicarCitas.
 * Si no acepta o no responde en una hora, al que no viene se le vuelve a mostrar la lista, sin ese barbero.
 */
export class TraspasarCitas {
  constructor(private readonly d: DependenciasTraspasar) {}

  private rango(barberia: BarberiaMensajeria, fecha: string) {
    const ahora = this.d.reloj.ahora();
    const inicio = instanteDesdeHoraLocal(fecha, 0, barberia.zonaHoraria);
    return { ahora, inicio, desde: inicio < ahora ? ahora : inicio, fin: instanteDesdeHoraLocal(sumarDias(fecha, 1), 0, barberia.zonaHoraria) };
  }

  /** «mañana (miércoles 23)», «hoy (martes 22)», «el viernes 25». */
  private dia(barberia: BarberiaMensajeria, fecha: string) {
    const hoy = fechaLocal(this.d.reloj.ahora(), barberia.zonaHoraria);
    const nombre = `${NOMBRE_DIA[diaFicha(fecha)]} ${+fecha.slice(8)}`;
    return fecha === hoy ? `hoy (${nombre})` : fecha === sumarDias(hoy, 1) ? `mañana (${nombre})` : `el ${nombre}`;
  }

  /** Barberos que pueden tomar al menos una de las citas, sin el que no viene ni los que ya dijeron que no ese día. */
  private async candidatos(barberia: BarberiaMensajeria, origenId: string, fecha: string): Promise<{ citas: CitaEquipo[]; candidatos: Candidato[] }> {
    const { desde, fin } = this.rango(barberia, fecha);
    const [citas, equipo, previos] = await Promise.all([
      this.d.agenda.citas(barberia.id, origenId, desde, fin),
      this.d.agenda.barberosActivos(barberia.id),
      this.d.traspasos.delDia(barberia.id, origenId, fecha),
    ]);
    const yaPreguntados = new Set(previos.map((t) => t.barberoDestinoId));
    const candidatos = await Promise.all(equipo
      .filter((b) => b.id !== origenId && b.telefono && !yaPreguntados.has(b.id))
      .map(async (barbero) => {
        const libres = new Set<string>();
        for (const cita of citas) {
          if (barbero.servicioIds.includes(cita.servicioId)
            && await this.d.libre(barberia.id, barbero.id, cita.servicioId, cita.inicio, barberia.zonaHoraria).catch(() => false)) libres.add(cita.id);
        }
        return { barbero, libres };
      }));
    return { citas, candidatos: candidatos.filter((c) => c.libres.size).sort((a, b) => b.libres.size - a.libres.size || a.barbero.nombre.localeCompare(b.barbero.nombre)) };
  }

  /** «¿A qué barbero le paso tus citas?»: lista de barberos con cuántas citas puede tomar cada uno. */
  async elegir(barberia: BarberiaMensajeria, origen: Barbero, fecha: string, intro = ""): Promise<MensajeSaliente> {
    const { citas, candidatos } = await this.candidatos(barberia, origen.id, fecha);
    const dia = this.dia(barberia, fecha);
    if (!citas.length) return { tipo: "texto", texto: `${intro}Ya no tienes citas ${dia}.` };
    const esDueno = await this.d.directorio.telefonoDueno(barberia.id) === origen.telefono;
    if (!candidatos.length) {
      return { tipo: "botones", cuerpo: `${intro}No tengo otro barbero libre a quien preguntarle por tus citas de ${dia}. ¿Aviso a tus clientes y les propongo otro barbero u otra hora? Cada uno decide con un botón.`,
        botones: [{ id: idBotonReubicar(fecha), titulo: "Avisar a clientes" },
          ...(esDueno ? [] : [{ id: idBotonSoloAdmin(fecha), titulo: "Que lo vea el admin" }]), { id: "eq-libre-no", titulo: "No, sí voy" }] };
    }
    const total = citas.length;
    return { tipo: "lista", cuerpo: `${intro}¿A qué barbero le paso ${total === 1 ? "tu cita" : `tus ${total} citas`} de ${dia}? Le pregunto primero si puede.`,
      textoBoton: "Elegir barbero",
      secciones: [{ titulo: "Barberos", filas: [
        ...candidatos.slice(0, 9).map(({ barbero, libres }) => ({ id: idBotonPasar(fecha, barbero.id), titulo: recortar(barbero.nombre, 24),
          descripcion: libres.size === total ? (total === 1 ? "Libre a esa hora" : `Libre en las ${total}`) : `Libre en ${libres.size} de ${total}` })),
        { id: idBotonReubicar(fecha), titulo: "Que el sistema elija", descripcion: "Le propongo a cada cliente el mejor libre" },
      ] }] };
  }

  /** Le pregunta al barbero elegido si toma las citas, cierra el día del que no viene y le dice qué pasó. */
  async solicitar(barberia: BarberiaMensajeria, origen: Barbero, destinoId: string, fecha: string, motivo: MotivoReubicacion): Promise<MensajeSaliente> {
    const { citas, candidatos } = await this.candidatos(barberia, origen.id, fecha);
    const elegido = candidatos.find((c) => c.barbero.id === destinoId);
    if (!elegido) {
      const pendiente = (await this.d.traspasos.delDia(barberia.id, origen.id, fecha)).find((t) => t.estado === "pendiente");
      if (pendiente) return { tipo: "texto", texto: "Ya le estoy preguntando a un barbero por esas citas. Te aviso cuando responda." };
      return this.elegir(barberia, origen, fecha, "Ese barbero ya no está libre para tus citas. ");
    }
    const traspaso = await this.d.traspasos.crear({ barberiaId: barberia.id, barberoOrigenId: origen.id, barberoDestinoId: destinoId, fecha, motivo });
    if (!traspaso) return { tipo: "texto", texto: "Ya le estoy preguntando a un barbero por esas citas. Te aviso cuando responda." };
    const enviado = await this.d.avisos.aEquipo(barberia, elegido.barbero.telefono!, this.pregunta(barberia, origen.nombre, traspaso, citas, elegido.libres),
      ["Te piden tomar citas", origen.nombre, this.dia(barberia, fecha),
        `${citas.length === 1 ? "1 cita" : `${citas.length} citas`}. Responde «ver solicitud» para ver los detalles.`]).catch(() => false);
    if (!enviado) {
      await this.d.traspasos.cerrar(barberia.id, traspaso.id, "vencido", this.d.reloj.ahora());
      return this.elegir(barberia, origen, fecha, `No pude escribirle a *${primerNombre(elegido.barbero.nombre)}*. `);
    }
    await this.d.cola.encolar(TAREA_VENCE_TRASPASO, { barberiaId: barberia.id, traspasoId: traspaso.id } satisfies DatosVenceTraspaso,
      { ejecutarEn: new Date(+this.d.reloj.ahora() + MINUTOS_RESPUESTA_TRASPASO * 60_000), claveUnica: `traspaso:${traspaso.id}` }).catch(() => {});
    // El día se cierra ya: el barbero no viene, aunque el otro aún no responda. Las citas siguen hasta que cada cliente decida.
    const cerrado = await this.cerrarDia(barberia, origen.id, fecha);
    const nombre = primerNombre(elegido.barbero.nombre);
    return { tipo: "texto", texto: `Le pregunté a *${nombre}* si puede tomar tus citas de ${this.dia(barberia, fecha)}. `
      + `${cerrado ? "Cerré tu agenda de ese día. " : "No pude cerrar tu agenda: revísala en el panel. "}`
      + `Te aviso cuando responda; si no responde en una hora, te pregunto por otro barbero.` };
  }

  private async cerrarDia(barberia: BarberiaMensajeria, barberoId: string, fecha: string): Promise<boolean> {
    const { desde, fin } = this.rango(barberia, fecha);
    try {
      await this.d.bloquear(barberia.id, barberoId, desde, fin);
      return true;
    } catch (error) {
      if (!(error instanceof ErrorReglaNegocio) && !(error instanceof ErrorValidacion)) throw error;
      return false;
    }
  }

  private pregunta(barberia: BarberiaMensajeria, origen: string, t: TraspasoCitas, citas: CitaEquipo[], libres: Set<string>): MensajeSaliente {
    const zona = barberia.zonaHoraria;
    const lineas = citas.slice(0, 12).map((c) => `• ${etiquetaHora(minutoLocal(c.inicio, zona))} · ${c.servicio}${c.cliente ? ` · ${primerNombre(c.cliente)}` : ""}`
      + `${libres.has(c.id) ? "" : " _(a esa hora estás ocupado)_"}`);
    const todas = citas.every((c) => libres.has(c.id));
    return { tipo: "botones",
      cuerpo: `*${origen}* no va a trabajar ${this.dia(barberia, t.fecha)}${textoMotivo(t.motivo)} y quiere pasarte sus citas:\n${lineas.join("\n")}\n\n`
        + `¿Las tomas? Si dices que sí, le pregunto a cada cliente si acepta atenderse contigo${todas ? "" : " (solo en las horas en que estás libre)"}.`,
      botones: [{ id: idBotonTraspaso.si(t.id), titulo: "Sí, las tomo" }, { id: idBotonTraspaso.no(t.id), titulo: "No puedo" }] };
  }

  /** Muestra los botones al barbero que vuelve al chat desde un aviso de plantilla. */
  async pendiente(barberia: BarberiaMensajeria, barberoId: string): Promise<MensajeSaliente | null> {
    const ahora = this.d.reloj.ahora();
    const t = await this.d.traspasos.pendientePara(barberia.id, barberoId, new Date(+ahora - MINUTOS_RESPUESTA_TRASPASO * 60_000));
    if (!t || t.fecha < fechaLocal(ahora, barberia.zonaHoraria)) return null;
    const { desde, fin } = this.rango(barberia, t.fecha);
    const [citas, equipo] = await Promise.all([this.d.agenda.citas(barberia.id, t.barberoOrigenId, desde, fin), this.d.agenda.barberosActivos(barberia.id)]);
    const origen = equipo.find((b) => b.id === t.barberoOrigenId);
    const destino = equipo.find((b) => b.id === barberoId);
    if (!citas.length || !origen || !destino) return null;
    const libres = new Set<string>();
    for (const c of citas) {
      if (destino.servicioIds.includes(c.servicioId) && await this.d.libre(barberia.id, barberoId, c.servicioId, c.inicio, barberia.zonaHoraria).catch(() => false)) libres.add(c.id);
    }
    return this.pregunta(barberia, origen.nombre, t, citas, libres);
  }

  /** El barbero elegido tocó «Sí, las tomo» o «No puedo». Devuelve lo que se le responde a él. */
  async responder(barberia: BarberiaMensajeria, barbero: { id: string; nombre: string }, traspasoId: string, acepta: boolean): Promise<MensajeSaliente> {
    const t = await this.d.traspasos.obtener(barberia.id, traspasoId);
    if (!t || t.barberoDestinoId !== barbero.id) return { tipo: "texto", texto: "No encontré ese pedido." };
    const ahora = this.d.reloj.ahora();
    if (t.fecha < fechaLocal(ahora, barberia.zonaHoraria)
      || !await this.d.traspasos.cerrar(barberia.id, t.id, acepta ? "aceptado" : "rechazado", ahora)) {
      return { tipo: "texto", texto: "Ese pedido ya está vencido o quedó resuelto." };
    }
    const origen = (await this.d.agenda.barberosActivos(barberia.id)).find((b) => b.id === t.barberoOrigenId);
    if (!origen) return { tipo: "texto", texto: "Ese barbero ya no está activo; no moví nada." };
    const conTelefono = { id: origen.id, nombre: origen.nombre, telefono: origen.telefono ?? "" };
    const nombre = primerNombre(barbero.nombre);
    if (!acepta) {
      if (origen.telefono) {
        await this.d.avisos.aEquipo(barberia, origen.telefono, await this.elegir(barberia, conTelefono, t.fecha, `*${nombre}* no puede tomar tus citas. `),
          ["Barbero no puede tomar tus citas", nombre, this.dia(barberia, t.fecha), "Elige a otro barbero"]).catch(() => false);
      }
      return { tipo: "texto", texto: `Listo, le aviso a ${primerNombre(origen.nombre)} para que elija a otro barbero.` };
    }
    const r = await this.d.reubicar.proponer(barberia, conTelefono, t.fecha, t.motivo, { preferidoId: barbero.id, diaCerrado: true });
    if (origen.telefono) {
      await this.d.avisos.aEquipo(barberia, origen.telefono, { tipo: "texto", texto: `✅ *${nombre}* aceptó tomar tus citas.\n\n${r.texto}` },
        ["Barbero aceptó tus citas", nombre, this.dia(barberia, t.fecha), `${r.enviadas} cliente(s) avisados`]).catch(() => false);
    }
    return { tipo: "texto", texto: `¡Gracias, ${nombre}! ${r.enviadas
      ? "Avisé por WhatsApp a los clientes que pude contactar. Cuando alguno acepte, te llega la cita."
      : "No se movió ninguna cita. El equipo puede revisar en el panel a quién falta contactar."}` };
  }

  /** Pasó una hora sin respuesta: se le vuelve a preguntar al que no viene, sin ese barbero, y se avisa al dueño. */
  async vencer({ barberiaId, traspasoId }: DatosVenceTraspaso, barberia: BarberiaMensajeria | null): Promise<boolean> {
    const t = await this.d.traspasos.obtener(barberiaId, traspasoId);
    if (!barberia || !t || !await this.d.traspasos.cerrar(barberiaId, t.id, "vencido", this.d.reloj.ahora())) return false;
    const equipo = await this.d.agenda.barberosActivos(barberiaId);
    const origen = equipo.find((b) => b.id === t.barberoOrigenId);
    const destino = primerNombre(equipo.find((b) => b.id === t.barberoDestinoId)?.nombre ?? "El barbero");
    if (!origen) return false;
    const dia = this.dia(barberia, t.fecha);
    if (origen.telefono) {
      await this.d.avisos.aEquipo(barberia, origen.telefono,
        await this.elegir(barberia, { id: origen.id, nombre: origen.nombre, telefono: origen.telefono }, t.fecha, `*${destino}* no respondió en una hora. `),
        ["Barbero no respondió", destino, dia, "Elige a otro barbero"]).catch(() => false);
    }
    const dueno = await this.d.directorio.telefonoDueno(barberiaId);
    if (dueno && dueno !== origen.telefono) {
      await this.d.avisos.aEquipo(barberia, dueno, { tipo: "texto",
        texto: `*${origen.nombre}* no trabajará ${dia} y le pidió a *${destino}* que tome sus citas, pero no respondió en una hora. Le pedí a ${primerNombre(origen.nombre)} que elija a otro barbero; revisa por si hace falta.` },
      ["Barbero no respondió", `${origen.nombre} → ${destino}`, dia, "Sin respuesta en una hora"]).catch(() => false);
    }
    return true;
  }
}
