import { RouterProvider } from "react-router";
import { Proveedores } from "./Proveedores";
import { enrutador } from "./rutas/rutas";

export function App() {
  return (
    <Proveedores>
      <RouterProvider router={enrutador} />
    </Proveedores>
  );
}
