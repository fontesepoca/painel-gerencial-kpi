/**
 * A TRAVA NA REDUÇÃO DA MARGEM (spec 2026-12-22-simulador-trava-da-margem): só simula, ou leva ao
 * pré-pedido, uma margem menor que a da tabela de preço (`PCTABPR.MARGEM` do produto na região) quem tem
 * o item 17 da rotina 201, "gravar com margem reduzida". Sem React; teste: sp94.
 *
 * Esta é a trava da TELA. A API confere de novo ao gravar o pré-pedido, com a permissão do token.
 */

/** O código da permissão na sessão, `rotina/item`. O mesmo de `PermissoesDoWinthor.cs`. */
export const MARGEM_REDUZIDA = "201/17";

/** Se a pessoa pode reduzir a margem. Sem sessão, ou com a sessão ainda carregando, não pode. */
export function podeReduzirMargem(usuario: { permissoes?: readonly string[] } | null | undefined): boolean {
  return usuario?.permissoes?.includes(MARGEM_REDUZIDA) ?? false;
}

/**
 * O erro do campo Margem, ou nulo se a margem vale. O piso é a margem do SQL; nula conta como zero (o
 * `NVL` da consulta), e aí só a negativa é recusada. Percentual que não se lê (NaN) tem o próprio erro.
 */
export function erroDaMargem(margem: number, daTabela: number | null, podeReduzir: boolean): string | null {
  const piso = daTabela ?? 0;
  if (podeReduzir || !(margem < piso)) return null;
  return `Mínimo ${String(piso).replace(".", ",")}% (tabela de preço). Para reduzir, peça o item 17 da rotina 201.`;
}
