import type { DatosCitaRapida } from "@bar/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { citasRapidasApi } from "../api/citas-rapidas";
import { claves } from "./claves";

export const useOpcionesCitaRapida = (barberiaId: string, enabled: boolean) =>
  useQuery({ queryKey: ["barberias", barberiaId, "citas-rapidas"], queryFn: () => citasRapidasApi.opciones(barberiaId), enabled });

export function useRegistrarCitaRapida(barberiaId: string) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (datos: DatosCitaRapida) => citasRapidasApi.registrar(barberiaId, datos),
    // Se ve en la caja, la agenda y los pagos del equipo.
    onSuccess: () => {
      for (const clave of [claves.caja(barberiaId), claves.agenda(barberiaId), ["barberias", barberiaId, "pagos"], claves.misPagos, ["actividad"]]) {
        void cliente.invalidateQueries({ queryKey: clave });
      }
    },
  });
}
