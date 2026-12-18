import type { ReactNode } from "react";

type Tono = "exito" | "alerta" | "peligro" | "neutro" | "acento";

const tonos: Record<Tono, string> = {
  exito: "bg-exito-suave text-exito",
  alerta: "bg-alerta-suave text-alerta",
  peligro: "bg-peligro-suave text-peligro",
  neutro: "bg-tinta/10 text-tinta-suave",
  acento: "bg-acento-suave text-acento-oscuro",
};

export function Insignia({ tono = "neutro", children }: { tono?: Tono; children: ReactNode }) {
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${tonos[tono]}`}>{children}</span>;
}
