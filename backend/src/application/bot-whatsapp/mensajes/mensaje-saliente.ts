/** Mensajes que el sistema sabe enviar. */
export interface BotonRespuesta {
  id: string;
  /** WhatsApp corta en 20 caracteres. */
  titulo: string;
}

/** Foto guardada en el almacén de archivos (foto de la entrada, de un servicio o de un barbero). */
export interface ImagenAlmacen {
  /** Clave del archivo en el almacén, no su URL. */
  clave: string;
  /** Color sobre el que se aplanan las zonas transparentes (un retrato recortado). */
  fondo?: string;
}

/** Imagen de cabecera: bytes ya generados (la tarjeta de la cita) o una foto del almacén. */
export type ImagenSaliente = Uint8Array | ImagenAlmacen;

export interface FilaLista {
  id: string;
  /** WhatsApp corta en 24 caracteres. */
  titulo: string;
  /** WhatsApp corta en 72 caracteres. */
  descripcion?: string;
}

export interface SeccionLista {
  /** WhatsApp corta en 24 caracteres. */
  titulo?: string;
  filas: FilaLista[];
}

export type MensajeSaliente =
  | { tipo: "texto"; texto: string }
  | { tipo: "imagen"; cuerpo: string; imagen: ImagenSaliente }
  /** Texto con un botón que abre una URL (ej. "Reservar cita") y, opcional, una imagen arriba. */
  | { tipo: "enlace"; cuerpo: string; textoBoton: string; url: string; pie?: string; imagen?: ImagenSaliente }
  /** Texto con hasta 3 botones de respuesta y, opcional, una imagen arriba. */
  | { tipo: "botones"; cuerpo: string; botones: BotonRespuesta[]; imagen?: ImagenSaliente; pie?: string }
  /** Texto con un botón que abre una lista de hasta 10 opciones. La lista no admite imagen. */
  | { tipo: "lista"; cuerpo: string; textoBoton: string; secciones: SeccionLista[]; encabezado?: string; pie?: string }
  /** Plantilla aprobada por Meta (para escribir fuera de las 24 h). Imagen y botones solo si la plantilla los tiene. */
  | { tipo: "plantilla"; nombre: string; idioma: string; parametros: string[]; imagen?: ImagenSaliente; botones?: BotonPlantilla[] };

/** Lo variable de cada botón de la plantilla, en el orden en que la plantilla los define. */
export type BotonPlantilla =
  /** Botón de enlace con URL dinámica: lo que va después de la parte fija que aprobó Meta. */
  | { tipo: "url"; sufijo: string }
  /** Respuesta rápida: llega de vuelta como un botón tocado con este id. */
  | { tipo: "respuesta"; id: string };

export function comoTexto(m: MensajeSaliente): MensajeSaliente {
  if (m.tipo === "enlace") return { tipo: "texto", texto: `${m.cuerpo}\n\n${m.textoBoton}: ${m.url}` };
  if (m.tipo === "botones" || m.tipo === "lista") return { tipo: "texto", texto: m.pie ? `${m.cuerpo}\n\n_${m.pie}_` : m.cuerpo };
  if (m.tipo === "imagen") return { tipo: "texto", texto: m.cuerpo };
  return m;
}

export function esImagenAlmacen(imagen: ImagenSaliente | undefined): imagen is ImagenAlmacen {
  return !!imagen && !(imagen instanceof Uint8Array);
}

/** Recorta al límite de WhatsApp sin partir un emoji ni dejar espacios al final. */
export function recortar(texto: string, maximo: number): string {
  const letras = [...texto.trim()];
  return letras.length <= maximo ? letras.join("") : `${letras.slice(0, maximo - 1).join("").trimEnd()}…`;
}

/**
 * Aplica los límites de WhatsApp a botones y listas: 3 botones de 20 caracteres, 10 filas de 24 + 72,
 * cuerpo de 1024 y pie de 60. Recorta en lugar de fallar, porque Meta rechaza el mensaje entero.
 */
export function ajustarLimites(m: MensajeSaliente): MensajeSaliente {
  const pie = (texto?: string) => texto ? { pie: recortar(texto, 60) } : {};
  switch (m.tipo) {
    case "imagen":
      return { ...m, cuerpo: recortar(m.cuerpo, 1024) };
    case "botones":
      return { ...m, cuerpo: recortar(m.cuerpo, 1024), ...pie(m.pie),
        botones: m.botones.slice(0, 3).map((b) => ({ id: b.id.slice(0, 256), titulo: recortar(b.titulo, 20) })) };
    case "enlace":
      return { ...m, cuerpo: recortar(m.cuerpo, 1024), textoBoton: recortar(m.textoBoton, 20), ...pie(m.pie) };
    case "lista": {
      let restantes = 10;
      const secciones = m.secciones.map((s) => {
        const filas = s.filas.slice(0, Math.max(0, restantes)).map((f) => ({
          id: f.id.slice(0, 200), titulo: recortar(f.titulo, 24), ...(f.descripcion ? { descripcion: recortar(f.descripcion, 72) } : {}),
        }));
        restantes -= filas.length;
        return { ...(s.titulo ? { titulo: recortar(s.titulo, 24) } : {}), filas };
      }).filter((s) => s.filas.length);
      return { ...m, cuerpo: recortar(m.cuerpo, 1024), textoBoton: recortar(m.textoBoton, 20), secciones,
        ...(m.encabezado ? { encabezado: recortar(m.encabezado, 60) } : {}), ...pie(m.pie) };
    }
    default:
      return m;
  }
}
