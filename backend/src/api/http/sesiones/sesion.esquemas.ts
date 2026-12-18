import { z } from "zod";

export const esquemaInicioSesion = z.object({
  correo: z.string().trim().min(3).max(254),
  contrasena: z.string().min(1).max(200),
});

export const esquemaCambioContrasena = z.object({
  actual: z.string().min(1).max(200),
  nueva: z.string().min(1).max(200),
});

export const esquemaCierreSesion = z.object({
  todas: z.enum(["1", "true"]).optional(),
});

export const esquemaNuevoDueno = z.object({
  correo: z.string().trim().min(3).max(254),
  nombre: z.string().trim().min(2).max(80),
  contrasena: z.string().min(1).max(200),
});

export const esquemaCambioDueno = z.object({ activo: z.boolean() });
