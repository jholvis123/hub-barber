import type { ComponentType } from "react";
import type { PasoFlujo } from "../core/reserva/flujo/flujo";
import type { VarianteTransicion } from "../motion/transiciones/TransicionPasos";

/** Valores visuales de un tema. Se convierten en variables CSS (--t-*). */
export interface TokensTema {
  fondo: string;
  superficie: string;
  superficieAlt: string;
  texto: string;
  textoSuave: string;
  acento: string;
  sobreAcento: string;
  borde: string;
  radio: string;
  fuenteTitulo: string;
  fuenteCuerpo: string;
  transformTitulo: "none" | "uppercase";
  pesoTitulo: string;
  espaciadoTitulo: string;
  /** Color de la barra del navegador en móviles. */
  colorNavegador: string;
}

export interface PropsIntro {
  alTerminar: () => void;
}

export interface ComponentesTema {
  /** Capa de fondo detrás de todo (degradados, partículas...). */
  Fondo: ComponentType;
  /** Animación de entrada con el logo. Debe llamar a alTerminar cuando acaba. */
  Intro: ComponentType<PropsIntro>;
  /** Barra superior: volver, nombre, progreso. */
  Encabezado: ComponentType;
  /** Un componente por paso del flujo. */
  pasos: Record<PasoFlujo, ComponentType>;
}

export interface Tema {
  id: string;
  nombre: string;
  tokens: TokensTema;
  transicion: VarianteTransicion;
  componentes: ComponentesTema;
}

export interface CambiosTema {
  id: string;
  nombre: string;
  tokens?: Partial<TokensTema>;
  transicion?: VarianteTransicion;
  componentes?: Partial<Omit<ComponentesTema, "pasos">> & { pasos?: Partial<Record<PasoFlujo, ComponentType>> };
}

/** Crea un tema heredando de otro: solo se escribe lo que cambia. */
export function extenderTema(base: Tema, cambios: CambiosTema): Tema {
  return {
    id: cambios.id,
    nombre: cambios.nombre,
    tokens: { ...base.tokens, ...cambios.tokens },
    transicion: cambios.transicion ?? base.transicion,
    componentes: {
      ...base.componentes,
      ...cambios.componentes,
      pasos: { ...base.componentes.pasos, ...cambios.componentes?.pasos },
    },
  };
}

/** Variables CSS de los tokens, para el atributo style del contenedor del tema. */
export function variablesCss(tokens: TokensTema): Record<string, string> {
  return {
    "--t-fondo": tokens.fondo,
    "--t-superficie": tokens.superficie,
    "--t-superficie-alt": tokens.superficieAlt,
    "--t-texto": tokens.texto,
    "--t-texto-suave": tokens.textoSuave,
    "--t-acento": tokens.acento,
    "--t-sobre-acento": tokens.sobreAcento,
    "--t-borde": tokens.borde,
    "--t-radio": tokens.radio,
    "--t-fuente-titulo": tokens.fuenteTitulo,
    "--t-fuente-cuerpo": tokens.fuenteCuerpo,
    "--t-transform-titulo": tokens.transformTitulo,
    "--t-peso-titulo": tokens.pesoTitulo,
    "--t-espaciado-titulo": tokens.espaciadoTitulo,
  };
}
