import { Link } from "react-router";
import { Vacio } from "../../ui/componentes/Estados";

export function PaginaNoEncontrado() {
  return (
    <Vacio titulo="No encontramos esta página" accion={<Link to="/" className="text-sm font-semibold text-acento">Ir a barberías</Link>} />
  );
}
