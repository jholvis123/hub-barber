import { expect, it } from "vitest";
import { CATALOGO_IA, MODELOS_IA, type ProveedorConversacion } from "../../src/application/bot-whatsapp/puertos/catalogo-modelos-ia.js";
import { simularConversacionByok } from "../../src/application/bot-whatsapp/casos/simular-conversacion-byok.js";
import { registroAdaptadoresIa } from "../../src/infrastructure/mensajeria/ia/registro-adaptadores.js";
import { cargarEntorno } from "../../src/infrastructure/configuracion/entorno.js";

const proveedores = Object.keys(CATALOGO_IA) as ProveedorConversacion[];
for (const proveedor of proveedores) {
  const prefijo = `BARBERHUB_TEST_${proveedor.toUpperCase()}`;
  const clave = process.env[`${prefijo}_API_KEY`];
  const cuenta = process.env.BARBERHUB_TEST_CLOUDFLARE_ACCOUNT_ID ?? null;
  const origen = process.env.BARBERHUB_TEST_OLLAMA_ORIGEN;
  const autorizado = process.env.BARBERHUB_TEST_IA_REAL === "1" && !!clave &&
    (proveedor !== "cloudflare" || !!cuenta) && (proveedor !== "ollama" || !!origen);

  it.skipIf(!autorizado)(`comparación ficticia real: ${proveedor}`, async () => {
    const baseOllama = proveedor === "ollama" ? cargarEntorno({
      DATABASE_URL: "postgresql://localhost/no_se_utiliza", WHATSAPP_IA_OLLAMA_ORIGEN: origen,
      URL_FRONTEND: "https://frontend.example.invalid", SECRETO_ENLACES: "secreto-ficticio-para-validacion-local",
    }).WHATSAPP_IA_OLLAMA_ORIGEN : undefined;
    const modelo = MODELOS_IA[proveedor];
    const adapter = registroAdaptadoresIa({ maxSalida: 300, maxEntrada: 6000, timeoutMs: 12_000, baseOllama })(
      proveedor, clave!, 300, modelo, cuenta);
    const muestras: { ms: number; entrada: number | null; salida: number | null; valido: boolean }[] = [];
    const { turnos } = await simularConversacionByok("ficticia-multiproveedor", new Date("2027-01-03T12:00:00Z"), {
      prioritario: true,
      async interpretar(entrada) {
        const preparada = adapter.preparar(entrada);
        expect(preparada).not.toBeNull();
        const inicio = performance.now();
        const r = await preparada!.ejecutar();
        muestras.push({ ms: Math.round(performance.now() - inicio), entrada: r.tokens?.entrada ?? null,
          salida: r.tokens?.salida ?? null, valido: !!r.lectura });
        return { lectura: r.lectura, motor: r.lectura ? proveedor : "reglas" };
      },
    }, undefined, ["¿Qué días hay disponibles para corte clásico con cualquiera?", "¿Y el miércoles por la tarde?"], true);
    console.info(JSON.stringify({ proveedor, modelo, muestras }));
    expect(muestras).toHaveLength(2);
    expect(muestras.every((m) => m.valido)).toBe(true);
    expect(turnos.every((turno) => turno.cita === null)).toBe(true);
    expect(turnos[0]?.respuesta).toMatch(/\d{4}-\d{2}-\d{2}/);
  }, 30_000);
}
