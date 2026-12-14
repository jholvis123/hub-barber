/** Copia de la lista con el elemento `indice` movido un lugar arriba (-1) o abajo (+1). */
export function moverEnLista<T>(lista: readonly T[], indice: number, paso: -1 | 1): T[] {
  const destino = indice + paso;
  if (destino < 0 || destino >= lista.length) return [...lista];
  const copia = [...lista];
  [copia[indice], copia[destino]] = [copia[destino]!, copia[indice]!];
  return copia;
}
