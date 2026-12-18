import { NavLink } from "react-router";

export interface Pestana {
  a: string;
  texto: string;
  fin?: boolean;
}

/** Pestañas que son rutas: se pueden compartir y el botón atrás funciona. */
export function Pestanas({ pestanas }: { pestanas: Pestana[] }) {
  return (
    <nav className="flex flex-wrap gap-1 border-b border-linea" aria-label="Secciones de la barbería">
      {pestanas.map((p) => (
        <NavLink
          key={p.a}
          to={p.a}
          end={p.fin}
          className={({ isActive }) =>
            `-mb-px border-b-2 px-3 py-2.5 text-sm font-medium transition-colors ${
              isActive ? "border-acento bg-acento-suave/45 font-semibold text-acento-oscuro" : "border-transparent text-tinta-suave hover:text-tinta"
            }`
          }
        >
          {p.texto}
        </NavLink>
      ))}
    </nav>
  );
}
