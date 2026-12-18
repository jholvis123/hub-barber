/** Crea un administrador del panel (rol SUPERADMIN) desde la terminal. */
import { pino } from "pino";
import { RegistroAuditoriaPrisma } from "../../infrastructure/persistencia/auditoria/registro-auditoria-prisma.js";
import { crearBaseDatos } from "../../infrastructure/persistencia/prisma.js";
import { ErrorDominio } from "../../domain/compartido/error-dominio.js";
import { CrearAdministrador } from "../../application/sesiones/casos/crear-administrador.js";
import { LARGO_MINIMO_CONTRASENA } from "../../domain/sesiones/politica-contrasena.js";
import { RepositorioAdministradoresPrisma } from "../../infrastructure/persistencia/sesiones/repositorio-administradores-prisma.js";
import { HasheadorScrypt } from "../../infrastructure/seguridad/hasheador-scrypt.js";
import { preguntar, preguntarOculto } from "./consola.js";

async function principal() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Falta DATABASE_URL en .env");
  const db = crearBaseDatos(url);
  try {
    console.log("Nuevo administrador del panel (SUPERADMIN)\n");
    const correo = await preguntar("Correo: ");
    const nombre = await preguntar("Nombre: ");
    const contrasena = await preguntarOculto(`Contraseña (mínimo ${LARGO_MINIMO_CONTRASENA} caracteres): `);
    const repetida = await preguntarOculto("Repite la contraseña: ");
    if (contrasena !== repetida) throw new Error("Las contraseñas no coinciden");

    const crear = new CrearAdministrador({
      administradores: new RepositorioAdministradoresPrisma(db),
      hasheador: new HasheadorScrypt(),
      auditoria: new RegistroAuditoriaPrisma(db, pino({ level: "warn" })),
    });
    const admin = await crear.ejecutar(null, { correo, nombre, contrasena, rol: "SUPERADMIN" });
    console.log(`\nListo: ${admin.nombre} <${admin.correo}> ya puede entrar al panel.`);
  } finally {
    await db.$disconnect();
  }
}

principal().catch((error) => {
  console.error(`\nNo se creó el administrador: ${error instanceof ErrorDominio || error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
