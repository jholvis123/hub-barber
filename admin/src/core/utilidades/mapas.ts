/** Clave pública de Google Maps del navegador (restríngela por dominio en Google Cloud). */
const CLAVE = import.meta.env.VITE_GOOGLE_MAPS_KEY ?? "";

export const mapasDisponibles = CLAVE !== "";

let carga: Promise<void> | null = null;

declare global {
  interface Window {
    __mapaPanelListo?: () => void;
  }
}

/** Carga la API de Maps una sola vez. */
export function cargarGoogleMaps(): Promise<void> {
  if (!mapasDisponibles) return Promise.reject(new Error("Falta configurar la clave de Google Maps"));
  if (window.google?.maps?.Map) return Promise.resolve();
  carga ??= new Promise<void>((resolver, rechazar) => {
    window.__mapaPanelListo = () => resolver();
    const script = document.createElement("script");
    const parametros = new URLSearchParams({ key: CLAVE, v: "weekly", language: "es", region: "BO", loading: "async", callback: "__mapaPanelListo" });
    script.src = `https://maps.googleapis.com/maps/api/js?${parametros}`;
    script.async = true;
    script.onerror = () => {
      carga = null;
      script.remove();
      rechazar(new Error("No se pudo cargar el mapa"));
    };
    document.head.appendChild(script);
  });
  return carga;
}

/** Centro por defecto cuando la barbería aún no marcó su punto: plaza 14 de Septiembre, Cochabamba. */
export const CENTRO_INICIAL = { lat: -17.3935, lng: -66.157 };
