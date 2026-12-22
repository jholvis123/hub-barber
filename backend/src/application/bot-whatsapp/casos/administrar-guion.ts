import { ErrorNoEncontrado, ErrorValidacion } from "../../../domain/compartido/error-dominio.js";
import { fechaLocal, instanteDesdeHoraLocal, sumarDias } from "../../../domain/compartido/zona-horaria.js";
import { datosFaltantes, leerFicha, type FichaBot } from "../../../domain/guion-bot/ficha-bot.js";
import {
  FAMILIAS_GUION, GUION_BASE, VARIABLES_GUION, detectarSituacion, leerContenido, resolverGuion, revisarTexto, type ContenidoGuion,
} from "../../../domain/guion-bot/guion.js";
import type { BarberiaPublicaDto } from "../../barberias/dto/barberia-publica.dto.js";
import type { AlmacenArchivos } from "../../compartido/puertos/almacen-archivos.js";
import type { RegistroAuditoria } from "../../compartido/puertos/registro-auditoria.js";
import type { Reloj } from "../../compartido/puertos/reloj.js";
import type { Actor } from "../../compartido/seguridad/actor.js";
import type { ConsultarDisponibilidad } from "../../disponibilidad/casos/consultar-disponibilidad.js";
import type { MensajeSaliente } from "../mensajes/mensaje-saliente.js";
import { AJUSTES_WHATSAPP, type AjustesWhatsapp } from "../puertos/conexiones-whatsapp.js";
import type { ContextoGuionBarberia, DatosGuion } from "../puertos/datos-guion.js";
import type { RepositorioFichas, RepositorioGuion, RepositorioNoEntendidas, VersionGuion } from "../puertos/repositorio-guion.js";
import { ResponderGuion, buscarHuecos, type FuentesGuion, type Hueco } from "./responder-guion.js";

export interface DependenciasAdministrarGuion {
  guion: RepositorioGuion;
  fichas: RepositorioFichas;
  noEntendidas: RepositorioNoEntendidas;
  datos: DatosGuion;
  /** Catálogo público de una barbería (servicios, barberos, dirección, mapa). */
  catalogo: (barberiaId: string) => Promise<BarberiaPublicaDto | null>;
  ajustes: (barberiaId: string) => Promise<AjustesWhatsapp | null>;
  disponibilidad: Pick<ConsultarDisponibilidad, "ejecutar">;
  archivos: AlmacenArchivos;
  auditoria: RegistroAuditoria;
  reloj: Reloj;
  urlFrontend: string;
}

/** Mensaje de la vista previa, con las fotos ya como URL para el panel. */
export type MensajeVista = MensajeSaliente extends infer M ? M extends { imagen?: unknown } ? Omit<M, "imagen"> & { imagenUrl?: string } : M : never;

export interface VistaPrevia {
  situacion: string;
  variante: string;
  mensaje: MensajeVista | null;
  vacias: string[];
  accion?: string;
}

export interface FallaPrueba {
  situacion: string;
  barberia: string;
  frase?: string;
  problema: string;
}

/** Barberías inventadas con las que se prueba el guion antes de publicarlo. */
const PRUEBA_COMPLETA = "Barbería completa";
const PRUEBA_VACIA = "Barbería sin ficha";
const PRUEBA_APAGADA = "Funciones apagadas";

function barberiaDePrueba(): BarberiaPublicaDto {
  return {
    id: "00000000-0000-4000-8000-000000000001", slug: "ejemplo", nombre: "Barbería de ejemplo", direccion: "Av. Arce 2345, Sopocachi", referencias: "Frente a la plaza Abaroa.",
    ubicacion: { lat: -16.5106, lng: -68.1265 }, fotoEntradaUrl: null, whatsappNumero: null, zonaHoraria: "America/La_Paz", moneda: "BOB",
    tema: { id: "base", marca: {} }, pasosReserva: ["barbero", "servicio", "hora"], estiloServicios: "desplegable", estiloBarberos: "clasico",
    barberos: [
      { id: "b1", nombre: "Diego", especialidad: "Degradados", fotoUrl: null, fotoCuerpoUrl: null, servicioIds: ["s1", "s2"] },
      { id: "b2", nombre: "Kevin", especialidad: "Barba", fotoUrl: null, fotoCuerpoUrl: null, servicioIds: ["s1", "s2"] },
    ],
    servicios: [
      { id: "s1", nombre: "Corte clásico", descripcion: null, precioCentavos: 5000, precioTexto: "Bs 50", duracionMin: 30, media: null },
      { id: "s2", nombre: "Degradado", descripcion: null, precioCentavos: 6000, precioTexto: "Bs 60", duracionMin: 40, media: null },
    ],
  } as BarberiaPublicaDto;
}

