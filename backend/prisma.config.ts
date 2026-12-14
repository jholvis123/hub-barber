import { existsSync } from "node:fs";
import { defineConfig, env } from "prisma/config";

// Prisma 7 no carga .env por sí solo: lo cargamos con la función nativa de Node.
if (existsSync(".env")) process.loadEnvFile(".env");

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migraciones",
    seed: "tsx --env-file=.env prisma/semillas/semilla.ts",
  },
  datasource: {
    url: env("DATABASE_URL"),
  },
});
