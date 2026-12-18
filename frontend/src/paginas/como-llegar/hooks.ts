import { useCallback, useEffect, useRef, useState } from "react";
import type { Punto } from "./geo";

export type EstadoUbicacion = "inactiva" | "buscando" | "activa" | "denegada" | "no-disponible";

export interface Ubicacion {
  estado: EstadoUbicacion;
  posicion: Punto | null;
  /** Hacia dónde se mueve, en grados; null si está quieto o el equipo no lo sabe. */
  rumbo: number | null;
  iniciar(): void;
}

/** Sigue la posición del cliente con el GPS del celular, solo después de que lo pida. */
export function useUbicacion(): Ubicacion {
  const [estado, setEstado] = useState<EstadoUbicacion>("inactiva");
  const [posicion, setPosicion] = useState<Punto | null>(null);
  const [rumbo, setRumbo] = useState<number | null>(null);
  const vigilancia = useRef<number | null>(null);

  const iniciar = useCallback(() => {
    if (!("geolocation" in navigator)) {
      setEstado("no-disponible");
      return;
    }
    if (vigilancia.current !== null) navigator.geolocation.clearWatch(vigilancia.current);
    setEstado((e) => (e === "activa" ? e : "buscando"));
    vigilancia.current = navigator.geolocation.watchPosition(
      (p) => {
        setPosicion({ lat: p.coords.latitude, lng: p.coords.longitude });
        setRumbo(p.coords.heading !== null && !Number.isNaN(p.coords.heading) && (p.coords.speed ?? 0) > 0.5 ? p.coords.heading : null);
        setEstado("activa");
      },
      (e) => setEstado(e.code === e.PERMISSION_DENIED ? "denegada" : "no-disponible"),
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 },
    );
  }, []);

  useEffect(
    () => () => {
      if (vigilancia.current !== null) navigator.geolocation.clearWatch(vigilancia.current);
    },
    [],
  );

  return { estado, posicion, rumbo, iniciar };
}

/** Lee en voz alta con la voz del navegador (si la tiene). */
export function useVoz(activa: boolean) {
  const disponible = typeof window !== "undefined" && "speechSynthesis" in window;
  const decir = useCallback(
    (texto: string) => {
      if (!activa || !disponible) return;
      window.speechSynthesis.cancel();
      const frase = new SpeechSynthesisUtterance(texto);
      frase.lang = "es-ES";
      frase.rate = 1.05;
      window.speechSynthesis.speak(frase);
    },
    [activa, disponible],
  );
  useEffect(() => {
    if (!activa && disponible) window.speechSynthesis.cancel();
  }, [activa, disponible]);
  return { disponible, decir };
}

/** Mantiene la pantalla encendida mientras se navega (si el navegador lo permite). */
export function usePantallaEncendida(activa: boolean) {
  useEffect(() => {
    if (!activa || !("wakeLock" in navigator)) return;
    let bloqueo: WakeLockSentinel | null = null;
    let cancelado = false;
    const pedir = () =>
      navigator.wakeLock.request("screen").then(
        (b) => {
          if (cancelado) void b.release();
          else bloqueo = b;
        },
        () => {},
      );
    void pedir();
    // Al volver a la pestaña el navegador suelta el bloqueo: se pide de nuevo.
    const alVolver = () => document.visibilityState === "visible" && void pedir();
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      cancelado = true;
      document.removeEventListener("visibilitychange", alVolver);
      void bloqueo?.release();
    };
  }, [activa]);
}
