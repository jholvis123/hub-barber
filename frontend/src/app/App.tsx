import { RouterProvider } from "react-router";
import { Proveedores } from "./Proveedores";
import { enrutador } from "./rutas";

export function App() {
  return (
    <Proveedores>
      <RouterProvider router={enrutador} />
      <footer className="relative border-t border-white/15 bg-[#0e0f13] px-4 py-3 text-white">
        <nav aria-label="Información legal de BarberHub">
          <ul className="flex flex-wrap justify-center gap-x-5 text-sm">
            <li><a className="inline-flex min-h-11 items-center underline underline-offset-4" href="/privacidad">Privacidad</a></li>
            <li><a className="inline-flex min-h-11 items-center underline underline-offset-4" href="/terminos">Términos</a></li>
            <li><a className="inline-flex min-h-11 items-center underline underline-offset-4" href="/eliminacion-de-datos">Eliminación de datos</a></li>
          </ul>
        </nav>
      </footer>
    </Proveedores>
  );
}
