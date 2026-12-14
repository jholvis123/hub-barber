import type { AdministradorSesion } from "@bar/shared";
import { pedirAdmin } from "../cliente";

export const sesionApi = {
  yo: () => pedirAdmin<{ administrador: AdministradorSesion }>("/sesion"),
  entrar: (correo: string, contrasena: string) =>
    pedirAdmin<{ administrador: AdministradorSesion }>("/sesion", { metodo: "POST", cuerpo: { correo, contrasena } }),
  salir: (todas = false) => pedirAdmin<void>(`/sesion${todas ? "?todas=1" : ""}`, { metodo: "DELETE" }),
  cambiarContrasena: (actual: string, nueva: string) =>
    pedirAdmin<{ sesionesCerradas: number }>("/sesion/contrasena", { metodo: "POST", cuerpo: { actual, nueva } }),
};