const semana = { abre: "09:00", cierra: "20:00" };
const FICHA_COMPLETA: FichaBot = leerFicha({
  horario: { lunes: semana, martes: semana, miercoles: semana, jueves: semana, viernes: semana, sabado: semana, domingo: null },
  feriados: [{ fecha: "2026-12-25", nombre: "Navidad" }], pagos: { efectivo: true, qr: true, tarjeta: false, transferencia: true },
  adelanto: { pide: false }, factura: true, toleranciaMin: 10, sinCita: true, domicilio: false,
  parqueo: "Hay parqueo público a media cuadra.",
  redes: { instagram: "@ejemplo" }, promociones: [{ titulo: "Martes de barba", detalle: "Perfilado a Bs 30", hasta: null }],
});

/** Guion general del bot: lo controla el superadmin; cada barbería pone sus datos en la ficha. */
export class AdministrarGuion {
  private readonly responder = new ResponderGuion();

  constructor(private readonly d: DependenciasAdministrarGuion) {}

  /** El guion como lo ve el editor: el borrador si hay uno, si no lo publicado, con los textos por defecto al lado. */
  async obtener() {
    const [borrador, publicada] = await Promise.all([this.d.guion.borrador(), this.d.guion.publicada()]);
    const contenido = borrador?.contenido ?? publicada?.contenido ?? { situaciones: {} };
    const resuelto = resolverGuion(contenido);
    return {
      borrador: borrador ? this.resumen(borrador) : null,
      publicada: publicada ? this.resumen(publicada) : null,
      contenido,
      familias: FAMILIAS_GUION,
      variables: VARIABLES_GUION,
      situaciones: resuelto.map((s) => {
        const base = GUION_BASE.find((x) => x.id === s.id)!;
        return {
          id: s.id, familia: s.familia, titulo: s.titulo, motor: !!s.motor, soloBoton: !!s.soloBoton, equipo: !!s.equipo,
          activa: s.activa, frases: s.frases, frasesExtra: s.frasesExtra, variables: s.variables,
          variantes: s.variantes.map((v) => {
            const original = base.variantes.find((x) => x.id === v.id)!;
            return { ...v, original: { texto: original.texto, botones: original.botones.map((b) => b.titulo), enlace: original.enlace?.titulo ?? null,
              pie: original.pie ?? null }, editada: !!contenido.situaciones[s.id]?.variantes?.[v.id] };
          }),
        };
      }),
    };
  }

  async guardarBorrador(actor: Actor, crudo: unknown) {
    const contenido = leerContenido(crudo);
    const problemas = this.revisar(contenido);
    if (problemas.length) throw new ErrorValidacion(problemas.slice(0, 5).join(" "));
    const v = await this.d.guion.guardarBorrador(contenido, actor.administradorId);
    await this.d.auditoria.registrar(actor, { accion: "guion-bot.borrador", entidad: "guion-bot", entidadId: String(v.version) });
    return this.resumen(v);
  }

  async descartar(actor: Actor) {
    await this.d.guion.descartarBorrador();
    await this.d.auditoria.registrar(actor, { accion: "guion-bot.descartar", entidad: "guion-bot", entidadId: "borrador" });
  }

  /** Publica el borrador para todas las barberías, solo si pasa las pruebas. */
  async publicar(actor: Actor, nota: string | null) {
    const borrador = await this.d.guion.borrador();
    if (!borrador) throw new ErrorValidacion("No hay cambios sin publicar");
    const pruebas = await this.probar(borrador.contenido);
    if (pruebas.errores.length) throw new ErrorValidacion(`El guion no pasa las pruebas: ${pruebas.errores[0]!.problema}`);
    const v = await this.d.guion.publicar(nota?.trim() || null, actor.administradorId, this.d.reloj.ahora());
    await this.d.auditoria.registrar(actor, { accion: "guion-bot.publicar", entidad: "guion-bot", entidadId: String(v.version),
      detalles: { nota: v.nota } });
    return this.resumen(v);
  }

