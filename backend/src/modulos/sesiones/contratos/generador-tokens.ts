/** Tokens de sesión: aleatorios e imposibles de adivinar. En la base se guarda solo su hash. */
export interface GeneradorTokens {
  nuevo(): string;
  hash(token: string): string;
}
