import type { ReactNode } from "react";
import { Link } from "react-router";

interface Props {
  titulo: ReactNode;
  subtitulo?: ReactNode;
  volver?: { a: string; texto: string };
  acciones?: ReactNode;
  nivel?: "h1" | "h2";
}

export function Encabezado({ titulo, subtitulo, volver, acciones, nivel: Titulo = "h1" }: Props) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {volver && (
          <Link to={volver.a} className="mb-3 inline-block text-sm font-medium text-tinta-suave hover:text-acento">
            ← {volver.texto}
          </Link>
        )}
        <Titulo className={`${Titulo === "h1" ? "panel-titulo" : "font-editorial text-2xl"} break-words`}>{titulo}</Titulo>
        {subtitulo && <div className="mt-2 text-sm leading-relaxed break-words text-tinta-suave">{subtitulo}</div>}
      </div>
      {acciones && <div className="flex flex-wrap gap-2">{acciones}</div>}
    </header>
  );
}