  async versiones() {
    return (await this.d.guion.historial(30)).map((v) => this.resumen(v));
  }

  /** Copia una versión publicada al borrador (para revisarla y volver a publicarla). */
  async restaurar(actor: Actor, numero: number) {
    const v = await this.d.guion.version(numero);
    if (!v?.publicadaEn) throw new ErrorNoEncontrado("Esa versión no existe");
    const borrador = await this.d.guion.guardarBorrador(v.contenido, actor.administradorId);
    await this.d.auditoria.registrar(actor, { accion: "guion-bot.restaurar", entidad: "guion-bot", entidadId: String(numero) });
    return this.resumen(borrador);
  }

  /**
   * Cómo se ve una situación en el teléfono. Con `barberiaId` usa sus datos reales (catálogo, ficha, agenda);
   * sin ella, la barbería de ejemplo. `contenido` permite ver un cambio antes de guardarlo.
   */
  async previsualizar(entrada: { situacion: string; variante?: string; barberiaId?: string | null; contenido?: unknown }): Promise<VistaPrevia> {
    const contenido = entrada.contenido !== undefined ? leerContenido(entrada.contenido)
      : (await this.d.guion.borrador())?.contenido ?? (await this.d.guion.publicada())?.contenido ?? { situaciones: {} };
    const s = resolverGuion(contenido).find((x) => x.id === entrada.situacion);
    if (!s || s.motor) throw new ErrorNoEncontrado("Esa situación no tiene vista previa");
    const ahora = this.d.reloj.ahora();
    const real = entrada.barberiaId ? await this.d.catalogo(entrada.barberiaId) : null;
    if (entrada.barberiaId && !real) throw new ErrorNoEncontrado("La barbería no existe");
    const barberia = real ?? barberiaDePrueba();
    const ajustes = real ? await this.d.ajustes(real.id) ?? AJUSTES_WHATSAPP : AJUSTES_WHATSAPP;
    const contexto = real ? await this.d.datos.contexto(real.id)
      : { ficha: FICHA_COMPLETA, fotoLocal: null, fotosTrabajos: [], fotosBarbero: {}, barberos: 2, sellos: true };
    const fuentes = this.fuentesEjemplo(barberia, contenido, contexto, ahora, !!real);
    const variante = entrada.variante ?? s.variantes[0]?.id;
    if (s.equipo) {
      const valores = await this.valoresEquipo(barberia, ahora);
      const mensaje = this.responder.equipo(contenido, s.id, variante ?? "", valores, { urlPanel: "https://panel" });
      return { situacion: s.id, variante: variante ?? "", mensaje: mensaje ? this.vista(mensaje) : null, vacias: [] };
    }
    const salida = await this.responder.situacion({ barberia, ajustes, ahora, nombre: "Carlos Rojas", texto: s.frases[0] ?? "",
      noTexto: s.id === "no_texto" ? (variante === "audio" ? "audio" : "otro") : s.id === "foto_referencia" ? "imagen" : undefined,
      nueva: true, fuentes }, s, variante);
    if (!salida) return { situacion: s.id, variante: variante ?? "", mensaje: null, vacias: [] };
    return { situacion: s.id, variante: salida.variante, mensaje: salida.mensaje ? this.vista(salida.mensaje) : null, vacias: salida.vacias,
      ...(salida.accion && { accion: salida.accion }) };
  }

