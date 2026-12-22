/** O retângulo de um elemento na tela: o que esta conta usa do `getBoundingClientRect`. */
export interface Caixa {
  left: number;
  top: number;
  bottom: number;
  width: number;
}

/**
 * As larguras do "Novo produto" e do "Limpar simulação" no cartão dos filtros (Gabriel, 22/12/2026).
 * Quando os dois descem para uma linha só deles, copiam as da Filial e da Região, que ficam logo acima.
 * Nulo = ficam com a largura do texto: na mesma linha dos campos, embaixo mas depois de outro campo
 * (o Modo desceu junto), ou no celular, com um campo por linha.
 */
export function larguraDosBotoes(filial: Caixa, regiao: Caixa, botoes: Caixa): { filial: number; regiao: number } | null {
  const desceram = botoes.top >= filial.bottom - 1;
  const comecamALinha = Math.abs(botoes.left - filial.left) < 1;
  const camposLadoALado = Math.abs(regiao.top - filial.top) < 1;
  return desceram && comecamALinha && camposLadoALado ? { filial: filial.width, regiao: regiao.width } : null;
}
