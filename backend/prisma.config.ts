import { existsSync, readdirSync } from "node:fs";
import { defineConfig, env } from "prisma/config";

// Prisma 7 no carga .env por sí solo: lo cargamos con la función nativa de Node.
if (existsSync(".env")) process.loadEnvFile(".env");

// Prisma ignora la carpeta por defecto cuando migrations.path está configurado.
const carpetaIncorrecta = new URL("./prisma/migrations/", import.meta.url);
if (existsSync(carpetaIncorrecta) && readdirSync(carpetaIncorrecta, { withFileTypes: true })
  .some((entrada) => entrada.isDirectory() && existsSync(new URL(`${encodeURIComponent(entrada.name)}/migration.sql`, carpetaIncorrecta)))) {
  throw new Error("Hay migraciones en prisma/migrations. BarberHub solo aplica las de prisma/migraciones.");
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migraciones",
    seed: "tsx --env-file=.env prisma/semillas/semilla.ts",
  },
  // `prisma generate` no se conecta a la base: al compilar en Railway todavía no hay DATABASE_URL.
  // Migrar y la semilla sí la necesitan, y Prisma avisa si falta.
  ...(process.env.DATABASE_URL ? { datasource: { url: env("DATABASE_URL") } } : {}),
});
