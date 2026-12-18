import { ColaPgBoss } from "../compartido/infra/cola-pg-boss.js";
import { crearBaseDatos } from "../compartido/infra/base-datos/prisma.js";
import { cargarEntorno } from "../compartido/infra/entorno.js";
import { crearLogger } from "../compartido/infra/logger.js";
import { crearServidor } from "../compartido/http/servidor.js";
import { registrarModulos } from "./contenedor.js";

/**
 * Punto de entrada. Aquí (y solo aquí) se crean las implementaciones concretas
 * y se inyectan en los casos de uso y rutas de cada módulo.
 */
async function iniciar() {
  const entorno = cargarEntorno();
  const logger = crearLogger(entorno);
  const baseDatos = crearBaseDatos(entorno.DATABASE_URL);
  const cola = await ColaPgBoss.iniciar(entorno.DATABASE_URL, logger);

  const servidor = await crearServidor({
    logger,
    origenesPermitidos: [entorno.URL_FRONTEND, entorno.URL_PANEL_ADMIN],
    confiarProxy: entorno.CONFIAR_PROXY,
    verificarBaseDatos: async () => {
      await baseDatos.$queryRaw`SELECT 1`;
      return true;
    },
  });

  await registrarModulos(servidor, { db: baseDatos, cola, entorno, logger });

  const cerrar = async (senal: string) => {
    logger.info({ senal }, "Cerrando servidor");
    await servidor.close();
    await cola.detener();
    await baseDatos.$disconnect();
    process.exit(0);
  };
  process.on("SIGINT", () => void cerrar("SIGINT"));
  process.on("SIGTERM", () => void cerrar("SIGTERM"));

  await servidor.listen({ port: entorno.PUERTO, host: entorno.HOST });
}

iniciar().catch((error) => {
  console.error(error);
  process.exit(1);
});