  /**
   * Prueba cada frase de ejemplo en tres barberías inventadas: que llegue a su situación, que no queden variables
   * sin dato (salvo «falta el dato», que es justamente eso) y que respete los límites de WhatsApp.
   */
  async probar(crudo?: unknown) {
    const contenido = crudo !== undefined ? leerContenido(crudo)
      : (await this.d.guion.borrador())?.contenido ?? (await this.d.guion.publicada())?.contenido ?? { situaciones: {} };
    const guion = resolverGuion(contenido);
    const errores: FallaPrueba[] = [];
    const avisos: FallaPrueba[] = [];
    let casos = 0;
    // Un día hábil a las 15:00 en La Paz, para que el resultado no dependa de la hora en que se corre.
    const ahora = instanteDesdeHoraLocal(proximoMartes(fechaLocal(this.d.reloj.ahora(), "America/La_Paz")), 15 * 60, "America/La_Paz");
    const apagadas: AjustesWhatsapp = { ...AJUSTES_WHATSAPP, funciones: Object.fromEntries(Object.keys(AJUSTES_WHATSAPP.funciones).map((k) => [k, false])) as AjustesWhatsapp["funciones"] };
    const escenarios: { nombre: string; ficha: FichaBot; ajustes: AjustesWhatsapp }[] = [
      { nombre: PRUEBA_COMPLETA, ficha: FICHA_COMPLETA, ajustes: AJUSTES_WHATSAPP },
      { nombre: PRUEBA_VACIA, ficha: leerFicha({}), ajustes: AJUSTES_WHATSAPP },
      { nombre: PRUEBA_APAGADA, ficha: FICHA_COMPLETA, ajustes: apagadas },
    ];
    const barberia = barberiaDePrueba();
    for (const s of guion.filter((x) => !x.motor && !x.equipo)) {
      for (const v of s.variantes) {
        for (const p of revisarTexto(s, v.texto)) errores.push({ situacion: s.id, barberia: "—", problema: `${v.nombre}: ${p}` });
        for (const b of v.botones) if ([...b.titulo].length > 20) errores.push({ situacion: s.id, barberia: "—", problema: `El botón «${b.titulo}» pasa de 20 letras` });
      }
      if (!s.activa) continue;
      const frases = [...s.frases, ...s.frasesExtra];
      for (const frase of frases) {
        casos++;
        const detectada = detectarSituacion(frase, guion);
        if (detectada?.id !== s.id && s.id !== "volver") {
          avisos.push({ situacion: s.id, barberia: "—", frase, problema: `Llega a «${detectada?.titulo ?? "el motor de citas"}»` });
        }
      }
      for (const e of escenarios) {
        casos++;
        const contexto: ContextoGuionBarberia = { ficha: e.ficha, fotoLocal: null, fotosTrabajos: [], fotosBarbero: {}, barberos: 2, sellos: true };
        // La barbería sin ficha tampoco cargó referencias en su Ubicación.
        const barberiaEscenario = e.nombre === PRUEBA_VACIA ? { ...barberia, referencias: null } : barberia;
        const salida = await this.responder.situacion({ barberia: barberiaEscenario, ajustes: e.ajustes, ahora, nombre: "Carlos", texto: frases[0] ?? "",
          noTexto: s.id === "no_texto" ? "audio" : s.id === "foto_referencia" ? "imagen" : undefined, nueva: true, respeto: 0,
          fuentes: this.fuentesEjemplo(barberiaEscenario, contenido, contexto, ahora, false) }, s).catch((error: unknown) => {
          errores.push({ situacion: s.id, barberia: e.nombre, problema: `Falló al responder: ${error instanceof Error ? error.message : "error"}` });
          return null;
        });
        if (!salida) continue;
        if (salida.vacias.length) errores.push({ situacion: s.id, barberia: e.nombre, problema: `Quedó sin dato: {${salida.vacias.join("}, {")}} en «${salida.variante}»` });
        const m = salida.mensaje;
        const cuerpo = m?.tipo === "texto" ? m.texto : m && "cuerpo" in m ? m.cuerpo : "";
        if ([...cuerpo].length > 1024) errores.push({ situacion: s.id, barberia: e.nombre, problema: "El mensaje pasa de 1024 letras" });
        if (e.nombre === PRUEBA_APAGADA && m?.tipo === "botones" && m.botones.some((b) => b.id === "m:reservar" || b.id === "m:servicios")) {
          errores.push({ situacion: s.id, barberia: e.nombre, problema: "Ofrece una función que la barbería apagó" });
        }
      }
    }
    return { casos, errores, avisos };
  }

  // ── preguntas que el bot no entendió ──

  noEntendidas() {
    return this.d.noEntendidas.grupos(100);
  }

