/** SUPERADMIN: equipo de la plataforma. */
export const ROLES = ["SUPERADMIN", "DUENO"] as const;
export type Rol = (typeof ROLES)[number];
