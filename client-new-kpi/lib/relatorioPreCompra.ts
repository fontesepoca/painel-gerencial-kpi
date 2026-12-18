import type {
  AjusteDaLinha,
  CamposDaReforma,
  ExtraDaLinha,
  FornecedorDoRelatorio,
  ProdutoSimulado,
} from "@/types/simulador-preco";
import { reformaDaLinha, type ContextoReforma, type ReformaDaLinha } from "@/lib/reformaDaLinha";
import { lerPreco, linhaCalculada, percentuaisEfetivos, stEfetivo } from "@/lib/simuladorPreco";
import { compraDaLinha } from "@/lib/stEntrada";
import {
  coberturaDoTotal,
  coberturaNoRitmoDoTotal,
  giroDoMes,
  ritmoDoMes,
  type RitmoDoMes,
} from "@/lib/coberturaDoEstoque";

/**
 * O Relatório Pré-Compra (spec 2026-12-15-simulador-relatorio-pre-compra): a linha do papel e as
 * folhas. Funções puras; a página junta a resposta da API, o digitado e a Reforma, e o componente
 * só desenha.
 *
 * Sem divergência entre a tela e o papel (Gabriel, 15/12/2026): o que a grade mostra sai daqui com
 * as MESMAS funções da grade (`linhaCalculada`, `reformaDaLinha`); só os campos que a grade não tem
 * vêm do `extra` (o SQL da 9815).
 */

/*
 * A ALTURA DA FOLHA, em milímetros, medida no navegador a 8pt (16/12/2026). A folha A4 deitada tem
 * 194mm úteis (210 − 2×8); o cabeçalho da folha leva 11,6. Cada produto leva o título (4,2), o SEU
 * cabeçalho das colunas (8,9; Gabriel, 16/12/2026: acima de cada produto, para ninguém se perder) e o
 * fio com a margem (1,9), mais uma linha dupla (6,62) por filial e uma pelo TOTAL. Com as folgas:
 * 3 produtos de até 5 filiais por folha; de 6 a 10 filiais, 2. (A 7pt e sem o cabeçalho por produto
 * eram 30 linhas duplas; com 32 o último produto saltava para uma página em branco.)
 */
/** O que sobra para os produtos: 194 − 12 do cabeçalho da folha − 2 de folga. */
export const ALTURA_UTIL_DA_FOLHA_MM = 180;
/** Uma filial (ou o TOTAL): duas linhas de 8pt × 1,15 e o fio. Medido: 6,62. */
export const ALTURA_DA_LINHA_DUPLA_MM = 6.7;
/** O que todo produto leva além das linhas: título 4,2 + cabeçalho das colunas 8,9 + fio e margem 1,9. */
export const ALTURA_FIXA_DO_PRODUTO_MM = 15.5;
/**
 * O respiro (Gabriel, 16/12/2026: os 3 produtos têm de ocupar a folha, sem o branco embaixo). A letra
 * não cresce mais (a largura das colunas é o limite), então a sobra de altura da folha vira espaço em
 * cada linha dupla, até este máximo: uma folha com um produto só não estica as linhas sem fim.
 */
export const RESPIRO_MAXIMO_MM = 15;
/**
 * A folga da folha (Gabriel, 17/12/2026: "não beirar muito as margens"): o respiro e o vão esticam
 * os produtos só até 180 − 6 = 174mm. A conta de quantos cabem continua nos 180: a folga só limita
 * o quanto a folha estica, nunca tira um produto dela.
 */
export const FOLGA_DA_FOLHA_MM = 6;
/** A altura até onde o respiro e o vão esticam os produtos. */
const ALTURA_PARA_ESTICAR_MM = ALTURA_UTIL_DA_FOLHA_MM - FOLGA_DA_FOLHA_MM;
/**
 * O vão acima de cada produto (Gabriel, 17/12/2026, rascunho com 3 retângulos: cada produto ocupa o
 * seu terço da folha, com só um espaço pequeno entre eles). Sai PRIMEIRO, até este máximo; o resto
 * da altura vai para as linhas ({@link RESPIRO_MAXIMO_MM}). O mesmo vão em todos: o quadro fica
 * distribuído por igual.
 */
