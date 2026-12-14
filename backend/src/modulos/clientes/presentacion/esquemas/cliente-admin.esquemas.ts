import { z } from "zod";
import { esquemaParamsBarberiaAdmin } from "../../../../compartido/presentacion/http/esquemas/admin.esquemas.js";

export const esquemaFiltroClientes = z.object({
  buscar: z.string().max(60).optional(),
  limite: z.coerce.number().int().min(1).max(200).optional(),
});

export const esquemaParamsCliente = esquemaParamsBarberiaAdmin.extend({ clienteId: z.uuid("clienteId inválido") });
