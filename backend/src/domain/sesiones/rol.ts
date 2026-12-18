/** SUPERADMIN: equipo de la plataforma. Los demás pertenecen a una barbería. */
export const ROLES = ["SUPERADMIN", "DUENO", "BARBERO", "CAJERO"] as const;
export type Rol = (typeof ROLES)[number];

/** Roles del equipo de una barbería, los que aparecen en la tabla de permisos. */
export const ROLES_EQUIPO = ["DUENO", "CAJERO", "BARBERO"] as const;
export type RolEquipo = (typeof ROLES_EQUIPO)[number];
