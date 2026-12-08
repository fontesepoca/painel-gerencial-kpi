/**
 * O cronômetro da apuração do dashboard (08/12/2026), conferido no dd5.
 *
 * Mora FORA das telas: antes, o relógio era estado do componente "Apurando", e trocar de aba o
 * remontava em 0:00 com a apuração ainda correndo. Aqui ele conta do início do PEDIDO — o
 * `queryFn` do painel marca o início e o fim —, e a duração fica guardada depois que termina.
 *
 * Um só relógio: o botão Apurar faz UMA apuração que serve às três telas.
 */
export interface Cronometro {
  /** Os filtros do pedido (a mesma chave de `apuracaoAutorizada`). */
  chave: string;
  inicio: number;
  fim: number | null;
}

let atual: Cronometro | null = null;
const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((o) => o());

export function iniciarCronometro(chave: string, agora: number = Date.now()) {
  atual = { chave, inicio: agora, fim: null };
  avisar();
}

/** Para o relógio — mas só se ele ainda é o deste pedido: um pedido antigo não para o novo. */
export function terminarCronometro(chave: string, agora: number = Date.now()) {
  if (atual === null || atual.chave !== chave || atual.fim !== null) return;
  atual = { ...atual, fim: agora };
  avisar();
}

export function lerCronometro(): Cronometro | null {
  return atual;
}

export function assinarCronometro(ouvinte: () => void) {
  ouvintes.add(ouvinte);
  return () => {
    ouvintes.delete(ouvinte);
  };
}

/** Milissegundos desde o início — até agora, ou até o fim se já terminou. */
export function decorrido(c: Cronometro | null, agora: number = Date.now()): number {
  if (c === null) return 0;
  return (c.fim ?? agora) - c.inicio;
}

/** "m:ss", arredondado para baixo: o relógio nunca mostra um segundo que ainda não passou. */
export function formatarDuracaoCurta(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}
