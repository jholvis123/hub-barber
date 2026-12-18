import type { MiBarberiaPanel } from "@bar/shared";
import { pedirAdmin } from "./cliente";

export const equipoApi = {
  miBarberia: () => pedirAdmin<{ barberia: MiBarberiaPanel | null }>("/mi-barberia"),
};
