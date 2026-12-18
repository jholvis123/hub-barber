import { createInterface } from "node:readline/promises";

/**
 * Preguntas por terminal. La contraseña no se muestra mientras se escribe.
 * Si la entrada no es una terminal (ej. un archivo), lee línea por línea.
 */
export async function preguntar(texto: string): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
  try {
    return (await rl.question(texto)).trim();
  } finally {
    rl.close();
  }
}

export function preguntarOculto(texto: string): Promise<string> {
  const entrada = process.stdin;
  if (!entrada.isTTY) return preguntar(texto);

  process.stdout.write(texto);
  entrada.setRawMode(true);
  entrada.resume();
  entrada.setEncoding("utf8");
  return new Promise((ok) => {
    let valor = "";
    const alEscribir = (trozo: string) => {
      for (const c of trozo) {
        if (c === "\r" || c === "\n") {
          entrada.setRawMode(false);
          entrada.pause();
          entrada.off("data", alEscribir);
          process.stdout.write("\n");
          ok(valor);
          return;
        }
        if (c === "\u0003") process.exit(130); // Ctrl+C
        if (c === "\u007f" || c === "\b") valor = valor.slice(0, -1);
        else valor += c;
      }
    };
    entrada.on("data", alEscribir);
  });
}
