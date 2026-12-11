import { chaveDoTermo, type Carrinho, type ItemDoCarrinho } from "@/lib/carrinho";
import type { PedidoDeGravacao, PlanoDePagamento } from "@/types/pre-pedido";

/**
 * O pré-pedido montado do carrinho (spec docs/superpowers/specs/2026-12-11-simulador-gravar-pre-pedido-design.md).
 * Funções puras: quem grava é a API, que refaz a conta e confere (D12). Teste: sp51.
 *
 * Um pré-pedido por FORNECEDOR, juntando as filiais e os termos dele (D1). Em SQL seria um
 * GROUP BY CODFORNEC sobre os itens do carrinho.
 */

export interface FornecedorDoCarrinho {
  codFornec: number;
  fornecedor: string;
  itens: ItemDoCarrinho[];
  /** Os prazos escritos nos termos do fornecedor, sem repetir e sem vazios (D5: aviso, não bloqueio). */
  prazos: string[];
}

/** Os fornecedores do carrinho, na ordem em que aparecem. O produto novo (sem fornecedor) fica de fora. */
export function fornecedoresDoCarrinho(c: Carrinho): FornecedorDoCarrinho[] {
  const porFornecedor = new Map<number, FornecedorDoCarrinho>();
  for (const i of c.itens) {
    if (i.codFornec === null) continue;
    let f = porFornecedor.get(i.codFornec);
    if (!f) {
      f = { codFornec: i.codFornec, fornecedor: i.fornecedor, itens: [], prazos: [] };
      porFornecedor.set(i.codFornec, f);
    }
    f.itens.push(i);
    const prazo = c.condicoes[chaveDoTermo(i)]?.prazo.trim() ?? "";
    if (prazo !== "" && !f.prazos.includes(prazo)) f.prazos.push(prazo);
  }
  return [...porFornecedor.values()];
}

/**
 * O mesmo produto na mesma filial mais de uma vez (outra região, outro cenário): o pré-pedido aceita
 * uma linha por produto + filial, e a gravação bloqueia (D2). Cada grupo tem 2 itens ou mais.
 */
export function repetidos(itens: ItemDoCarrinho[]): ItemDoCarrinho[][] {
  const grupos = new Map<string, ItemDoCarrinho[]>();
  for (const i of itens) {
    const chave = `${i.codProd}|${i.codFilial}`;
    grupos.set(chave, [...(grupos.get(chave) ?? []), i]);
  }
  return [...grupos.values()].filter((g) => g.length > 1);
}

/** Por que estes itens não podem ser gravados, ou nulo. */
export function motivoDeBloqueio(itens: ItemDoCarrinho[]): string | null {
  if (itens.some((i) => i.codFornec === null)) {
    return "Há produto novo, sem cadastro: ele não vai ao pré-pedido. Remova-o do carrinho antes de gravar.";
  }
  const grupos = repetidos(itens);
  if (grupos.length > 0) {
    const lista = grupos.map((g) => `${g[0]?.codProd} na filial ${g[0]?.codFilial}`).join(", ");
    return `Produto repetido na mesma filial (${lista}): o pré-pedido aceita um por filial. Remova o que não quer.`;
  }
  return null;
}

/** O corpo do POST /api/simulador-preco/pre-pedidos (spec 7.2). */
export function pedidoDeGravacao(
  base: string,
  itens: ItemDoCarrinho[],
  codFornec: number,
  codPlPag: number,
  obs: string[],
): PedidoDeGravacao {
  return {
    base,
    codFornec,
    codPlPag,
    obs,
    itens: itens.map((i) => ({
      codProd: i.codProd,
      codFilial: i.codFilial,
      qtd: i.qtdComprada,
      netDigitado: i.netDigitado ? (i.custoSemSt ?? null) : null,
      percIpi: i.percIpi,
      esperado: { custo: i.custoCompra, net: i.custoSemSt ?? 0, stEntrada: i.vlStEntrada ?? 0, vlIpi: i.vlIpi },
    })),
  };
}

/** O carrinho sem o fornecedor gravado: os itens e as condições dos termos dele (D14). */
export function semOFornecedor(c: Carrinho, codFornec: number): Carrinho {
  const condicoes = { ...c.condicoes };
  for (const i of c.itens) if (i.codFornec === codFornec) delete condicoes[chaveDoTermo(i)];
  return { ...c, itens: c.itens.filter((i) => i.codFornec !== codFornec), condicoes };
}

/**
 * Os dias de um prazo, sem repetir e em ordem: "28/35/42 dias" → 28,35,42; "005" → 5; "À vista" e
 * "0-A VISTA" → 0. Compara pelos dias, porque a descrição do plano na PCPARCELASC é curta ("005") e o
 * prazo do termo vem escrito ("30/60/90 dias", "À vista e 14 dias").
 */
function diasDoPrazo(texto: string): string {
  const dias = new Set((texto.match(/\d+/g) ?? []).map(Number));
  if (/vista/i.test(texto)) dias.add(0);
  return [...dias].sort((a, b) => a - b).join("/");
}

/**
 * O aviso do quadro quando o prazo escrito no termo não bate com o plano escolhido (D5: avisa, não
 * bloqueia). Nulo sem prazo no termo, sem plano escolhido ou quando todos batem.
 */
export function avisoDePrazo(prazos: string[], plano: PlanoDePagamento | undefined): string | null {
  if (!plano || prazos.length === 0) return null;
  const doPlano = diasDoPrazo(plano.descricao);
  if (prazos.every((p) => diasDoPrazo(p) === doPlano)) return null;
  return `O prazo do termo (${prazos.join("; ")}) é diferente do plano escolhido (${plano.codigo} - ${plano.descricao}).`;
}

/** O botão diz em que base grava: "Gravar pré-pedido · Época Distribuição" (spec 6). */
export function rotuloDoBotao(base: { rotulo: string }): string {
  return `Gravar pré-pedido · ${base.rotulo}`;
}

/**
 * O texto da falha no quadro. Status 0 é a API sem resposta: a gravação pode ter terminado e só a
 * resposta se perdido, e por isso não se afirma "não gravou" — tentar de novo sem conferir faria
 * dois pré-pedidos (revisão final, 11/12/2026).
 */
export function mensagemDeFalha(status: number, mensagem: string): string {
  if (status === 0) {
    return "A API não respondeu, e não dá para saber se gravou. Confira os pré-pedidos do fornecedor na 9815 antes de tentar de novo.";
  }
  return `Não gravou: ${mensagem} O carrinho continua como estava.`;
}
