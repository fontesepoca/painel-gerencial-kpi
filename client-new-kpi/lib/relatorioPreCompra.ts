import type {
  AjusteDaLinha,
  CamposDaReforma,
  ExtraDaLinha,
  FornecedorDoRelatorio,
  ProdutoSimulado,
  ResumoDoFornecedor,
} from "@/types/simulador-preco";
import { linhasDoResumoEstoque, linhasDoResumoImpostos, totalDoFornecedor } from "@/lib/resumoDoFornecedor";
import { aliquotaEfetiva, reformaDaLinha, valorDaCbsEDoIbs, type ContextoReforma, type ReformaDaLinha } from "@/lib/reformaDaLinha";
import { lerPreco, linhaCalculada, percentuaisEfetivos, stEfetivo } from "@/lib/simuladorPreco";
import { compraDaLinha, percentualStEntrada } from "@/lib/stEntrada";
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
 * A ALTURA DA FOLHA, em milímetros, medida no navegador a 9pt (23/12/2026). A folha A4 deitada tem
 * 194mm úteis (210 − 2×8); o cabeçalho da folha leva 12,8. Cada produto leva a margem e o fio de cima,
 * o título, a faixa dos grupos e o TOTAL com os títulos de cada soma (22,95), mais, por filial, os
 * rótulos e os números das duas linhas (13,42). 2 produtos por folha até 6 filiais (com 5 e 6, só com o
 * APERTO, {@link PASSO_DO_APERTO}); de 7 em diante, 1. Mudou a letra ou uma entrelinha no CSS? Meça de
 * novo: a conta errada manda o segundo produto para a página seguinte, sozinho.
 */
/** O que sobra para os produtos: 194 − 12,8 do cabeçalho da folha − 1,2 de folga. */
export const ALTURA_UTIL_DA_FOLHA_MM = 180;
/**
 * O TOTAL: rótulos e somas das duas linhas, como uma filial (Gabriel, 21/12/2026: o título de cada soma).
 * As alturas são a 9pt, medidas no navegador em 23/12/2026 (a 8pt, o TOTAL e a filial eram 12,06).
 */
export const ALTURA_DO_TOTAL_MM = 13.45;
/** O que todo produto leva além das filiais: margem e fio, título, faixa dos grupos e TOTAL. Medido: 22,95. */
export const ALTURA_FIXA_DO_PRODUTO_MM = 23;
/** Uma filial: rótulos da linha 1, números da linha 1, rótulos da linha 2, números da linha 2. Medido: 13,42. */
export const ALTURA_DA_FILIAL_MM = 13.45;
/** O fixo do produto com o aperto máximo (entrelinha 0,95). Medido: 20,85. */
export const ALTURA_FIXA_APERTADA_MM = 20.9;
/** Uma filial com o aperto máximo (entrelinha 0,95 e sem a folga de cima dos rótulos). Medido: 11,32. */
export const ALTURA_DA_FILIAL_APERTADA_MM = 11.35;
/**
 * O APERTO (Gabriel, 21/12/2026: "reduzir aos poucos o espaço ao inserir mais filiais, para os
 * produtos caberem, sem alterar a visualização"). Quando o próximo produto só cabe apertado, a folha
 * leva um aperto entre 0 e 1, de 5 em 5% para cima: o CSS encolhe a entrelinha de 1,15 até 0,95 na
 * mesma proporção (`--rpc-aperto`). A letra, as cores e as larguras não mudam. Folha apertada não
 * tem respiro nem vão. O mínimo era 1,0; o 0,95 (23/12/2026) é o que põe 2 produtos de 6 filiais, a
 * empresa inteira, na mesma folha a 9pt.
 */
export const PASSO_DO_APERTO = 0.05;
/**
 * O respiro (Gabriel, 16/12/2026: os produtos têm de ocupar a folha, sem o branco embaixo). A letra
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
/** Até 2 produtos por folha (Gabriel, 23/12/2026; eram 3, e a 9815 põe 4). Com muitas filiais, 1. */
export const PRODUTOS_POR_FOLHA = 2;
/** Quantas cores a paleta das filiais tem: `.rpc-cor-0` a `.rpc-cor-7`, no `globals.css`. */
const CORES_DAS_FILIAIS = 8;

