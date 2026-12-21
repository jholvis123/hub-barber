import type { BarberiaPublicaDto } from "../../barberias/dto/barberia-publica.dto.js";
import type { EstadoConversacion } from "../puertos/conversaciones-whatsapp.js";
import type { HechoCatalogo, IntencionCatalogo } from "../puertos/interpretador-conversacion.js";
import { normalizarChat, OPCIONES_CHAT_POR_PAGINA, redactarCredenciales } from "./lenguaje-conversacion.js";

type Servicio = BarberiaPublicaDto["servicios"][number];
const lista = new Intl.ListFormat("es-BO", { type: "conjunction" });
const nombre = (servicio: Servicio) => redactarCredenciales(servicio.nombre).replace(/\s+/g, " ").trim();
const ficha = (servicio: Servicio) => `${nombre(servicio)} — ${servicio.precioTexto} · ${servicio.duracionMin} min`;
const precio = (servicio: Servicio) => `${nombre(servicio)} cuesta ${servicio.precioTexto}`;

export function fundamentarCatalogo(servicios: Servicio[], estado: EstadoConversacion, pregunta: IntencionCatalogo,
  entidades: { servicio?: string; compararCon?: string; presupuesto?: number; catalogoCompleto?: boolean }, mensaje: string) {
  const previo = estado.intercambioCatalogo;
  const mostrados = new Set(previo?.mostrados ?? []);
  const explicito = servicios.find((s) => s.id === entidades.servicio);
  const recordado = servicios.find((s) => s.id === (previo?.referencia ?? estado.servicioId ?? estado.memoria?.servicioId));
  const nombraServicio = explicito && normalizarChat(mensaje).includes(normalizarChat(explicito.nombre));
  const referencia = pregunta === "mas_barato" && !nombraServicio ? recordado : explicito ?? recordado;
  const importe = entidades.presupuesto;
  // Solo se recuerda un presupuesto que aparece literalmente en el turno.
  const presupuestoCentavos = importe !== undefined && [...mensaje.matchAll(/(?<!\d)\d+(?:[.,]\d{1,2})?(?!\d|[.,]\d)/g)]
    .some(([m]) => Number(m.replace(",", ".")) === importe) ? Math.round(importe * 100) : previo?.presupuestoCentavos;

  function hecho(respuesta: HechoCatalogo, base: string, dato?: string, vistos: Servicio[] = [], foco?: Servicio) {
    return { respuesta, base, dato, vistos, foco, intercambio: {
      pregunta, respuesta, mostrados: [...new Set([...mostrados, ...vistos.map((s) => s.id)])].slice(-64),
      referencia: foco?.id ?? referencia?.id, presupuestoCentavos,
    } };
  }

  if (!servicios.length) return hecho("sin_catalogo", "Por ahora no tenemos servicios activos en el catálogo.");
  const unico = servicios.length === 1 ? servicios[0] : undefined;
  const opciones = (tipo: "catalogo" | "alternativas", candidatas: Servicio[]) => {
    const visibles = candidatas.slice(0, OPCIONES_CHAT_POR_PAGINA);
    const dato = lista.format(visibles.map(ficha));
    const inicio = tipo === "alternativas" ? "También tenemos" : "Tenemos";
    return hecho(tipo, `${inicio} ${dato}.${candidatas.length > visibles.length ? " Hay más opciones si quieres verlas." : ""}`,
      dato, visibles, visibles.length === 1 ? visibles[0] : undefined);
  };
  const unicoVisible = (servicio: Servicio) => hecho("unico", `Por ahora solo ofrecemos ${ficha(servicio)}.`, ficha(servicio), [servicio], servicio);
  switch (pregunta) {
    case "servicios":
      if (unico) return hecho("catalogo", `Tenemos ${ficha(unico)}. Es el único servicio activo por ahora.`, ficha(unico), [unico], unico);
      return opciones("catalogo", servicios);
    case "alternativas": {
      if (unico) return mostrados.has(unico.id)
        ? hecho("unico_conocido", "Sí, ese es el único servicio que ofrecemos por ahora.", undefined, [], unico)
        : unicoVisible(unico);
      const alternativas = servicios.filter((s) => !mostrados.has(s.id) && s.id !== referencia?.id);
      return alternativas.length ? opciones("alternativas", alternativas)
        : hecho("sin_mas", "Esas son todas las opciones que tenemos por ahora.");
    }
    case "consultar_servicio":
      if (!explicito) return entidades.catalogoCompleto
        ? hecho("servicio_no_encontrado", "No encuentro ese servicio en el catálogo.")
        : hecho("falta_referencia", "¿Qué servicio tienes en mente?");
      return hecho("precio", `${precio(explicito)}.`, precio(explicito), [explicito], explicito);
    case "precio": {
      const servicio = referencia ?? unico;
      return servicio ? hecho("precio", `${precio(servicio)} y toma unos ${servicio.duracionMin} minutos.`, precio(servicio), [servicio], servicio)
        : hecho("falta_referencia", "¿De qué servicio quieres saber el precio?");
    }
    case "comparar": {
      const otro = servicios.find((s) => s.id === entidades.compararCon);
      if (!referencia || !otro || otro.id === referencia.id) return hecho("falta_comparacion", "¿Qué dos servicios quieres comparar?");
      const dato = lista.format([precio(referencia), precio(otro)]);
      return hecho("comparacion", `Los precios son: ${dato}.`, dato, [referencia, otro], referencia);
    }
    case "mas_barato": {
      const ordenados = [...servicios].sort((a, b) => a.precioCentavos - b.precioCentavos);
      const menor = ordenados.find((s) => !referencia || s.precioCentavos < referencia.precioCentavos);
      if (!menor && referencia) return hecho("sin_menor_precio", "Por ahora no tenemos una opción de menor precio.", undefined, [], referencia);
      if (!menor || (presupuestoCentavos !== undefined && menor.precioCentavos > presupuestoCentavos)) {
        return hecho("fuera_presupuesto", "No tenemos un servicio dentro de ese presupuesto.");
      }
      const dato = `${nombre(menor)}, por ${menor.precioTexto}`;
      return hecho("menor_precio", `La opción más económica es ${dato}.`, dato, [menor], menor);
    }
    case "recomendar": case "recomendar_reserva": {
      const dentro = servicios.filter((s) => presupuestoCentavos === undefined || s.precioCentavos <= presupuestoCentavos);
      if (!dentro.length) return hecho("fuera_presupuesto", "No tenemos un servicio dentro de ese presupuesto.");
      if (!explicito || !dentro.includes(explicito)) {
        return hecho("aclarar_estilo", "¿Buscas algo fácil de mantener o prefieres un cambio de estilo?");
      }
      const dato = `${nombre(explicito)}, por ${explicito.precioTexto}`;
      return hecho("sugerencia", `Una opción es ${dato}. ¿Te gustaría ese servicio?`, dato, [explicito], explicito);
    }
  }
}
