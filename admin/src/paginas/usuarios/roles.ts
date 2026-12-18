import type { RolEquipo } from "@bar/shared";

export const NOMBRE_ROL: Record<RolEquipo, string> = { DUENO: "Dueño", CAJERO: "Cajero", BARBERO: "Barbero" };

export const AYUDA_ROL: Record<RolEquipo, string> = {
  DUENO: "Ve y decide todo en su barbería.",
  CAJERO: "Atiende las citas del día y su agenda. No cambia ajustes ni el equipo.",
  BARBERO: "Ve sus citas. La cuenta se une a su ficha de barbero.",
};
