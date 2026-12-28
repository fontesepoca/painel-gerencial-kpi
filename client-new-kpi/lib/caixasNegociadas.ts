import { de, dividirArredondando, paraNumero } from "@/lib/decimalExato";
import { lerPreco } from "@/lib/simuladorPreco";

/**
 * AS CAIXAS NEGOCIADAS (spec 2026-12-28-simulador-caixas-negociadas-design; Gabriel, 28/12/2026: "não poderemos
 * adicionar 25 unidades, pois a caixa tem 24").
 *
 * O que se guarda é sempre a quantidade em UNIDADES, como a 9815 grava a `QTPEDIDA`: as caixas são calculadas para
 * mostrar. A caixa trocada na tela é do PRODUTO, como a `PCPRODUT.QTUNITCX`, e vive só na memória da página. Trocar a
 * caixa não muda as unidades (C4): se deixam de fechar, a linha avisa e não entra no carrinho (C6).
 *
 * Em SQL: `MOD(qtd, caixa) = 0`. Teste: sp105.
 */

/** As caixas trocadas na tela, por código do produto. Ausente = a do cadastro. */
export type CaixasTrocadas = Readonly<Record<string, number>>;
export const SEM_CAIXAS: CaixasTrocadas = Object.freeze({});

/** A caixa da conta: a trocada na tela, senão a do cadastro. Vazia ou menor que 1 conta 1, como na 9815. */
export function caixaQueVale(doCadastro: number | null, trocada: number | undefined): number {
  const caixa = trocada ?? doCadastro ?? 1;
  return caixa >= 1 ? caixa : 1;
}

/** Quantas caixas cabem inteiras e o que sobra, sem a imprecisão do `%` do JavaScript. */
function repartir(unidades: number, caixa: number): { inteiras: bigint; sobra: boolean } {
  const u = de(unidades);
  const c = de(caixa);
  const a = u.m * 10n ** BigInt(c.e);
  const b = c.m * 10n ** BigInt(u.e);
  return { inteiras: a / b, sobra: a % b !== 0n };
}

/** A quantidade é múltiplo da caixa? */
export function fechaCaixa(unidades: number, caixa: number): boolean {
  return !repartir(unidades, caixa).sobra;
}

/** As caixas de uma quantidade, com até 2 casas quando não fecha. Sem quantidade, sem caixas. */
export function caixasDasUnidades(unidades: number | null, caixa: number): number | null {
  return unidades === null ? null : paraNumero(dividirArredondando(de(unidades), de(caixa), 2));
}

/** "24 ou 48": os múltiplos de baixo e de cima. Abaixo de uma caixa, só o de cima. Sem ponto de milhar: é o que se digita. */
export function textoDasSugestoes(unidades: number, caixa: number): string {
  const { inteiras } = repartir(unidades, caixa);
  const multiplo = (n: bigint) => String(Number(n) * caixa).replace(".", ",");
  return inteiras > 0n ? `${multiplo(inteiras)} ou ${multiplo(inteiras + 1n)}` : multiplo(1n);
}

/** A frase inteira: a dica do campo e o motivo de a linha não entrar no carrinho. */
export function dicaDaCaixa(unidades: number, caixa: number): string {
  return `A caixa tem ${String(caixa).replace(".", ",")}: use ${textoDasSugestoes(unidades, caixa)}, ou troque a Qt unid. cx.`;
}

/**
 * Uma quantidade digitada: vazio = nulo, inválido ou negativo = NaN. "1.200" é mil e duzentos, e não 1,2 como no
 * preço: aqui não há centavos, e o ponto só pode ser o de milhar.
 */
export function lerQuantidade(texto: string): number | null {
  const limpo = texto.trim();
  return lerPreco(/^\d{1,3}(\.\d{3})+$/.test(limpo) ? limpo.replace(/\./g, "") : limpo);
}

/** O campo Qtd. negociada: as unidades, ou NaN se não fecham a caixa. */
export function lerUnidades(texto: string, caixa: number): number | null {
  const v = lerQuantidade(texto);
  return v === null || Number.isNaN(v) || fechaCaixa(v, caixa) ? v : Number.NaN;
}

/** O campo Caixas negociadas: devolve as UNIDADES (caixas × caixa). Só caixa inteira. */
export function lerCaixasNegociadas(texto: string, caixa: number): number | null {
  const v = lerQuantidade(texto);
  if (v === null || Number.isNaN(v)) return v;
  return Number.isInteger(v) ? v * caixa : Number.NaN;
}

/** O campo Qt unid. cx: inteiro de 1 para cima. Vazio = volta ao cadastro. */
export function lerCaixa(texto: string): number | null {
  const v = lerQuantidade(texto);
  if (v === null || Number.isNaN(v)) return v;
  return Number.isInteger(v) && v >= 1 ? v : Number.NaN;
}

/**
 * O que gravar ao SAIR de um campo; `undefined` = nada. O que se digita grava na hora, e quem digita 245 passa pelo 24,
 * que fecha: sem isto, ficariam 24 unidades que ninguém pediu. O valor recusado volta ao de quando a pessoa entrou.
 */
export function aoSairDoCampo(lido: number | null, gravado: number | null, naEntrada: number | null): number | null | undefined {
  return lido !== null && Number.isNaN(lido) && gravado !== naEntrada ? naEntrada : undefined;
}

/** Uma cópia com a caixa do produto trocada. Nulo, ou a mesma do cadastro, tira a troca. */
export function trocarCaixa(atuais: CaixasTrocadas, codProd: number, caixa: number | null, doCadastro: number | null): CaixasTrocadas {
  const copia: Record<string, number> = { ...atuais };
  if (caixa === null || caixa === caixaQueVale(doCadastro, undefined)) delete copia[codProd];
  else copia[codProd] = caixa;
  return copia;
}
