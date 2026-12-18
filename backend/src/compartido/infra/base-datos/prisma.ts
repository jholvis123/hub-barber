import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generado/client.js";

export type BaseDatos = PrismaClient;

/** Crea el cliente de base de datos. */
export function crearBaseDatos(urlConexion: string): BaseDatos {
  const adaptador = new PrismaPg({ connectionString: urlConexion });
  return new PrismaClient({ adapter: adaptador });
}