export const VAO_MAXIMO_MM = 3;
/** Até 3 produtos por folha (Gabriel, 16/12/2026; a 9815 põe 4). Com muitas filiais, menos. */
export const PRODUTOS_POR_FOLHA = 3;

/** A faixa da Reforma no papel: os números, ou o motivo de não haver número. */
export type ReformaNoPapel =
  | {
      cbsPct: number | null;
      ibsPct: number | null;
      cbs: number | null;
      ibs: number | null;
      net: number | null;
      gross: number | null;
      difValor: number | null;
      difPct: number | null;
    }
  | { motivo: string };

export interface LinhaDoRelatorio {
  produto: ProdutoSimulado;
  extra: ExtraDaLinha | null;
  /** O digitado: Qde negociada, bonificada e o NET de compra digitado (sem ST). */
  compra: { qde: number | null; bonif: number | null; preco: number | null };
  /** A verba efetiva da linha (já dividida pela família, como na grade). */
  verba: { pct: number | null; valor: number | null };
  /** O preço simulado: os mesmos preço futuro e final da grade (D7). */
  simulado: { futuro: number | null; final: number | null };
  /** O G. Mês da 9815 — média dos 3 meses fechados, 2 casas — sobre as vendas da grade (data mart, 17/12/2026). */
  giroMes: number;
  /** O ritmo do mês atual pelos dias úteis, ou o motivo de não haver (spec 2026-12-17-simulador-giro-e-cobertura). */
  ritmo: RitmoDoMes;
  reforma: ReformaNoPapel;
}

export interface TotalDoProduto {
  qtVendMes: number;
  qtVendMes1: number;
  qtVendMes2: number;
  qtVendMes3: number;
  giroMes: number;
  pendente: number;
  transito: number;
  qtReserv: number;
  qtDisp: number;
  qtAvaria: number;
  qtFuro: number;
  qtVencido: number;
  compraQde: number;
  compraBonif: number;
  /** Σ Disp ÷ Σ G. Mês das filiais (cada uma uma vez); `Infinity` = s/giro; `null` = nada. */
  cobertura: number | null;
  /** Σ Disp ÷ Σ Ritmo, só das filiais com ritmo; `null` quando nenhuma tem. */
  coberturaRitmo: number | null;
}

export interface ProdutoDoRelatorio {
  codProd: number;
  descricao: string;
  codFornec: number;
  linhas: LinhaDoRelatorio[];
  total: TotalDoProduto;
}

export interface Folha {
  fornecedor: FornecedorDoRelatorio;
  produtos: ProdutoDoRelatorio[];
  /** Página X… */
  numero: number;
  /** …de Y. */
  total: number;
  /** Os mm a mais em cada linha dupla desta folha, para os produtos ocuparem a altura (até 15). */
  respiro: number;
  /** Os mm a mais acima de cada produto, com a sobra depois do respiro (até 3), antes do respiro. */
  vao: number;
}

const positivo = (v: number | null | undefined): number | null => (v !== null && v !== undefined && v > 0 ? v : null);
const nvl0 = (v: number | null | undefined): number => (v === null || v === undefined || Number.isNaN(v) ? 0 : v);
const duasCasas = (v: number): number => Math.round(v * 100) / 100;

function motivoDe(r: ReformaDaLinha): string {
  switch (r.caso) {
    case "semCadastro":
      return "Sem tributação RTC";
    case "indisponivel":
      return "Calculadora indisponível";
    case "semResposta":
      return "Sem resposta da calculadora";
    case "inconsistencia":
      return "Inconsistência";
    case "carregando":
      return "Calculando";
    case "calculado":
      return "";
  }
}

/**
 * Uma linha do papel. `campos` são os campos da Reforma EFETIVOS (com os totais da negociação já
 * divididos — `camposEfetivosDaConsulta`), os mesmos que a grade passa à Reforma.
 */
