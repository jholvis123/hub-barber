import { useEffect, useRef } from "react";
import { useMovimientoReducido } from "../hooks/use-movimiento-reducido";

interface Props {
  color: string;
  cantidad?: number;
  className?: string;
}

/** Partículas flotando hacia arriba sobre un canvas (fondo del tema oscuro). Ligero: sin librerías. */
export function Particulas({ color, cantidad = 40, className }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const reducido = useMovimientoReducido();

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const escala = Math.min(window.devicePixelRatio || 1, 2);
    const ajustar = () => {
      canvas.width = canvas.clientWidth * escala;
      canvas.height = canvas.clientHeight * escala;
    };
    ajustar();
    window.addEventListener("resize", ajustar);

    const particulas = Array.from({ length: cantidad }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 0.6 + Math.random() * 1.8,
      v: 0.00015 + Math.random() * 0.0005,
      fase: Math.random() * Math.PI * 2,
    }));

    // Permite pasar "var(--t-acento)": se resuelve al color real del tema.
    const variable = /^var\((--[\w-]+)\)$/.exec(color)?.[1];
    const colorReal = variable ? getComputedStyle(canvas).getPropertyValue(variable).trim() || "#ffffff" : color;

    let cuadro = 0;
    const dibujar = (t: number) => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = colorReal;
      for (const p of particulas) {
        if (!reducido) {
          p.y -= p.v;
          if (p.y < -0.02) { p.y = 1.02; p.x = Math.random(); }
        }
        const x = (p.x + Math.sin(t / 2000 + p.fase) * 0.01) * canvas.width;
        ctx.globalAlpha = 0.25 + 0.5 * Math.abs(Math.sin(t / 1500 + p.fase));
        ctx.beginPath();
        ctx.arc(x, p.y * canvas.height, p.r * escala, 0, Math.PI * 2);
        ctx.fill();
      }
      if (!reducido) cuadro = requestAnimationFrame(dibujar);
    };
    cuadro = requestAnimationFrame(dibujar);

    return () => {
      cancelAnimationFrame(cuadro);
      window.removeEventListener("resize", ajustar);
    };
  }, [color, cantidad, reducido]);

  return <canvas ref={ref} className={className} aria-hidden />;
}
