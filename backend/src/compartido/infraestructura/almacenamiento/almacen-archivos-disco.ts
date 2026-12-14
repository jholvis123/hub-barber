import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import type { AlmacenArchivos } from "../../aplicacion/puertos/almacen-archivos.js";

/** Guarda los archivos en una carpeta local; el servidor los publica con `registrarArchivosPublicos`. */
export class AlmacenArchivosDisco implements AlmacenArchivos {
  private readonly raiz: string;

  /**
   * @param carpeta   carpeta raíz en disco (ej. "almacenamiento/publico")
   * @param urlBase   prefijo público (ej. "/archivos" o "https://api.mibarberia.bo/archivos")
   */
  constructor(carpeta: string, private readonly urlBase: string) {
    this.raiz = resolve(carpeta);
  }

  async guardar(clave: string, datos: Uint8Array): Promise<void> {
    const ruta = this.ruta(clave);
    await mkdir(dirname(ruta), { recursive: true });
    await writeFile(ruta, datos);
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
