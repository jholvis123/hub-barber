import { RouterProvider } from "react-router";
import { Proveedores } from "./proveedores/Proveedores";
import { enrutador } from "./rutas/rutas";

export function App() {
  return (
    <Proveedores>
      <RouterProvider router={enrutador} />
    </Proveedores>
  );
}
