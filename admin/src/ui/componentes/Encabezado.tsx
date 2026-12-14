import type { ReactNode } from "react";
import { Link } from "react-router";

interface Props {
  titulo: ReactNode;
  subtitulo?: ReactNode;
  volver?: { a: string; texto: string };
  acciones?: ReactNode;
}

export function Encabezado({ titulo, subtitulo, volver, acciones }: Props) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        {volver && (
          <Link to={volver.a} className="mb-1 inline-block text-xs font-medium text-tinta-tenue hover:text-tinta">
            ← {volver.texto}
          </Link>
        )}
        <h1 className="text-2xl font-semibold tracking-tight">{titulo}</h1>
        {subtitulo && <div className="mt-1 text-sm text-tinta-suave">{subtitulo}</div>}
      </div>
      {acciones && <div className="flex flex-wrap gap-2">{acciones}</div>}
    </header>
  );
}
