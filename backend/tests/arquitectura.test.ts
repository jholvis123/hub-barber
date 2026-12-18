import { readdirSync, readFileSync } from "node:fs";
import { posix } from "node:path";
import { expect, it } from "vitest";

const src = new URL("../src/", import.meta.url);
const capas: Readonly<Record<string, readonly string[]>> = {
  domain: ["domain"],
  application: ["application", "domain"],
  infrastructure: ["infrastructure", "application", "domain"],
  api: ["api", "application", "domain"],
};

it("mantiene las dependencias entre capas orientadas hacia el núcleo", () => {
  const infracciones: string[] = [];
  for (const entrada of readdirSync(src, { recursive: true, encoding: "utf8" })) {
    const archivo = entrada.replaceAll("\\", "/");
    if (!archivo.endsWith(".ts") || archivo.startsWith("infrastructure/persistencia/generado/")) continue;

    const [capa] = archivo.split("/");
    const permitidas = capas[capa!];
    if (!permitidas) {
      infracciones.push(`${archivo}: no pertenece a ninguna capa`);
      continue;
    }

    const componeInfraestructura = archivo.startsWith("api/composicion/") || archivo === "api/cli/crear-administrador.ts";
    const codigo = readFileSync(new URL(archivo, src), "utf8");
    const referencias = codigo.matchAll(/\b(?:from\s+|import\s*(?:\(\s*)?|require\s*\(\s*)["']([^"']+)["']/g);
    for (const [, referencia] of referencias) {
      if (!referencia) continue;
      if (!referencia.startsWith(".")) {
        if (capa === "domain" || capa === "application") infracciones.push(`${archivo} → ${referencia}`);
        continue;
      }

      const destino = posix.normalize(posix.join(posix.dirname(archivo), referencia)).split("/")[0]!;
      if (!permitidas.includes(destino) && !(destino === "infrastructure" && componeInfraestructura)) {
        infracciones.push(`${archivo} → ${referencia}`);
      }
    }
  }
  expect(infracciones).toEqual([]);
});
