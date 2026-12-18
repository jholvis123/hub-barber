import type { CitaAgenda } from "@bar/shared";
import { sumarDias } from "./citas";
import { instanteALocal } from "./zona-horaria";

export function fechasDeSemana(fecha: string): string[] {
  const dia = new Date(`${fecha}T12:00:00Z`).getUTCDay();
  const lunes = sumarDias(fecha, -((dia + 6) % 7));
  return Array.from({ length: 7 }, (_, indice) => sumarDias(lunes, indice));
}

export function esFechaAgenda(fecha: string | null): fecha is string {
  if (!fecha || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(fecha)) return false;
  const instante = new Date(`${fecha}T12:00:00Z`);
  return Number.isFinite(instante.getTime()) && instante.toISOString().startsWith(fecha);
}

export function intervaloLocal(cita: Pick<CitaAgenda, "inicio" | "fin">, zona: string) {
  const inicio = instanteALocal(cita.inicio, zona);
  const fin = instanteALocal(cita.fin, zona);
  const minuto = (local: string) => Number(local.slice(11, 13)) * 60 + Number(local.slice(14, 16));
  const desde = minuto(inicio);
  const duracion = (Date.parse(cita.fin) - Date.parse(cita.inicio)) / 60_000;
  return {
    fecha: inicio.slice(0, 10),
    desde,
    hasta: fin.slice(0, 10) > inicio.slice(0, 10) ? 1440 : Math.min(1440, minuto(fin) > desde ? minuto(fin) : desde + duracion),
    horaInicio: inicio.slice(11),
    horaFin: fin.slice(11),
  };
}

interface Intervalo {
  desde: number;
  hasta: number;
}

/** Dos citas simultáneas se reparten el ancho; el siguiente grupo recupera su ancho completo. */
export function repartirBloques<T extends Intervalo>(citas: readonly T[], minimoVisible: number) {
  const ordenadas = [...citas].sort((a, b) => a.desde - b.desde || b.hasta - a.hasta);
  const bloques: { cita: T; carril: number; carriles: number; hastaVisual: number }[] = [];
  let fines: number[] = [];
  let finGrupo = -Infinity;
  let inicioGrupo = 0;

  function cerrarGrupo() {
    for (let i = inicioGrupo; i < bloques.length; i++) bloques[i]!.carriles = fines.length;
    inicioGrupo = bloques.length;
  }

  for (const cita of ordenadas) {
    if (cita.desde >= finGrupo) {
      cerrarGrupo();
      fines = [];
      finGrupo = -Infinity;
    }
    const hastaVisual = Math.min(1440, Math.max(cita.hasta, cita.desde + minimoVisible));
    const libre = fines.findIndex((fin) => fin <= cita.desde);
    const carril = libre === -1 ? fines.length : libre;
    fines[carril] = hastaVisual;
    finGrupo = Math.max(finGrupo, hastaVisual);
    bloques.push({ cita, carril, carriles: 1, hastaVisual });
  }
  cerrarGrupo();
  return bloques;
}