  /** Suma la pregunta a las frases de una situación (en el borrador) y la saca de la bandeja. */
  async asignar(actor: Actor, normalizado: string, situacionId: string, frase: string) {
    const s = GUION_BASE.find((x) => x.id === situacionId);
    if (!s || s.motor || s.equipo || s.soloBoton) throw new ErrorValidacion("Elige una situación del guion que el cliente pueda escribir");
    const actual = (await this.d.guion.borrador())?.contenido ?? (await this.d.guion.publicada())?.contenido ?? { situaciones: {} };
    const previa = actual.situaciones[situacionId] ?? {};
    const texto = frase.trim().slice(0, 160);
    const extra = [...new Set([...(previa.frasesExtra ?? []), texto])].slice(-200);
    const contenido: ContenidoGuion = { situaciones: { ...actual.situaciones, [situacionId]: { ...previa, frasesExtra: extra } } };
    await this.d.guion.guardarBorrador(contenido, actor.administradorId);
    const marcadas = await this.d.noEntendidas.marcar(normalizado, "asignada", situacionId);
    await this.d.auditoria.registrar(actor, { accion: "guion-bot.asignar-pregunta", entidad: "guion-bot", entidadId: situacionId, detalles: { frase: texto } });
    return { marcadas };
  }

  async ignorar(actor: Actor, normalizado: string) {
    const marcadas = await this.d.noEntendidas.marcar(normalizado, "ignorada", null);
    await this.d.auditoria.registrar(actor, { accion: "guion-bot.ignorar-pregunta", entidad: "guion-bot", entidadId: normalizado.slice(0, 60) });
    return { marcadas };
  }

  // ── ficha de cada barbería ──

  async ficha(barberiaId: string) {
    const f = await this.d.fichas.leer(barberiaId);
    if (!f) throw new ErrorNoEncontrado("La barbería no existe");
    const ficha = leerFicha(f.ficha);
    return { barberiaId, nombre: f.nombre, direccion: f.direccion, referencias: f.referencias, ubicacion: f.ubicacion, ficha, faltantes: datosFaltantes(ficha, f.direccion, f.referencias) };
  }

  async guardarFicha(actor: Actor, barberiaId: string, crudo: unknown) {
    const f = await this.d.fichas.leer(barberiaId);
    if (!f) throw new ErrorNoEncontrado("La barbería no existe");
    const ficha = leerFicha(crudo);
    await this.d.fichas.guardar(barberiaId, ficha);
    await this.d.auditoria.registrar(actor, { accion: "barberia.ficha-bot", entidad: "barberia", entidadId: barberiaId, barberiaId });
    return { barberiaId, nombre: f.nombre, direccion: f.direccion, referencias: f.referencias, ubicacion: f.ubicacion, ficha, faltantes: datosFaltantes(ficha, f.direccion, f.referencias) };
  }

  /** Qué barberías no tienen los datos obligatorios: el superadmin las ve marcadas. */
  async estadoFichas() {
    return (await this.d.fichas.todas()).map((f) => {
      const faltantes = datosFaltantes(leerFicha(f.ficha), f.direccion, f.referencias);
      return { barberiaId: f.barberiaId, nombre: f.nombre, faltantes: faltantes.obligatorios, opcionales: faltantes.opcionales.length,
        lista: faltantes.obligatorios.length === 0 };
    });
  }

  // ── internos ──

  private resumen(v: VersionGuion) {
    return { version: v.version, nota: v.nota, publicadaEn: v.publicadaEn?.toISOString() ?? null, actualizadoEn: v.actualizadoEn.toISOString(),
      cambios: Object.keys(v.contenido.situaciones).length };
  }

  private revisar(contenido: ContenidoGuion): string[] {
    const problemas: string[] = [];
    for (const s of resolverGuion(contenido)) {
      for (const v of s.variantes) {
        if (!v.texto.trim() && v.accion !== "silencio") problemas.push(`«${s.titulo} · ${v.nombre}» no puede quedar vacío.`);
        for (const p of revisarTexto(s, v.texto)) problemas.push(`«${s.titulo} · ${v.nombre}»: ${p}`);
        if (v.pie) for (const p of revisarTexto(s, v.pie)) problemas.push(`«${s.titulo} · ${v.nombre}» (pie): ${p}`);
      }
    }
    return problemas;
  }

