import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { AdministrarAccesoBarbero } from "../../../application/sesiones/casos/administrar-acceso-barbero.js";
import { esquemaParamsBarberoAdmin } from "../compartido/admin.esquemas.js";
import { actorDe } from "./requerir-administrador.js";

const ruta = "/barberias/:barberiaId/barberos/:barberoId/acceso";
const contrasena = z.string().min(1).max(200);
const alta = z.strictObject({ correo: z.string().trim().min(3).max(254), contrasena });
const cambio = z.union([z.strictObject({ activo: z.boolean() }), z.strictObject({ contrasena })]);

/** Se registra dentro de las rutas del dueño o superadministrador. */
export function registrarRutasAccesoBarbero(api: FastifyInstance, caso: AdministrarAccesoBarbero) {
  api.get(ruta, async (p, r) => {
    const { barberiaId, barberoId } = esquemaParamsBarberoAdmin.parse(p.params);
    return r.header("Cache-Control", "no-store").send({ acceso: await caso.consultar(barberiaId, barberoId) });
  });

  api.post(ruta, async (p, r) => {
    const { barberiaId, barberoId } = esquemaParamsBarberoAdmin.parse(p.params);
    const acceso = await caso.crear(actorDe(p), barberiaId, barberoId, alta.parse(p.body));
    return r.status(201).send({ acceso });
  });

  api.patch(ruta, async (p, r) => {
    const { barberiaId, barberoId } = esquemaParamsBarberoAdmin.parse(p.params);
    const acceso = await caso.actualizar(actorDe(p), barberiaId, barberoId, cambio.parse(p.body));
    return r.send({ acceso });
  });
}
