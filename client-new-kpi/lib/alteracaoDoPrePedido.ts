import type { ItemDoCarrinho } from "@/lib/carrinho";
import { arredondar, de, paraNumero } from "@/lib/decimalExato";
import { contarPendencias, type AjustesPorConsulta, type TotaisPorConsulta } from "@/lib/rascunhoSimulacao";
import { CASAS_DO_CALCULO } from "@/lib/simuladorPreco";
import { stEntradaDoCusto, stEntradaDoNet } from "@/lib/stEntrada";
import type { ItemDaLista } from "@/types/pre-pedido";
import type { AjusteDaLinha } from "@/types/simulador-preco";

/**
 * O carrinho da alteração do pré-pedido (spec docs/superpowers/specs/2026-12-14-simulador-alterar-cancelar-pre-pedido-design.md, 6.2).
 * Funções puras: a página consulta o simulador e passa, em `entrada`, como cada produto + filial
 * entraria no carrinho com a quantidade gravada (`itemParaOCarrinho`). Teste: sp61.
 */

/** Produto do pré-pedido que não entrou no carrinho da alteração, com o porquê (D8: nunca calado). */
export interface ItemQueNaoVoltou {
  codProd: number;
  codFilial: string;
  descricao: string | null;
  qtd: number;
  motivo: string;
}

export interface MontagemDaAlteracao {
  itens: ItemDoCarrinho[];
  /** A qtd. negociada de cada linha achada: vai para a grade (D15). */
  quantidades: { codProd: number; codFilial: string; qtd: number }[];
  naoVoltaram: ItemQueNaoVoltou[];
}

/**
 * Monta o carrinho da alteração. `entrada` devolve `undefined` quando a consulta não trouxe o produto
 * na filial; `{ item: null, motivo }` quando ele voltou mas não pode entrar (sem preço novo, por exemplo).
 * Em SQL: um LEFT JOIN dos itens do pré-pedido com as linhas da consulta, por produto + filial.
 */
export function montarAlteracao(
  itens: ItemDaLista[],
  entrada: (codProd: number, codFilial: string, qtd: number) => { item: ItemDoCarrinho | null; motivo: string | null } | undefined,
): MontagemDaAlteracao {
  const r: MontagemDaAlteracao = { itens: [], quantidades: [], naoVoltaram: [] };
  for (const i of itens) {
    const codFilial = i.codFilial.trim();
    const e = entrada(i.codProd, codFilial, i.qtPedida);
    if (e?.item) {
      r.itens.push(e.item);
      r.quantidades.push({ codProd: i.codProd, codFilial, qtd: i.qtPedida });
    } else {
      r.naoVoltaram.push({
        codProd: i.codProd,
        codFilial,
        descricao: i.descricao,
        qtd: i.qtPedida,
        motivo: e?.motivo ?? "Não voltou na consulta.",
      });
    }
  }
  return r;
}

/** O que o pré-pedido grava do preço de um item. */
export type PrecoGravado = Pick<ItemDaLista, "prNet" | "vlSt" | "vlIpi" | "percIva" | "percAliqInt" | "percAliqExt">;

/** O ST e o IPI são gravados com 4 casas; o NET, com 6. */
const FOLGA_DO_ST = 0.0002;

const seisCasas = (valor: number): number => paraNumero(arredondar(de(valor), CASAS_DO_CALCULO));

/**
 * De onde veio o NET gravado (spec 2026-12-29, 5.1). O pré-pedido não diz se ele foi digitado, mas o ST
 * diz: no preço do sistema ele é calculado sobre o CUSTO (NET + ST); no digitado, sobre o NET.
 * - `igual`: o gravado é o de hoje;
 * - `sistema`: o ST só bate com a conta do sistema (ou não há preço gravado) — vale o de hoje (T2);
 * - `digitado`: bate com a do digitado, com as duas (produto sem ST) ou com nenhuma — volta o gravado
 *   (T3, T4): na dúvida, o preço negociado não muda.
 */
