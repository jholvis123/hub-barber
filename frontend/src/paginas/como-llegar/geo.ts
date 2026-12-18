/** Cálculos de mapa sin depender de Google: distancias, rumbos y avance sobre una ruta. */
export interface Punto {
  lat: number;
  lng: number;
}

const RADIO_TIERRA = 6_371_000;
const rad = (g: number) => (g * Math.PI) / 180;

/** Distancia en metros (haversine). */
export function distancia(a: Punto, b: Punto): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * RADIO_TIERRA * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Rumbo de a hacia b, en grados (0 = norte, 90 = este). */
export function rumbo(a: Punto, b: Punto): number {
  const y = Math.sin(rad(b.lng - a.lng)) * Math.cos(rad(b.lat));
  const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lng - a.lng));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/** Decodifica una polilínea codificada de Google (precisión 5). */
export function decodificarPolilinea(texto: string): Punto[] {
  const puntos: Punto[] = [];
  let i = 0;
  let lat = 0;
  let lng = 0;
  const leer = () => {
    let resultado = 0;
    let desplazamiento = 0;
    let byte: number;
    do {
      byte = texto.charCodeAt(i++) - 63;
      resultado |= (byte & 0x1f) << desplazamiento;
      desplazamiento += 5;
    } while (byte >= 0x20 && i < texto.length);
    return resultado & 1 ? ~(resultado >> 1) : resultado >> 1;
  };
  while (i < texto.length) {
    lat += leer();
    lng += leer();
    puntos.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return puntos;
}

export interface PosicionEnRuta {
  /** Índice del tramo (entre puntos[i] y puntos[i+1]) más cercano. */
  tramo: number;
  /** Punto de la ruta más cercano a la posición. */
  punto: Punto;
  /** Metros de la posición a la ruta: si crece mucho, el cliente se desvió. */
  desvio: number;
  /** Metros que faltan, siguiendo la ruta. */
  restante: number;
}

/** Proyecta la posición sobre la ruta y mide lo que falta. Aproximación plana: vale para tramos urbanos. */
export function ubicarEnRuta(puntos: Punto[], pos: Punto): PosicionEnRuta {
  if (puntos.length === 0) return { tramo: 0, punto: pos, desvio: 0, restante: 0 };
  if (puntos.length === 1) {
    const unico = puntos[0]!;
    return { tramo: 0, punto: unico, desvio: distancia(pos, unico), restante: 0 };
  }
  let mejor = { tramo: 0, punto: puntos[0]!, desvio: Infinity };
  const escalaLng = Math.cos(rad(pos.lat));
  for (let i = 0; i < puntos.length - 1; i++) {
    const a = puntos[i]!;
    const b = puntos[i + 1]!;
    const dx = (b.lng - a.lng) * escalaLng;
    const dy = b.lat - a.lat;
    const largo2 = dx * dx + dy * dy;
    const t = largo2 === 0 ? 0 : Math.max(0, Math.min(1, (((pos.lng - a.lng) * escalaLng) * dx + (pos.lat - a.lat) * dy) / largo2));
    const punto = { lat: a.lat + dy * t, lng: a.lng + (b.lng - a.lng) * t };
    const d = distancia(pos, punto);
    if (d < mejor.desvio) mejor = { tramo: i, punto, desvio: d };
  }
  let restante = distancia(mejor.punto, puntos[mejor.tramo + 1]!);
  for (let i = mejor.tramo + 1; i < puntos.length - 1; i++) restante += distancia(puntos[i]!, puntos[i + 1]!);
  return { tramo: mejor.tramo, punto: mejor.punto, desvio: mejor.desvio, restante };
}

/** Índice del punto de la ruta más cercano a p (para ubicar dónde termina cada indicación). */
export function indiceMasCercano(puntos: Punto[], p: Punto): number {
  let mejor = 0;
  let menor = Infinity;
  puntos.forEach((q, i) => {
    const d = distancia(p, q);
    if (d < menor) {
      menor = d;
      mejor = i;
    }
  });
  return mejor;
}

/** "350 m" / "1,2 km". */
export function textoDistancia(metros: number): string {
  if (metros < 1000) return `${Math.max(10, Math.round(metros / 10) * 10)} m`;
  return `${(metros / 1000).toFixed(1).replace(".", ",")} km`;
}

/** "4 min" / "1 h 05 min". */
export function textoDuracion(segundos: number): string {
  const minutos = Math.max(1, Math.round(segundos / 60));
  if (minutos < 60) return `${minutos} min`;
  return `${Math.floor(minutos / 60)} h ${String(minutos % 60).padStart(2, "0")} min`;
}
