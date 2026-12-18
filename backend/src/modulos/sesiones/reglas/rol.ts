/** SUPERADMIN: equipo de la plataforma. DUENO: dueño de una sola barbería (para más adelante). */
export const ROLES = ["SUPERADMIN", "DUENO"] as const;
export type Rol = (typeof ROLES)[number];
