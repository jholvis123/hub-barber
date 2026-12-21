import { Suspense, type ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router";
import { Cargando } from "../ui/componentes/Estados";

const iconos = {
  locales: "M4 10v10h16V10M3 10l2-6h14l2 6M3 10h18M9 20v-6h6v6",
  actividad: "M3 12h4l3-7 4 14 3-7h4",
  privacidad: "M12 22s7-3 7-9V5l-7-3-7 3v8c0 6 7 9 7 9z M9 12l2 2 4-4",
  cuenta: "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  hoy: "M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  agenda: "M8 3v3m8-3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z",
  equipo: "M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1m18 0v-1a4 4 0 0 0-3-3.9M13.5 7.5a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  servicios: "M6 6l12 12M6 18 18 6M8 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm0 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z",
  clientes: "M8 6h10M8 11h10M8 16h10M4 6h.01M4 11h.01M4 16h.01",
  chat: "M4 4h16v12H9l-5 4zM8 8h8m-8 4h6",
  ajustes: "M4 6h10m4 0h2M4 12h4m4 0h8M4 18h12m4 0h0M16 4v4M10 10v4M18 16v4",
  salir: "M10 4H5v16h5m4-12 4 4-4 4m-5-4h10",
  usuarios: "M15 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M12.5 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM19 8v6m3-3h-6",
  caja: "M3 7h18v12H3zM3 11h18M7 15h3",
  externo: "M8 16 17 7M8 7h9v9",
};

export function IconoPanel({ nombre, className = "size-5" }: { nombre: keyof typeof iconos; className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
      strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d={iconos[nombre]} />
    </svg>
  );
}

export interface EnlacePanel {
  a: string;
  texto: string;
  icono: keyof typeof iconos;
  fin?: boolean;
}

interface Props {
  titulo: string;
  ambito: string;
  inicio: string;
  enlaces: EnlacePanel[];
  acciones?: ReactNode;
  pie?: ReactNode;
  /** Celular en cualquier pantalla (equipo de la barbería); si no, barra lateral desde escritorio (superadmin). */
  movil?: boolean;
  ancho?: boolean;
  children: ReactNode;
}

export function EstructuraPanel({ titulo, ambito, inicio, enlaces, acciones, pie, movil = false, ancho = false, children }: Props) {
  const { pathname } = useLocation();
  const seccion = enlaces.find(({ a, fin }) => pathname === a || (!fin && pathname.startsWith(`${a}/`)));
  const identidad = (
    <Link to={inicio} className="flex min-w-0 items-center gap-3">
      {movil ? (
        <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-2xl bg-acento font-editorial text-xl text-sobre-acento">
          {titulo.trim().charAt(0).toUpperCase()}
        </span>
      ) : (
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-acento text-sobre-acento">
          <IconoPanel nombre="servicios" />
        </span>
      )}
      <span className="min-w-0">
        <span className="block truncate text-xs font-medium opacity-75">{ambito}</span>
        <span className="block truncate text-base font-semibold">{titulo}</span>
      </span>
    </Link>
  );

  return (
    <div className={`${movil ? "panel-movil" : "panel-marco"}${ancho ? " panel-ancho" : ""}`}>
      <a href="#contenido" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-tarjeta focus:px-4 focus:py-3">Saltar al contenido</a>
      <aside className={movil ? undefined : "panel-lateral"}>
        {!movil && <div className="hidden px-2 lg:block">{identidad}</div>}
        <nav aria-label="Secciones del panel" className="panel-nav">
          <ul className="panel-enlaces">
            {enlaces.map(({ a, texto, fin, icono }) => (
              <li key={a} className="min-w-0">
                <NavLink to={a} end={fin} className="panel-enlace">
                  <IconoPanel nombre={icono} className="size-4.5 shrink-0" />
                  <span>{texto}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        {pie && !movil && <div className="hidden min-w-0 border-t border-linea px-2 pt-4 lg:block">{pie}</div>}
      </aside>
      <div className="min-w-0">
        <header className="panel-cabecera">
          <div className={movil ? "min-w-0" : "min-w-0 lg:hidden"}>{identidad}</div>
          {!movil && <p className="hidden text-sm font-semibold text-tinta lg:block">{seccion?.texto ?? ambito}</p>}
          {acciones && <div className="ml-auto flex shrink-0 items-center gap-2">{acciones}</div>}
        </header>
        <main id="contenido" tabIndex={-1} className="panel-contenido">
          <Suspense fallback={<Cargando texto="Cargando sección…" />}>{children}</Suspense>
        </main>
      </div>
    </div>
  );
}