export function linhaDoRelatorio(
  p: ProdutoSimulado,
  ajuste: AjusteDaLinha | undefined,
  campos: CamposDaReforma | undefined,
  ctx: ContextoReforma,
  extra: ExtraDaLinha | null,
): LinhaDoRelatorio {
  const conta = linhaCalculada(p, ajuste);
  const digitado = lerPreco(ajuste?.preco ?? "");
  const preco = digitado === null || Number.isNaN(digitado) ? null : compraDaLinha(p, ajuste).net;

  const r = reformaDaLinha(
    { produto: p, linha: conta, percentuais: percentuaisEfetivos(p, ajuste), st: stEfetivo(p, ajuste), campos },
    ctx,
  );
  const reforma: ReformaNoPapel =
    r.caso === "calculado"
      ? {
          cbsPct: r.resultado.efetivaCbs,
          ibsPct: r.resultado.efetivaIbs,
          cbs: r.resultado.cbs,
          ibs: r.resultado.ibs,
          net: r.resultado.baseSaida,
          gross: r.resultado.precoNovo,
          difValor: r.difReais,
          difPct: r.difPct,
        }
      : { motivo: motivoDe(r) };

  return {
    produto: p,
    extra,
    compra: { qde: positivo(campos?.qtdComprada), bonif: positivo(campos?.qtdBonificada), preco },
    verba: { pct: positivo(campos?.verbaPct), valor: positivo(campos?.verbaFixa) },
    simulado: { futuro: conta.prFuturo, final: conta.prFinal },
    giroMes: giroDoMes(p.qtVendMes1, p.qtVendMes2, p.qtVendMes3),
    ritmo: ritmoDoMes(p.qtVendMes, p.diasUteisPassados ?? 0, p.diasUteisMes ?? 0),
    reforma,
  };
}

/**
 * O TOTAL de um produto. As quantidades da FILIAL (vendas, estoque, P.Pend, Tr:) contam uma vez por
 * filial: a linha "#2" é a mesma filial com outra tributação, e repetir o estoque dela dobraria o
 * total. A quantidade comprada é de cada linha, e soma todas.
 */
export function totalDoProduto(linhas: LinhaDoRelatorio[]): TotalDoProduto {
  const t: TotalDoProduto = {
    qtVendMes: 0, qtVendMes1: 0, qtVendMes2: 0, qtVendMes3: 0, giroMes: 0, pendente: 0, transito: 0,
    qtReserv: 0, qtDisp: 0, qtAvaria: 0, qtFuro: 0, qtVencido: 0, compraQde: 0, compraBonif: 0,
    cobertura: null, coberturaRitmo: null,
  };
  const filiais = new Set<string>();
  // As coberturas do TOTAL: soma antes de dividir, uma vez por filial (17/12/2026).
  const giros: { disp: number; giro: number }[] = [];
  const ritmos: { disp: number; ritmo: RitmoDoMes }[] = [];
  for (const l of linhas) {
    t.compraQde += nvl0(l.compra.qde);
    t.compraBonif += nvl0(l.compra.bonif);
    const filial = (l.produto.codFilial ?? "").trim();
    if (filiais.has(filial)) continue;
    filiais.add(filial);
    const p = l.produto;
    t.qtVendMes += nvl0(p.qtVendMes);
    t.qtVendMes1 += nvl0(p.qtVendMes1);
    t.qtVendMes2 += nvl0(p.qtVendMes2);
    t.qtVendMes3 += nvl0(p.qtVendMes3);
    t.giroMes = duasCasas(t.giroMes + l.giroMes);
    t.qtReserv += nvl0(p.qtReserv);
    t.qtDisp += nvl0(p.estoqueDisponivel);
    t.pendente += nvl0(l.extra?.pendente);
    t.transito += nvl0(l.extra?.transito);
    t.qtAvaria += nvl0(l.extra?.qtAvaria);
    t.qtFuro += nvl0(l.extra?.qtFuro);
    t.qtVencido += nvl0(l.extra?.qtVencido);
    giros.push({ disp: nvl0(p.estoqueDisponivel), giro: l.giroMes });
    ritmos.push({ disp: nvl0(p.estoqueDisponivel), ritmo: l.ritmo });
  }
  t.cobertura = coberturaDoTotal(giros);
  t.coberturaRitmo = coberturaNoRitmoDoTotal(ritmos);
  return t;
}

