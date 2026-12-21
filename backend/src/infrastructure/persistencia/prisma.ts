import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generado/client.js";
import { medirEtapaChat } from "../observabilidad/contexto-medicion-chat.js";

export type BaseDatos = PrismaClient;

/** Crea el cliente de base de datos. */
export function crearBaseDatos(urlConexion: string): BaseDatos {
  const adaptador = new PrismaPg({ connectionString: urlConexion });
  // La extensión observa consultas y conserva las operaciones originales, incluidas transacciones interactivas.
  return new PrismaClient({ adapter: adaptador }).$extends({
    query: { $allOperations: ({ args, query }) => medirEtapaChat("postgres", () => query(args)) },
  }) as unknown as BaseDatos;
}
