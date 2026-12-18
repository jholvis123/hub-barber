import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Punto } from "./geo";

interface Props {
  mapa: google.maps.Map;
  posicion: Punto;
  children: ReactNode;
  /** Más alto, más arriba (el cliente sobre la ruta, la barbería sobre todo). */
  zIndex?: number;
}

/**
 * Pone contenido React sobre un punto del mapa. El contenedor queda en el punto exacto:
 * cada marcador se centra o se apoya con su propio CSS.
 */
export function MarcadorHtml({ mapa, posicion, children, zIndex = 1 }: Props) {
  const [contenedor] = useState(() => {
    const div = document.createElement("div");
    div.style.position = "absolute";
    return div;
  });
  const posicionRef = useRef(posicion);
  const capaRef = useRef<google.maps.OverlayView | null>(null);

  useEffect(() => {
    const capa = new google.maps.OverlayView();
    capa.onAdd = () => capa.getPanes()?.floatPane.appendChild(contenedor);
    capa.draw = () => {
      const p = capa.getProjection()?.fromLatLngToDivPixel(posicionRef.current);
      if (!p) return;
      contenedor.style.transform = `translate(${p.x}px, ${p.y}px)`;
    };
    capa.onRemove = () => contenedor.remove();
    capa.setMap(mapa);
    capaRef.current = capa;
    return () => capa.setMap(null);
  }, [mapa, contenedor]);

  useEffect(() => {
    contenedor.style.zIndex = String(zIndex);
  }, [contenedor, zIndex]);

  useEffect(() => {
    posicionRef.current = posicion;
    capaRef.current?.draw();
  }, [posicion]);

  return createPortal(children, contenedor);
}
