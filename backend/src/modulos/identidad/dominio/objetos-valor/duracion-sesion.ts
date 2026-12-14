/** Sin actividad por este tiempo, la sesión vence. */
export const INACTIVIDAD_MAXIMA_MS = 12 * 60 * 60 * 1000;
/** Aunque se use todos los días, hay que volver a entrar pasado este tiempo. */
export const DURACION_MAXIMA_MS = 7 * 24 * 60 * 60 * 1000;
/** Para no escribir en la base en cada petición, la sesión se renueva como mucho cada 5 minutos. */
export const RENOVAR_CADA_MS = 5 * 60 * 1000;

/** Fallos de inicio de sesión permitidos antes de bloquear, y por cuánto tiempo. */
export const INTENTOS_FALLIDOS_MAXIMOS = 5;
export const BLOQUEO_INTENTOS_MS = 15 * 60 * 1000;