/**
 * As linhas em produtos: por fornecedor (na ordem em que aparecem), depois por produto (idem). Um
 * fornecedor fica junto mesmo que a grade o intercale com outro: cada um ganha folhas próprias.
 */
export function agruparProdutos(linhas: LinhaDoRelatorio[]): ProdutoDoRelatorio[] {
  const porFornecedor = new Map<number, Map<number, LinhaDoRelatorio[]>>();
  for (const l of linhas) {
    const fornec = l.produto.codFornec ?? 0;
    let produtos = porFornecedor.get(fornec);
    if (!produtos) porFornecedor.set(fornec, (produtos = new Map()));
    const doProduto = produtos.get(l.produto.codProd);
    if (doProduto) doProduto.push(l);
    else produtos.set(l.produto.codProd, [l]);
  }
  const saida: ProdutoDoRelatorio[] = [];
  for (const [codFornec, produtos] of porFornecedor) {
    for (const [codProd, ls] of produtos) {
      saida.push({ codProd, descricao: ls[0]?.produto.descricao ?? "", codFornec, linhas: ls, total: totalDoProduto(ls) });
    }
  }
  return saida;
}

/** A altura de um produto com `filiais` linhas, em mm: o fixo + uma linha dupla por filial e o TOTAL. */
const alturaDoProduto = (filiais: number): number =>
  ALTURA_FIXA_DO_PRODUTO_MM + (filiais + 1) * ALTURA_DA_LINHA_DUPLA_MM;

/**
 * A sobra de altura da folha (174 = 180 − a folga, menos o que os produtos e os vãos usam) repartida
 * pelas linhas duplas (as filiais e os TOTAIS), em décimos de mm para baixo e no máximo
 * {@link RESPIRO_MAXIMO_MM}. Para baixo: o produto nunca passa da folha. Sem sobra, zero.
 */
function respiroDaFolha(produtos: ProdutoDoRelatorio[], vao: number): number {
  const usada = produtos.reduce((s, p) => s + alturaDoProduto(p.linhas.length) + vao, 0);
  const linhas = produtos.reduce((s, p) => s + p.linhas.length + 1, 0);
  const sobra = ALTURA_PARA_ESTICAR_MM - usada;
  if (sobra <= 0 || linhas === 0) return 0;
  return Math.min(RESPIRO_MAXIMO_MM, Math.floor((sobra / linhas) * 10 + 1e-9) / 10);
}

/**
 * O vão acima de cada produto, antes do respiro: a sobra da folha repartida pelos produtos, em
 * décimos de mm para baixo e no máximo {@link VAO_MAXIMO_MM}. Para baixo: a folha nunca passa da altura.
 */
function vaoDaFolha(produtos: ProdutoDoRelatorio[]): number {
  if (produtos.length === 0) return 0;
  const usada = produtos.reduce((s, p) => s + alturaDoProduto(p.linhas.length), 0);
  const sobra = ALTURA_PARA_ESTICAR_MM - usada;
  if (sobra <= 0) return 0;
  return Math.min(VAO_MAXIMO_MM, Math.floor((sobra / produtos.length) * 10 + 1e-9) / 10);
}

/**
 * As folhas, na ordem: fecha a folha ao trocar de fornecedor, ao chegar a 3 produtos ou quando o
 * próximo não cabe na altura da folha. Um produto nunca se parte; o maior que a folha sai sozinho. Menos
 * produtos por folha com muitas filiais — a fonte não diminui (D1).
 */