/*
 * O RESUMO DO FORNECEDOR (spec 2026-12-18): as alturas, em mm, a 7pt. Medidas no navegador em
 * 18/12/2026 (234, 6 filiais): título 7, cabeçalho 6,1 (o do Estoque, de uma linha, 3), linha 3,4,
 * pé 4. O cabeçalho de 6 sobra no Estoque: a conta erra para o lado seguro.
 */
/** O título do bloco ("RESUMO FATURAMENTO"). */
export const ALTURA_DO_TITULO_DO_BLOCO_MM = 7;
/** O cabeçalho das colunas do bloco (duas linhas: o mês e as colunas). */
export const ALTURA_DO_CABECALHO_DO_BLOCO_MM = 6;
/** Uma linha de um bloco do resumo. */
export const ALTURA_DA_LINHA_DO_RESUMO_MM = 3.4;
/** O espaço antes de cada bloco. */
export const ESPACO_ENTRE_BLOCOS_MM = 5;
/** O pé do bloco de verbas: "(*) São consideradas as verbas do grupo…". */
const ALTURA_DO_PE_MM = 4;
/** Acima da linha TOTAL FORNECEDOR: a margem (1,4) e o fio preto (0,5) da caixa do produto. Medido 18/12. */
const ACIMA_DO_TOTAL_DO_FORNECEDOR_MM = 2;

