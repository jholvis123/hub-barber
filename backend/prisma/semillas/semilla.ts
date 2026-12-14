/**
 * Datos de prueba: una barbería demo con barberos, servicios, horarios y algunas reservas.
 * Se puede ejecutar varias veces: borra la barbería demo y la vuelve a crear.
 *
 *   pnpm db:semilla
 */
import { readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { AlmacenArchivosDisco } from "../../src/compartido/infraestructura/almacenamiento/almacen-archivos-disco.js";
import { CARPETA_ARCHIVOS_PUBLICOS } from "../../src/compartido/infraestructura/almacenamiento/carpetas.js";
import { crearBaseDatos } from "../../src/compartido/infraestructura/base-datos/prisma.js";
import { GeneradorUuid } from "../../src/compartido/infraestructura/identificadores/generador-uuid.js";
import { ActualizarFotoBarbero } from "../../src/modulos/barberos/aplicacion/casos-uso/actualizar-foto-barbero.js";
import { TIPOS_FOTO } from "../../src/modulos/barberos/dominio/objetos-valor/tipo-foto.js";
import { OptimizadorImagenesSharp } from "../../src/modulos/barberos/infraestructura/imagenes/optimizador-imagenes-sharp.js";
import { RepositorioFotosBarberoPrisma } from "../../src/modulos/barberos/infraestructura/repositorios/repositorio-fotos-barbero-prisma.js";

const SLUG = "demo";
/** Fotos originales de la demo: "<foto>-retrato.webp" y "<foto>-cuerpo.webp". */
const CARPETA_FOTOS = join(import.meta.dirname, "fotos");
const ZONA = "America/La_Paz";
const h = (hora: number, minuto = 0) => hora * 60 + minuto;

/** Instante UTC para "dentro de N días a tal hora" en La Paz (UTC-4 fijo, sin horario de verano). */
function enLaPaz(diasDesdeHoy: number, minutos: number): Date {
  const hoyLocal = new Date(Date.now() - 4 * 3_600_000);
  const base = Date.UTC(hoyLocal.getUTCFullYear(), hoyLocal.getUTCMonth(), hoyLocal.getUTCDate() + diasDesdeHoy);
  return new Date(base + (minutos + 4 * 60) * 60_000);
}

const DATOS_BARBEROS = [
  { nombre: "Mateo", especialidad: "Degradados", foto: "mateo" },
  { nombre: "Valeria", especialidad: "Cortes texturizados", foto: "valeria" },
  { nombre: "Brayan", especialidad: "Diseños y freestyle", foto: "brayan" },
  { nombre: "Ernesto", especialidad: "Afeitado clásico", foto: "ernesto" },
  { nombre: "Joaquín", especialidad: "Barba clásica", foto: "joaquin" },
  { nombre: "Camila", especialidad: "Rizos y color", foto: "camila" },
];

async function sembrar() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Falta DATABASE_URL en .env");
  const db = crearBaseDatos(url);

  try {
    const anterior = await db.barberia.findUnique({ where: { slug: SLUG }, select: { id: true } });
    if (anterior) {
      await db.reserva.deleteMany({ where: { barberiaId: anterior.id } });
      await db.barberia.delete({ where: { id: anterior.id } });
      await rm(join(CARPETA_ARCHIVOS_PUBLICOS, "barberias", anterior.id), { recursive: true, force: true });
    }

    const barberia = await db.barberia.create({
      data: {
        slug: SLUG,
        nombre: "Barbería Demo",
        direccion: "Av. Arce 2345, La Paz",
        zonaHoraria: ZONA,
        moneda: "BOB",
        temaId: "nocturno",
        marca: { colorPrimario: "#FF6A13", colorFondo: "#0E0F13", logoTexto: "DEMO" },
        pasosReserva: ["barbero", "servicio", "hora"],
        // Id del número en Meta. Sin cuenta de Meta, un valor de prueba permite simular el webhook.
        whatsappPhoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || "demo-phone-number-id",
        whatsappNumero: process.env.WHATSAPP_NUMERO || null,
      },
    });

    const servicios = await Promise.all(
      [
        { nombre: "Corte", descripcion: "Corte clásico o moderno", precio: 45, duracion: 30 },
        { nombre: "Corte y barba", descripcion: "Corte + perfilado de barba", precio: 65, duracion: 45 },
        { nombre: "Barba", descripcion: "Perfilado y toalla caliente", precio: 35, duracion: 30 },
        { nombre: "Afeitado clásico", descripcion: "Navaja y toalla caliente", precio: 40, duracion: 30 },
        { nombre: "Full", descripcion: "Corte, barba, cejas y lavado", precio: 95, duracion: 60 },
      ].map((s, orden) =>
        db.servicio.create({
          data: {
            barberiaId: barberia.id,
            nombre: s.nombre,
            descripcion: s.descripcion,
            precioCentavos: s.precio * 100,
            duracionMin: s.duracion,
            orden,
          },
        }),
      ),
    );

    const barberos = await Promise.all(
      DATOS_BARBEROS.map((b, orden) =>
        db.barbero.create({ data: { barberiaId: barberia.id, nombre: b.nombre, especialidad: b.especialidad, orden } }),
      ),
    );

    // Las fotos pasan por el mismo caso de uso que usará el panel: se optimizan y se guarda solo su clave.
    const actualizarFoto = new ActualizarFotoBarbero({
      fotos: new RepositorioFotosBarberoPrisma(db),
      optimizador: new OptimizadorImagenesSharp(),
      archivos: new AlmacenArchivosDisco(CARPETA_ARCHIVOS_PUBLICOS, "/archivos"),
      ids: new GeneradorUuid(),
    });
    for (const [i, barbero] of barberos.entries()) {
      const foto = DATOS_BARBEROS[i]?.foto;
      for (const tipo of TIPOS_FOTO) {
        const datos = await readFile(join(CARPETA_FOTOS, `${foto}-${tipo}.webp`));
        await actualizarFoto.ejecutar({ barberiaId: barberia.id, barberoId: barbero.id, tipo, datos });
      }
    }

    // Todos hacen todo, salvo Brayan que no hace afeitado clásico.
    await db.barberoServicio.createMany({
      data: barberos.flatMap((b) =>
        servicios
          .filter((s) => !(b.nombre === "Brayan" && s.nombre === "Afeitado clásico"))
          .map((s) => ({ barberoId: b.id, servicioId: s.id })),
      ),
    });

    // Lunes a sábado: 09:00-13:00 y 15:00-20:00. Domingo cerrado.
    await db.horarioLaboral.createMany({
      data: barberos.flatMap((b) =>
        [1, 2, 3, 4, 5, 6].flatMap((dia) => [
          { barberoId: b.id, diaSemana: dia, inicioMin: h(9), finMin: h(13) },
          { barberoId: b.id, diaSemana: dia, inicioMin: h(15), finMin: h(20) },
        ]),
      ),
    });

    const mateo = barberos.find((b) => b.nombre === "Mateo");
    const joaquin = barberos.find((b) => b.nombre === "Joaquín");
    const [corte, corteYBarba] = servicios;
    if (!mateo || !joaquin || !corte || !corteYBarba) throw new Error("Datos semilla incompletos");

    const cliente = await db.cliente.create({
      data: { barberiaId: barberia.id, telefono: "+59171234567", nombre: "Andrés" },
    });

    // Mañana: Mateo ocupado 10:00-10:30 y 16:00-16:45.
    await db.reserva.createMany({
      data: [
        { inicio: enLaPaz(1, h(10)), duracion: 30, servicio: corte, estado: "CONFIRMADA" as const },
        { inicio: enLaPaz(1, h(16)), duracion: 45, servicio: corteYBarba, estado: "PENDIENTE" as const },
      ].map((r) => ({
        barberiaId: barberia.id,
        barberoId: mateo.id,
        clienteId: cliente.id,
        servicioId: r.servicio.id,
        inicio: r.inicio,
        fin: new Date(r.inicio.getTime() + r.duracion * 60_000),
        precioCentavos: r.servicio.precioCentavos,
        estado: r.estado,
      })),
    });

    // Mañana: Joaquín bloqueado 11:00-13:00 (trámite personal).
    await db.bloqueo.create({
      data: { barberoId: joaquin.id, inicio: enLaPaz(1, h(11)), fin: enLaPaz(1, h(13)), motivo: "Trámite personal" },
    });

    console.log(`Barbería "${barberia.nombre}" (slug: ${SLUG}) creada.`);
    console.log(`  ${barberos.length} barberos con fotos, ${servicios.length} servicios, 1 cliente, 2 reservas, 1 bloqueo`);
    console.log(`  Barberos: ${barberos.map((b) => `${b.nombre}=${b.id}`).join(", ")}`);
    console.log(`  Servicios: ${servicios.map((s) => `${s.nombre}=${s.id}`).join(", ")}`);
  } finally {
    await db.$disconnect();
  }
}

sembrar().catch((error) => {
  console.error(error);
  process.exit(1);
});
