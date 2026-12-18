import type { RolAdministrador } from "@bar/shared";

/** Pantalla de inicio de cada rol. */
export const INICIO_ROL: Record<RolAdministrador, string> = {
  SUPERADMIN: "/",
  DUENO: "/mi",
  CAJERO: "/caja",
  BARBERO: "/mis-citas",
};