  /** Datos de muestra para la vista previa: la agenda real si hay barbería; una cita y una visita inventadas. */
  private fuentesEjemplo(barberia: BarberiaPublicaDto, contenido: ContenidoGuion, contexto: ContextoGuionBarberia, ahora: Date, real: boolean): FuentesGuion {
    const barbero = barberia.barberos[0];
    const servicio = barberia.servicios.find((x) => barbero?.servicioIds.includes(x.id)) ?? barberia.servicios[0];
    const enDosHoras = new Date(+ahora + 2 * 3_600_000);
    const hueco: Hueco[] = barbero ? [{ fecha: fechaLocal(new Date(+ahora + 20 * 60_000), barberia.zonaHoraria), hora: "15:20",
      inicio: new Date(+ahora + 20 * 60_000), barberoId: barbero.id, barbero: barbero.nombre }] : [];
    const segundo = barberia.barberos[1];
    return {
      contenido, contexto,
      citas: async () => barbero && servicio ? [{ id: "00000000-0000-4000-8000-0000000000aa", inicio: enDosHoras,
        servicio: { nombre: servicio.nombre }, barbero: { nombre: barbero.nombre } }] : [],
      ultimaVisita: async () => barbero && servicio ? { servicioId: servicio.id, servicio: servicio.nombre, barberoId: barbero.id, barbero: barbero.nombre,
        en: new Date(+ahora - 21 * 86_400_000) } : null,
      sellos: async () => ({ nombre: "Carlos", telefono: "+59170000000", sellos: 3, meta: 6, faltan: 3, premio: "un corte gratis", premioListo: false }),
      huecos: async (dias, todos) => {
        if (real) return buscarHuecos(this.d.disponibilidad, barberia, ahora, dias, todos);
        return todos && segundo ? [...hueco, { ...hueco[0]!, barberoId: segundo.id, barbero: segundo.nombre }] : hueco;
      },
      enlaceReserva: async (pre) => {
        const url = new URL(`/${barberia.slug}`, this.d.urlFrontend);
        if (pre?.barberoId) url.searchParams.set("barbero", pre.barberoId);
        if (pre?.servicioId) url.searchParams.set("servicio", pre.servicioId);
        return url.href;
      },
    };
  }

  private async valoresEquipo(barberia: BarberiaPublicaDto, ahora: Date): Promise<Record<string, string>> {
    const hoy = fechaLocal(ahora, barberia.zonaHoraria);
    return {
      "equipo.barbero": barberia.barberos[0]?.nombre ?? "Diego", "equipo.cantidad": "3 citas",
      "equipo.citas": `• 09:00 ${barberia.servicios[0]?.nombre ?? "Corte"} — Carlos\n• 11:30 ${barberia.servicios[1]?.nombre ?? "Degradado"} — Luis\n• 16:00 ${barberia.servicios[0]?.nombre ?? "Corte"} — Andrés`,
      "equipo.libre": "10:00–11:30, 12:10–16:00", "equipo.cliente": "Carlos", "cita.hora": "15:00", "cita.servicio": barberia.servicios[0]?.nombre ?? "Corte",
      "equipo.desde": "14:00", "equipo.hasta": "20:00", "equipo.afectadas": "Tienes 1 cita en ese horario; les mandaré un enlace para elegir otra hora.",
      fecha: hoy,
    };
  }

  /** Mensaje para el panel: la foto del almacén pasa a URL. */
  private vista(m: MensajeSaliente): MensajeVista {
    if ((m.tipo === "botones" || m.tipo === "enlace") && m.imagen) {
      const { imagen, ...resto } = m;
      return { ...resto, ...(!(imagen instanceof Uint8Array) && { imagenUrl: this.d.archivos.urlPublica(imagen.clave) }) } as MensajeVista;
    }
    return m as MensajeVista;
  }
}

function proximoMartes(hoy: string): string {
  for (let i = 0; i < 7; i++) {
    const f = sumarDias(hoy, i);
    if (new Date(`${f}T12:00:00Z`).getUTCDay() === 2) return f;
  }
  return hoy;
}
