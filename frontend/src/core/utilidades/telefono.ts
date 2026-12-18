/** "+59171234567" -> "+591 7123 4567" (otros países se muestran tal cual). */
export function formatearTelefono(e164: string): string {
  const m = e164.match(/^\+591(\d{4})(\d{4})$/);
  return m ? `+591 ${m[1]} ${m[2]}` : e164;
}

/**
 * Validación rápida en el navegador para dar feedback mientras el cliente escribe.
 * La validación definitiva la hace el backend.
 */
export function errorTelefono(texto: string): string | null {
  const limpio = texto.replace(/[\s\-().]/g, "");
  if (!limpio) return "Escribe tu número de WhatsApp";
  const nacional = limpio.replace(/^(\+|00)?591/, "");
  if (limpio.startsWith("+") && !/^\+591/.test(limpio)) {
    return /^\+[1-9]\d{7,14}$/.test(limpio) ? null : "Número inválido";
  }
  if (!/^\d+$/.test(nacional)) return "Solo números";
  if (nacional.length !== 8) return "Debe tener 8 dígitos";
  if (!/^[67]/.test(nacional)) return "Debe empezar con 6 o 7";
  return null;
}
