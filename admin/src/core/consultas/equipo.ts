import { useQuery } from "@tanstack/react-query";
import { equipoApi } from "../api/equipo";
import { claves } from "./claves";

/** La barbería de quien tiene sesión (nombre y color), para el panel del barbero. */
export const useMiBarberia = (habilitada: boolean) =>
  useQuery({ queryKey: claves.miBarberia, queryFn: equipoApi.miBarberia, enabled: habilitada, staleTime: 5 * 60_000 });
