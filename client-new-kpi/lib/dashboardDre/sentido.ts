export type Sentido = "favoravel" | "desfavoravel" | "neutro";

/**
 * A cor de uma variação. Receita e lucro: subir é bom. Despesa (que o dashboard mostra em
 * módulo): subir é ruim. Sem variação, ou variação zero, não há o que colorir.
 */
export function sentido(variacaoAbsoluta: number | null, maiorEMelhor: boolean): Sentido {
  if (variacaoAbsoluta === null || variacaoAbsoluta === 0) return "neutro";
  const subiu = variacaoAbsoluta > 0;
  return subiu === maiorEMelhor ? "favoravel" : "desfavoravel";
}

/** O token de cor do tema para cada sentido — nunca um hex solto (dois temas). */
export const corDoSentido: Record<Sentido, string> = {
  favoravel: "var(--positive)",
  desfavoravel: "var(--negative)",
  neutro: "var(--text-muted)",
};
