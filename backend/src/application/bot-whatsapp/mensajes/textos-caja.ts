import { etiquetaHora, fechaLocal, minutoLocal } from "../../../domain/compartido/zona-horaria.js";
import type { ResumenCajaAviso } from "../puertos/resumenes-caja.js";
import type { MensajeSaliente } from "./mensaje-saliente.js";

const formatoFecha = new Intl.DateTimeFormat("es-BO", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

function fechaTexto(r: ResumenCajaAviso): string {
  const texto = formatoFecha.format(new Date(`${fechaLocal(r.abiertaEn, r.zonaHoraria)}T12:00:00Z`));
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

function horas(r: ResumenCajaAviso): string {
  const hora = (en: Date) => etiquetaHora(minutoLocal(en, r.zonaHoraria));
  return r.cerradaEn ? `${hora(r.abiertaEn)} a ${hora(r.cerradaEn)}` : hora(r.abiertaEn);
}

/** "Cuadra", "Faltan Bs 20" o "Sobran Bs 5". */
export function textoDiferencia(r: Pick<ResumenCajaAviso, "diferenciaCentavos" | "diferencia">): string {
  if (r.diferenciaCentavos === null) return "Sin contar";
  if (r.diferenciaCentavos === 0) return "Cuadra";
  return `${r.diferenciaCentavos < 0 ? "Faltan" : "Sobran"} ${r.diferencia}`;
}

/** Resumen que recibe el dueño al cerrarse la caja. */
export function cierreCaja(r: ResumenCajaAviso): MensajeSaliente {
  const icono = r.diferenciaCentavos === 0 ? "✅" : "⚠️";
  const lineas = [
    `🧾 *Caja cerrada · ${r.barberia}*`,
    `${fechaTexto(r)} · ${horas(r)}${r.cerradaPor ? ` · ${r.cerradaPor}` : ""}`,
    "",
    `Cobros: ${r.cobros}`,
    `💵 Efectivo: ${r.efectivo}`,
    `📱 QR: ${r.qr}`,
    `↘️ Salidas: ${r.salidas}`,
    "",
    `Debía haber: ${r.esperado}`,
    `Contaron: ${r.contado ?? "—"}`,
    `${icono} *${textoDiferencia(r)}*`,
  ];
  return { tipo: "texto", texto: lineas.join("\n") };
}

/** Parámetros de la plantilla de cierre: barbería, fecha, esperado, contado, diferencia. */
export function parametrosPlantillaCierreCaja(r: ResumenCajaAviso): string[] {
  return [r.barberia, `${fechaTexto(r)} · ${horas(r)}`, r.esperado, r.contado ?? "—", textoDiferencia(r)];
}