export function origemDoPreco(g: PrecoGravado, netDeHoje: number): "igual" | "sistema" | "digitado" {
  if (!(g.prNet > 0)) return "sistema";
  if (seisCasas(g.prNet) === seisCasas(netDeHoje)) return "igual";
  const bate = (st: number) => Math.abs(st - g.vlSt) <= FOLGA_DO_ST;
  const doDigitado = bate(stEntradaDoNet(g.prNet, (g.vlIpi / g.prNet) * 100, g));
  return !doDigitado && bate(stEntradaDoCusto(g.prNet + g.vlSt, g)) ? "sistema" : "digitado";
}

/** O ajuste da linha com o NET gravado, como se o comprador o digitasse na grade. Só quando ele volta. */
export function comPrecoGravado(ajuste: AjusteDaLinha, g: PrecoGravado, netDeHoje: number): AjusteDaLinha {
  if (origemDoPreco(g, netDeHoje) !== "digitado") return ajuste;
  return { ...ajuste, preco: String(seisCasas(g.prNet)).replace(".", ","), precoNet: true };
}

/** Item cujo preço gravado não é o de hoje, e qual dos dois ficou na alteração (T2 e T3: nunca calado). */
export interface PrecoDiferente {
  codProd: number;
  codFilial: string;
  descricao: string | null;
  gravado: number;
  hoje: number;
  ficou: "gravado" | "hoje";
}

/** Os preços diferentes, na ordem do pré-pedido. `netDeHoje` nulo = o produto não entrou no carrinho, e a faixa já diz. */
export function precosDiferentes(
  itens: ItemDaLista[],
  netDeHoje: (codProd: number, codFilial: string) => number | undefined,
): PrecoDiferente[] {
  return itens.flatMap((i) => {
    const codFilial = i.codFilial.trim();
    const hoje = netDeHoje(i.codProd, codFilial);
    if (hoje === undefined) return [];
    const origem = origemDoPreco(i, hoje);
    if (origem === "igual") return [];
    const ficou = origem === "digitado" ? ("gravado" as const) : ("hoje" as const);
    return [{ codProd: i.codProd, codFilial, descricao: i.descricao, gravado: i.prNet, hoje, ficou }];
  });
}

const QUATRO_A_SEIS = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 4, maximumFractionDigits: 6 });

/** O que o aviso diz de um preço. Até 6 casas: com 4, dois preços diferentes poderiam sair iguais. */
export function textoDoPreco(p: PrecoDiferente): string {
  const gravado = QUATRO_A_SEIS.format(p.gravado);
  const hoje = QUATRO_A_SEIS.format(p.hoje);
  if (p.ficou === "hoje") return `o preço do sistema mudou de ${gravado} para ${hoje}. Ficou o de hoje.`;
  return `ficou o do pré-pedido, ${gravado} (${p.hoje > 0 ? `hoje é ${hoje}` : "hoje não há preço no cadastro"}).`;
}

/**
 * Se a GRADE da alteração mudou em relação à carregada (D12, ampliada pelo Gabriel em 14/12/2026): uma
 * qtd. digitada na grade e não levada ao carrinho também é alteração não gravada, e sair sem aviso a
 * perdia. Compara nos dois sentidos (linha nova, linha mudada e linha apagada), e os totais da
 * negociação, que na alteração começam vazios.
 */
export function gradeDaAlteracaoMudou(
  iniciais: AjustesPorConsulta,
  rascunhos: AjustesPorConsulta,
  totais: TotaisPorConsulta,
): boolean {
  if (rascunhos === iniciais && Object.keys(totais).length === 0) return false;
  return contarPendencias(iniciais, rascunhos) > 0 || contarPendencias(rascunhos, iniciais) > 0 || contarPendencias({}, totais) > 0;
}

/**
 * Se a alteração tem algo não gravado (D12): o carrinho difere do carregado (quantidade, item a mais
 * ou a menos, pela chave da linha) ou o quadro de gravar foi mexido.
 */
export function alteracaoMudou(carregado: ItemDoCarrinho[], atual: ItemDoCarrinho[], quadroMexido: boolean): boolean {
  if (quadroMexido || carregado.length !== atual.length) return true;
  const antes = new Map(carregado.map((i) => [i.chave, i.qtdComprada] as const));
  return atual.some((i) => antes.get(i.chave) !== i.qtdComprada);
}
