/** SUPERADMIN: equipo de la plataforma. */
export const ROLES = ["SUPERADMIN", "DUENO", "BARBERO"] as const;
export type Rol = (typeof ROLES)[number];