/** A faixa da Reforma no papel: os números, ou o motivo de não haver número. */
export type ReformaNoPapel =
  | {
      /** CBS % + IBS %, a mesma coluna da grade, e o valor dos dois somado (Gabriel, 29/12/2026: uma coluna só). */
      aliquotaEfetiva: number | null;
      cbsIbs: number | null;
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
  /**
   * A ST ult ent (Gabriel, 23/12/2026): o valor por unidade e o % da coluna "ST entrada" da grade, com
   * o IVA e as alíquotas da última entrada. O valor já está dentro do custo de compra.
   */
  stEntrada: { valor: number; pct: number };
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

/** Os blocos do resumo, na ordem da 9815. */
export type BlocoDoResumo = "total" | "faturamento" | "verbas" | "estoque" | "impostos";

/**
 * Um pedaço de um bloco do resumo numa folha: as linhas [inicio, fim) do bloco. Só o Resumo Estoque e
 * o Resumo Impostos se partem, e só entre filiais; a parte seguinte repete o cabeçalho com
 * "(continuação)".
 */
export interface PedacoDoResumo {
  bloco: BlocoDoResumo;
  codFornec: number;
  inicio: number;
  fim: number;
  continuacao: boolean;
  /** Só no bloco "total": a soma dos produtos impressos do fornecedor. */
  totalDoFornecedor?: TotalDoProduto;
}

export interface Folha {
  fornecedor: FornecedorDoRelatorio;
  produtos: ProdutoDoRelatorio[];
  /** Os pedaços do resumo nesta folha, depois dos produtos (vazio nas folhas só de produtos). */
  pedacosDoResumo: PedacoDoResumo[];
  /** Os mm que a folha usa (produtos + resumo), sem respiro e vão. */
  alturaUsada: number;
  /** Página X… */
  numero: number;
  /** …de Y. */
  total: number;
  /** Os mm a mais em cada linha dupla desta folha, para os produtos ocuparem a altura (até 15). */
  respiro: number;
  /** Os mm a mais acima de cada produto, com a sobra depois do respiro (até 3), antes do respiro. */
  vao: number;
  /** De 0 a 1: quanto a entrelinha desta folha encolhe para os produtos caberem ({@link PASSO_DO_APERTO}). */
  aperto: number;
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
  const compra = compraDaLinha(p, ajuste);
  const preco = digitado === null || Number.isNaN(digitado) ? null : compra.net;

  const r = reformaDaLinha(
    { produto: p, linha: conta, percentuais: percentuaisEfetivos(p, ajuste), st: stEfetivo(p, ajuste), campos },
    ctx,
  );
  const reforma: ReformaNoPapel =
    r.caso === "calculado"
      ? {
          aliquotaEfetiva: aliquotaEfetiva(r.resultado),
          cbsIbs: valorDaCbsEDoIbs(r.resultado),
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
    stEntrada: { valor: compra.stEntrada, pct: percentualStEntrada(p) },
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

/**
 * A COR PADRÃO DA FILIAL (Gabriel, 23/12/2026: "independente da ordem"): o número da cor (0 a 7), que
 * sai só do código — o resto da divisão por 8, um MOD(codfilial, 8). A filial 7 tem a mesma cor em
 * qualquer consulta, e não há lista para manter. As seis do simulador (7, 12, 24, 25, 27 e 34) dão
 * restos diferentes; códigos a um múltiplo de 8 (a 12 e a 28) teriam a mesma cor. Sem código, a cor 0.
 */
export function corDaFilial(codFilial: string): number {
  const codigo = Number(codFilial);
  return Number.isInteger(codigo) && codigo > 0 ? codigo % CORES_DAS_FILIAIS : 0;
}

/** O código da filial da linha, sem espaços. */
export function filialDaLinha(l: LinhaDoRelatorio): string {
  return (l.produto.codFilial ?? "").trim();
}

/** A altura de um produto com `filiais` linhas, em mm, com o `aperto` (0 a 1) da folha. */
const alturaDoProduto = (filiais: number, aperto = 0): number =>
  ALTURA_FIXA_DO_PRODUTO_MM -
  aperto * (ALTURA_FIXA_DO_PRODUTO_MM - ALTURA_FIXA_APERTADA_MM) +
  filiais * (ALTURA_DA_FILIAL_MM - aperto * (ALTURA_DA_FILIAL_MM - ALTURA_DA_FILIAL_APERTADA_MM));

/** A altura de vários produtos juntos, com o mesmo aperto. */
const alturaDosProdutos = (produtos: ProdutoDoRelatorio[], aperto = 0): number =>
  produtos.reduce((s, p) => s + alturaDoProduto(p.linhas.length, aperto), 0);

/**
 * O aperto da folha: 0 se os produtos cabem soltos; senão, o menor múltiplo de {@link PASSO_DO_APERTO}
 * que os faz caber nos 180mm, no máximo 1 (um produto maior que a folha sai sozinho, no aperto máximo).
 */
function apertoDaFolha(produtos: ProdutoDoRelatorio[]): number {
  const solto = alturaDosProdutos(produtos);
  if (solto <= ALTURA_UTIL_DA_FOLHA_MM + 1e-9) return 0;
  const ganho = solto - alturaDosProdutos(produtos, 1);
  if (ganho <= 0) return 1;
  const passos = Math.ceil(((solto - ALTURA_UTIL_DA_FOLHA_MM) / ganho) / PASSO_DO_APERTO - 1e-9);
  return Math.min(1, Math.round(passos * PASSO_DO_APERTO * 100) / 100);
}

/**
 * A sobra de altura da folha (174 = 180 − a folga, menos o que os produtos e os vãos usam) repartida
 * pelas linhas duplas (as filiais e os TOTAIS), em décimos de mm para baixo e no máximo
 * {@link RESPIRO_MAXIMO_MM}. Para baixo: o produto nunca passa da folha. Sem sobra, zero.
 */
function respiroDaFolha(produtos: ProdutoDoRelatorio[], vao: number): number {
  const usada = alturaDosProdutos(produtos) + produtos.length * vao;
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
  const usada = alturaDosProdutos(produtos);
  const sobra = ALTURA_PARA_ESTICAR_MM - usada;
  if (sobra <= 0) return 0;
  return Math.min(VAO_MAXIMO_MM, Math.floor((sobra / produtos.length) * 10 + 1e-9) / 10);
}

/**
 * As folhas, na ordem: fecha a folha ao trocar de fornecedor, ao chegar a 2 produtos ou quando o
 * próximo não cabe na altura da folha nem com o aperto máximo. Um produto nunca se parte; o maior que a folha sai sozinho. Menos
 * produtos por folha com muitas filiais — a fonte não diminui (D1).
 */
export function montarFolhas(
  produtos: ProdutoDoRelatorio[],
  fornecedores: FornecedorDoRelatorio[],
  resumos: readonly ResumoDoFornecedor[] = [],
): Folha[] {
  const cabecalho = (codFornec: number): FornecedorDoRelatorio =>
    fornecedores.find((f) => f.codFornec === codFornec) ?? {
      codFornec, fornecedor: "", contato: null, telRep: null, telFab: null, prazoPagamento: null,
    };

  type Grupo = {
    fornecedor: FornecedorDoRelatorio;
    produtos: ProdutoDoRelatorio[];
    pedacosDoResumo: PedacoDoResumo[];
    usadas: number;
    aperto: number;
  };
  const grupos: Grupo[] = [];
  let atual: Grupo | null = null;
  for (const p of produtos) {
    // Cabe se a folha, com ele, fecha nos 180mm no aperto máximo; o aperto de verdade sai depois.
    const cabe =
      atual !== null &&
      atual.fornecedor.codFornec === p.codFornec &&
      atual.produtos.length < PRODUTOS_POR_FOLHA &&
      alturaDosProdutos([...atual.produtos, p], 1) <= ALTURA_UTIL_DA_FOLHA_MM + 1e-9;
    if (!cabe || atual === null) {
      atual = { fornecedor: cabecalho(p.codFornec), produtos: [], pedacosDoResumo: [], usadas: 0, aperto: 0 };
      grupos.push(atual);
    }
    atual.produtos.push(p);
  }
  // O aperto de cada folha (o menor que basta) e a altura que ela usa com ele: o resumo do
  // fornecedor só entra na sobra de verdade.
  for (const g of grupos) {
    g.aperto = apertoDaFolha(g.produtos);
    g.usadas = alturaDosProdutos(g.produtos, g.aperto);
  }

  // O resumo de cada fornecedor, logo depois da ÚLTIMA folha dos produtos dele.
  const comResumo: Grupo[] = [];
  grupos.forEach((g, i) => {
    comResumo.push(g);
    const ultimaDoFornecedor = grupos[i + 1]?.fornecedor.codFornec !== g.fornecedor.codFornec;
    const resumo = resumos.find((r) => r.codFornec === g.fornecedor.codFornec);
    if (!ultimaDoFornecedor || !resumo) return;
    const dosProdutos = grupos.filter((x) => x.fornecedor.codFornec === g.fornecedor.codFornec).flatMap((x) => x.produtos);
    let folha = g;
    const novaFolha = (): Grupo => {
      folha = { fornecedor: g.fornecedor, produtos: [], pedacosDoResumo: [], usadas: 0, aperto: 0 };
      comResumo.push(folha);
      return folha;
    };
    for (const bloco of blocosDoResumo(resumo, dosProdutos)) {
      encaixarBloco(bloco, () => folha, novaFolha);
    }
  });

  return comResumo.map((g, i) => {
    const temResumo = g.pedacosDoResumo.length > 0;
    const solta = !temResumo && g.aperto === 0;
    const vao = solta ? vaoDaFolha(g.produtos) : 0;
    return {
      fornecedor: g.fornecedor,
      produtos: g.produtos,
      pedacosDoResumo: g.pedacosDoResumo,
      alturaUsada: g.usadas,
      numero: i + 1,
      total: comResumo.length,
      respiro: solta ? respiroDaFolha(g.produtos, vao) : 0,
      vao,
      aperto: g.aperto,
    };
  });
}

/** Um bloco do resumo pronto para encaixar: as alturas de cada linha e onde ele pode partir. */
interface BlocoParaEncaixar {
  bloco: BlocoDoResumo;
  codFornec: number;
  /** O que vai acima das linhas (espaço, título e cabeçalho), repetido em cada continuação. */
  cabeca: number;
  /** O que vai abaixo da última linha (o pé das verbas). */
  pe: number;
  linhas: number;
  alturaDaLinha: number;
  /** Os fins permitidos de um pedaço que não é o último (depois do subtotal de uma filial). */
  cortes: number[] | null;
  totalDoFornecedor?: TotalDoProduto;
}

const CABECA_DO_BLOCO_MM = ESPACO_ENTRE_BLOCOS_MM + ALTURA_DO_TITULO_DO_BLOCO_MM + ALTURA_DO_CABECALHO_DO_BLOCO_MM;

/** Os cinco blocos de um fornecedor, na ordem da 9815. Faturamento e verbas vazios levam uma linha ("Sem movimento"). */
function blocosDoResumo(r: ResumoDoFornecedor, produtos: ProdutoDoRelatorio[]): BlocoParaEncaixar[] {
  const cortesDe = (linhas: { tipo: string }[]): number[] =>
    linhas.flatMap((l, i) => (l.tipo === "subtotal" && linhas[i + 1]?.tipo !== "total" ? [i + 1] : []));
  const estoque = linhasDoResumoEstoque(r.estoque);
  const impostos = linhasDoResumoImpostos(r.impostos);
  const porFilial = Math.max(1, r.faturamento.length) + (r.faturamento.length > 0 ? 1 : 0);
  return [
    {
      bloco: "total", codFornec: r.codFornec, cabeca: ACIMA_DO_TOTAL_DO_FORNECEDOR_MM, pe: 0, linhas: 1, alturaDaLinha: ALTURA_DO_TOTAL_MM,
      cortes: null, totalDoFornecedor: totalDoFornecedor(produtos),
    },
    { bloco: "faturamento", codFornec: r.codFornec, cabeca: CABECA_DO_BLOCO_MM, pe: 0, linhas: porFilial, alturaDaLinha: ALTURA_DA_LINHA_DO_RESUMO_MM, cortes: null },
    { bloco: "verbas", codFornec: r.codFornec, cabeca: CABECA_DO_BLOCO_MM, pe: ALTURA_DO_PE_MM, linhas: porFilial, alturaDaLinha: ALTURA_DA_LINHA_DO_RESUMO_MM, cortes: null },
    { bloco: "estoque", codFornec: r.codFornec, cabeca: CABECA_DO_BLOCO_MM, pe: 0, linhas: estoque.length, alturaDaLinha: ALTURA_DA_LINHA_DO_RESUMO_MM, cortes: cortesDe(estoque) },
    { bloco: "impostos", codFornec: r.codFornec, cabeca: CABECA_DO_BLOCO_MM, pe: 0, linhas: impostos.length, alturaDaLinha: ALTURA_DA_LINHA_DO_RESUMO_MM, cortes: cortesDe(impostos) },
  ];
}

/**
 * Põe um bloco nas folhas: inteiro na sobra da folha atual, se cabe; senão, os blocos que não partem
 * vão para uma folha nova, e o Estoque e o Impostos enchem a sobra até o fim da última filial inteira
 * que cabe e seguem na folha seguinte (com o cabeçalho de novo). Uma filial maior que a folha inteira
 * parte onde a folha acaba: nunca transborda.
 */
function encaixarBloco(
  b: BlocoParaEncaixar,
  folhaAtual: () => { pedacosDoResumo: PedacoDoResumo[]; usadas: number },
  novaFolha: () => { pedacosDoResumo: PedacoDoResumo[]; usadas: number },
): void {
  const altura = (de: number, ate: number, ultimo: boolean): number =>
    b.cabeca + (ate - de) * b.alturaDaLinha + (ultimo ? b.pe : 0);
  const por = (folha: { pedacosDoResumo: PedacoDoResumo[]; usadas: number }, de: number, ate: number) => {
    folha.pedacosDoResumo.push({
      bloco: b.bloco, codFornec: b.codFornec, inicio: de, fim: ate, continuacao: de > 0,
      ...(b.totalDoFornecedor ? { totalDoFornecedor: b.totalDoFornecedor } : {}),
    });
    folha.usadas += altura(de, ate, ate === b.linhas);
  };

  let inicio = 0;
  let folha = folhaAtual();
  while (inicio < b.linhas || (b.linhas === 0 && inicio === 0)) {
    const sobra = ALTURA_UTIL_DA_FOLHA_MM - folha.usadas;
    if (altura(inicio, b.linhas, true) <= sobra + 1e-9) {
      por(folha, inicio, b.linhas);
      return;
    }
    if (b.cortes) {
      const cabe = b.cortes.filter((c) => c > inicio && altura(inicio, c, false) <= sobra + 1e-9);
      const corte = cabe.at(-1);
      if (corte !== undefined) {
        por(folha, inicio, corte);
        inicio = corte;
        folha = novaFolha();
        continue;
      }
      if (folha.usadas === 0) {
        // Nem uma filial inteira cabe numa folha vazia: parte onde a folha acaba.
        const max = Math.max(inicio + 1, inicio + Math.floor((sobra - b.cabeca) / b.alturaDaLinha));
        por(folha, inicio, Math.min(max, b.linhas));
        inicio = Math.min(max, b.linhas);
        if (inicio < b.linhas) folha = novaFolha();
        continue;
      }
    } else if (folha.usadas === 0) {
      por(folha, inicio, b.linhas);
      return;
    }
    folha = novaFolha();
  }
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
