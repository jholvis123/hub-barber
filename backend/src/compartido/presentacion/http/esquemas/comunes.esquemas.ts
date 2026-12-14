import { z } from "zod";

/** Identificador público de una barbería en la URL: "barber-mafia", "demo". */
export const esquemaSlug = z
  .string()
  .min(2)
  .max(60)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug inválido: solo minúsculas, números y guiones");
