import { decodificarPolilinea, indiceMasCercano, type Punto } from "./geo";

export type ModoViaje = "WALK" | "DRIVE" | "TWO_WHEELER";

export interface PasoRuta {
  /** "Gira a la derecha hacia Av. Heroínas" */
  instruccion: string;
  /** Segunda línea que a veces agrega Google: "El destino está a la izquierda". */
  detalle: string | null;
  /** TURN_RIGHT, TURN_LEFT, STRAIGHT... (Routes API). */
  maniobra: string;
  fin: Punto;
  /** Índice en ruta.puntos donde termina el paso. */
  indiceFin: number;
}

export interface Ruta {
  modo: ModoViaje;
  puntos: Punto[];
  distancia: number;
  duracion: number;
  pasos: PasoRuta[];
}

interface RespuestaRoutes {
  routes?: {
    distanceMeters?: number;
    duration?: string;
    polyline?: { encodedPolyline?: string };
    legs?: { steps?: { navigationInstruction?: { maneuver?: string; instructions?: string }; endLocation?: { latLng?: { latitude: number; longitude: number } } }[] }[];
  }[];
  error?: { message?: string };
}

const CAMPOS = [
  "routes.distanceMeters",
  "routes.duration",
  "routes.polyline.encodedPolyline",
  "routes.legs.steps.navigationInstruction",
  "routes.legs.steps.endLocation",
].join(",");

/** Ruta con la Routes API de Google, llamada directo desde el navegador con la clave pública. */
export async function calcularRuta(clave: string, origen: Punto, destino: Punto, modo: ModoViaje, signal?: AbortSignal): Promise<Ruta> {
  const latLng = (p: Punto) => ({ location: { latLng: { latitude: p.lat, longitude: p.lng } } });
  const respuesta = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": clave, "X-Goog-FieldMask": CAMPOS },
    body: JSON.stringify({
      origin: latLng(origen),
      destination: latLng(destino),
      travelMode: modo,
      // Con tráfico solo en vehículos; a pie la API no lo admite.
      ...(modo === "WALK" ? {} : { routingPreference: "TRAFFIC_AWARE" }),
      languageCode: "es",
      units: "METRIC",
    }),
  });
  const datos = (await respuesta.json().catch(() => ({}))) as RespuestaRoutes;
  const ruta = datos.routes?.[0];
  if (!respuesta.ok || !ruta?.polyline?.encodedPolyline) {
    throw new Error(respuesta.ok ? "No encontramos una ruta hasta la barbería" : "No pudimos calcular la ruta");
  }
  return armarRuta(modo, ruta);
}

/** Convierte la respuesta de la API en una ruta lista para dibujar y seguir. */
export function armarRuta(modo: ModoViaje, r: NonNullable<RespuestaRoutes["routes"]>[number]): Ruta {
  const puntos = decodificarPolilinea(r.polyline?.encodedPolyline ?? "");
  const pasos: PasoRuta[] = (r.legs ?? []).flatMap((l) => l.steps ?? []).flatMap((s) => {
    const fin = s.endLocation?.latLng;
    if (!fin) return [];
    const punto = { lat: fin.latitude, lng: fin.longitude };
    const [instruccion = "Sigue la ruta", ...resto] = (s.navigationInstruction?.instructions ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
    return [{
      instruccion,
      detalle: resto.length ? resto.join(". ") : null,
      maniobra: s.navigationInstruction?.maneuver ?? "STRAIGHT",
      fin: punto,
      indiceFin: indiceMasCercano(puntos, punto),
    }];
  });
  return {
    modo,
    puntos,
    distancia: r.distanceMeters ?? 0,
    duracion: Number.parseInt(r.duration ?? "0", 10) || 0,
    pasos,
  };
}

/** Paso que toca ahora según el tramo en que va el cliente. */
export function pasoActual(ruta: Ruta, tramo: number): number {
  const i = ruta.pasos.findIndex((p) => p.indiceFin > tramo);
  return i === -1 ? Math.max(0, ruta.pasos.length - 1) : i;
}
