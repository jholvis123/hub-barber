import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import type { AlmacenArchivos } from "../../application/compartido/puertos/almacen-archivos.js";

/** Guarda los archivos en una carpeta local; el servidor los publica con `registrarArchivosPublicos`. */
export class AlmacenArchivosDisco implements AlmacenArchivos {
  private readonly raiz: string;

  constructor(carpeta: string, private readonly urlBase: string) {
    this.raiz = resolve(carpeta);
  }

  async guardar(clave: string, datos: Uint8Array): Promise<void> {
    const ruta = this.ruta(clave);
    await mkdir(dirname(ruta), { recursive: true });
    await writeFile(ruta, datos);
  }

  /** null si el archivo no existe. */
  async leer(clave: string): Promise<Uint8Array | null> {
    try {
      return new Uint8Array(await readFile(this.ruta(clave)));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  }

  async eliminar(clave: string): Promise<void> {
    await rm(this.ruta(clave), { force: true });
  }

  urlPublica(clave: string): string {
    return `${this.urlBase.replace(/\/+$/, "")}/${clave.split("/").map(encodeURIComponent).join("/")}`;
  }

  /** Impide que una clave como "../../.env" salga de la carpeta raíz. */
  private ruta(clave: string): string {
    const ruta = resolve(this.raiz, clave);
    if (!ruta.startsWith(this.raiz + sep)) throw new Error(`Clave de archivo inválida: ${clave}`);
    return ruta;
  }
}