export function montarFolhas(produtos: ProdutoDoRelatorio[], fornecedores: FornecedorDoRelatorio[]): Folha[] {
  const cabecalho = (codFornec: number): FornecedorDoRelatorio =>
    fornecedores.find((f) => f.codFornec === codFornec) ?? {
      codFornec, fornecedor: "", contato: null, telRep: null, telFab: null, prazoPagamento: null,
    };

  const grupos: { fornecedor: FornecedorDoRelatorio; produtos: ProdutoDoRelatorio[] }[] = [];
  let atual: { fornecedor: FornecedorDoRelatorio; produtos: ProdutoDoRelatorio[] } | null = null;
  let usadas = 0;
  for (const p of produtos) {
    const cabe =
      atual !== null &&
      atual.fornecedor.codFornec === p.codFornec &&
      atual.produtos.length < PRODUTOS_POR_FOLHA &&
      usadas + alturaDoProduto(p.linhas.length) <= ALTURA_UTIL_DA_FOLHA_MM;
    if (!cabe || atual === null) {
      atual = { fornecedor: cabecalho(p.codFornec), produtos: [] };
      grupos.push(atual);
      usadas = 0;
    }
    atual.produtos.push(p);
    usadas += alturaDoProduto(p.linhas.length);
  }
  return grupos.map((g, i) => {
    const vao = vaoDaFolha(g.produtos);
    return { ...g, numero: i + 1, total: grupos.length, respiro: respiroDaFolha(g.produtos, vao), vao };
  });
}

/**
 * A região no cabeçalho da folha: uma só ("1 — MINAS GERAIS") quando todas as filiais usam a mesma;
 * senão, por filial ("F7: 1 · F27: 83").
 */
export function regiaoNoPapel(regioes: ReadonlyArray<{ codFilial: string; numRegiao: number; nome: string | null }>): string {
  const primeira = regioes[0];
  if (primeira === undefined) return "";
  if (regioes.every((r) => r.numRegiao === primeira.numRegiao)) {
    return primeira.nome ? `${primeira.numRegiao} — ${primeira.nome}` : String(primeira.numRegiao);
  }
  return regioes.map((r) => `F${r.codFilial.trim()}: ${r.numRegiao}`).join(" · ");
}

// ── A cor no número (Gabriel, 15/12/2026): só o que pede ação do comprador ──

/** A cobertura de estoque abaixo disto (em meses) é risco de faltar; acima de MAXIMA, estoque parado. */
// A cobertura saiu para lib/coberturaDoEstoque.ts (17/12/2026, spec 2026-12-17-simulador-giro-e-
// cobertura): as mesmas contas na grade e no papel. Reexportadas aqui para quem já importava daqui.
export {
  COBERTURA_MAXIMA,
  COBERTURA_MINIMA,
  coberturaEmMeses,
  sinalDaCobertura,
  type SinalDaCobertura,
} from "@/lib/coberturaDoEstoque";

/** O preço simulado contra o PV de hoje: desce (verde) ou sobe (vermelho). Sem um dos dois, nada. */
export function sinalDoPreco(simulado: number | null | undefined, pv: number | null | undefined): "desce" | "sobe" | null {
  if (simulado === null || simulado === undefined || pv === null || pv === undefined || pv <= 0) return null;
  if (simulado < pv) return "desce";
  if (simulado > pv) return "sobe";
  return null;
}

/** A diferença da Reforma: positiva encarece (vermelho), negativa barateia (verde). */
export function sinalDaDiferenca(dif: number | null | undefined): "barateia" | "encarece" | null {
  if (dif === null || dif === undefined || dif === 0) return null;
  return dif > 0 ? "encarece" : "barateia";
}

/** Quantas folhas, para o quadro de antes de imprimir (sem a resposta da API ainda). */
export function estimarFolhas(totalProdutos: number, filiais: number): number {
  if (totalProdutos <= 0) return 0;
  const porFolha = Math.max(1, Math.min(PRODUTOS_POR_FOLHA, Math.floor(ALTURA_UTIL_DA_FOLHA_MM / alturaDoProduto(filiais))));
  return Math.ceil(totalProdutos / porFolha);
}
