export interface HasheadorContrasenas {
  hashear(contrasena: string): Promise<string>;
  /** Compara en tiempo constante. false si el hash está mal formado. */
  verificar(contrasena: string, hash: string): Promise<boolean>;
}
