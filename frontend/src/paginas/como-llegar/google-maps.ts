/** Clave pública del navegador (restríngela por dominio en Google Cloud). */
export const CLAVE_MAPAS: string = import.meta.env.VITE_GOOGLE_MAPS_KEY ?? "";
/** Opcional: Map ID de Google Cloud para mapa vectorial (permite inclinar y girar en la navegación). */
export const ID_MAPA: string = import.meta.env.VITE_GOOGLE_MAPS_MAP_ID ?? "";

export const mapasDisponibles = CLAVE_MAPAS !== "";

let carga: Promise<void> | null = null;

declare global {
  interface Window {
    __mapaListo?: () => void;
    gm_authFailure?: () => void;
  }
}

/** Carga la API de Maps una sola vez. Falla si no hay clave o Google la rechaza. */
export function cargarGoogleMaps(): Promise<void> {
  if (!mapasDisponibles) return Promise.reject(new Error("El mapa no está configurado"));
  if (window.google?.maps?.Map) return Promise.resolve();
  carga ??= new Promise<void>((resolver, rechazar) => {
    window.__mapaListo = () => resolver();
    window.gm_authFailure = () => rechazar(new Error("Google rechazó la clave del mapa"));
    const script = document.createElement("script");
    const parametros = new URLSearchParams({ key: CLAVE_MAPAS, v: "weekly", language: "es", region: "BO", loading: "async", callback: "__mapaListo" });
    script.src = `https://maps.googleapis.com/maps/api/js?${parametros}`;
    script.async = true;
    script.onerror = () => {
      carga = null;
      script.remove();
      rechazar(new Error("No se pudo cargar el mapa. Revisa tu conexión."));
    };
    document.head.appendChild(script);
  });
  return carga;
}

/** Estilo oscuro para el mapa raster (sin Map ID): calles discretas, sin negocios que distraigan. */
export const ESTILO_OSCURO: google.maps.MapTypeStyle[] = [
  { elementType: "geometry", stylers: [{ color: "#121318" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#7c8190" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#0b0c10" }] },
  { elementType: "labels.icon", stylers: [{ visibility: "off" }] },
  { featureType: "poi", stylers: [{ visibility: "off" }] },
  { featureType: "poi.park", stylers: [{ visibility: "on" }] },
  { featureType: "poi.park", elementType: "geometry", stylers: [{ color: "#0f1d16" }] },
  { featureType: "poi.park", elementType: "labels", stylers: [{ visibility: "off" }] },
  { featureType: "transit", stylers: [{ visibility: "off" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#20222b" }] },
  { featureType: "road", elementType: "geometry.stroke", stylers: [{ color: "#16171d" }] },
  { featureType: "road.arterial", elementType: "geometry", stylers: [{ color: "#262833" }] },
  { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#2c2f3b" }] },
  { featureType: "road.local", elementType: "labels.text.fill", stylers: [{ color: "#5d6270" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#0c1a2a" }] },
  { featureType: "administrative", elementType: "geometry", stylers: [{ visibility: "off" }] },
  { featureType: "landscape.man_made", elementType: "geometry", stylers: [{ color: "#16171d" }] },
];
