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
import { verbaTotalPct } from "@/lib/verbaTotal";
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
 * A ALTURA DA FOLHA, em milímetros, a 7pt (Gabriel, 30/12/2026, spec 2026-12-30-simulador-impressao-da-grade-mais-fluida).
 * A folha A4 deitada tem 194mm úteis (210 − 2×8); o cabeçalho da folha leva 13,3. Cada produto leva os grupos no topo, o
 * TOTAL e os fios (14,6) mais, por filial, de 9,4 a 12,4: são quatro linhas, o nome em cima de cada valor. O que sobra é espaço em branco para anotar, embaixo de cada
 * produto: a folha fica sempre cheia. Mudou a letra ou uma altura no CSS? Meça de novo: a conta errada manda o segundo
 * produto para a página seguinte, sozinho.
 */
/** O que sobra para os produtos: 194 − 13,3 do cabeçalho da folha − 1,2 de folga. */
export const ALTURA_UTIL_DA_FOLHA_MM = 179.5;
/** O que todo produto leva além das filiais: os grupos (3,8), o TOTAL (10) e os fios de cima e de baixo (0,8). */
export const ALTURA_FIXA_DO_PRODUTO_MM = 14.6;
/** Uma filial são quatro linhas: nomes, valores, nomes, valores. Menos que isto, uma cobre a outra. */
export const ALTURA_MINIMA_DA_FILIAL_MM = 9.4;
/** Mais que isto, o olho perde a linha: a sobra vira anotação. */
export const ALTURA_MAXIMA_DA_FILIAL_MM = 12.4;
/** O espaço entre os dois produtos da folha: o mesmo do `.rpc-produto + .rpc-produto`, no `globals.css`. */
export const VAO_ENTRE_PRODUTOS_MM = 2.4;
/** O que a folha guarda para as anotações antes de abrir as linhas das filiais: 12mm por produto. */
const RESERVA_DAS_ANOTACOES_MM = 24;
/** O menor espaço para anotar em cada produto: uma linha escrita à mão. */
export const ANOTACOES_MINIMAS_MM = 7;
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
/** O TOTAL FORNECEDOR: o espaço de cima e o mesmo desenho de um produto sem filial (30/12/2026). */
const ALTURA_DO_TOTAL_DO_FORNECEDOR_MM = VAO_ENTRE_PRODUTOS_MM + ALTURA_FIXA_DO_PRODUTO_MM;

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
  /**
   * O NET (sem ST) da grade (Gabriel, 30/12/2026): Ult.Pr − ST ult ent, ou o digitado. `null` sem custo no cadastro.
   */
  net: number | null;
  /** O digitado: Qde negociada, bonificada e o NET de compra digitado (sem ST). */
  compra: { qde: number | null; bonif: number | null; preco: number | null };
  /**
   * A ST ult ent (Gabriel, 23/12/2026): o valor por unidade e o % da coluna "ST entrada" da grade, com
   * o IVA e as alíquotas da última entrada. O valor já está dentro do custo de compra.
   */
  stEntrada: { valor: number; pct: number };
  /** A Verba total % (verba + sell in + sell out) e a verba fixa efetiva da linha (já dividida pela família, como na grade). */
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
  /** Os mm que a folha usa: produtos, anotações e resumo. */
  alturaUsada: number;
  /** Página X… */
  numero: number;
  /** …de Y. */
  total: number;
  /** Os mm de cada filial (as duas linhas dela), a mesma para todos os produtos da folha. */
  linha: number;
  /** Os mm de cada produto, com as anotações embaixo, na ordem de `produtos`. */
  alturas: number[];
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
    net: p.vlUltPCompra === null && preco === null ? null : compra.net,
    compra: { qde: positivo(campos?.qtdComprada), bonif: positivo(campos?.qtdBonificada), preco },
    stEntrada: { valor: compra.stEntrada, pct: percentualStEntrada(p) },
    verba: { pct: positivo(verbaTotalPct(campos)), valor: positivo(campos?.verbaFixa) },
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

/** Para baixo, em centésimos de mm: a soma nunca passa da folha por causa do arredondamento. */
const paraBaixo = (mm: number): number => Math.floor(mm * 100 + 1e-6) / 100;

/** Quantas filiais (linhas do papel) os produtos têm juntos. */
const filiaisDe = (produtos: ProdutoDoRelatorio[]): number => produtos.reduce((s, p) => s + p.linhas.length, 0);

/** O que os produtos ocupam sem contar as filiais e as anotações: grupos, TOTAL, fios e o espaço entre eles. */
const fixoDosProdutos = (quantos: number): number =>
  quantos * ALTURA_FIXA_DO_PRODUTO_MM + Math.max(0, quantos - 1) * VAO_ENTRE_PRODUTOS_MM;

/** Os produtos cabem juntos na folha? Com a filial no mínimo e o menor espaço para anotar em cada um. */
const cabemNaFolha = (produtos: ProdutoDoRelatorio[]): boolean =>
  fixoDosProdutos(produtos.length) + filiaisDe(produtos) * ALTURA_MINIMA_DA_FILIAL_MM + produtos.length * ANOTACOES_MINIMAS_MM <=
  ALTURA_UTIL_DA_FOLHA_MM + 1e-9;

/**
 * A altura de cada filial da folha: a sobra, tirada a reserva das anotações, repartida pelas filiais de todos os produtos
 * dela, entre o mínimo e o máximo. A mesma nos dois produtos: o olho não estranha uma linha mais alta que a outra.
 */
function linhaDaFolha(produtos: ProdutoDoRelatorio[]): number {
  const filiais = filiaisDe(produtos);
  if (filiais === 0) return ALTURA_MAXIMA_DA_FILIAL_MM;
  const sobra = ALTURA_UTIL_DA_FOLHA_MM - fixoDosProdutos(produtos.length) - RESERVA_DAS_ANOTACOES_MM;
  return Math.max(ALTURA_MINIMA_DA_FILIAL_MM, Math.min(ALTURA_MAXIMA_DA_FILIAL_MM, paraBaixo(sobra / filiais)));
}

/**
 * A altura de cada produto: o que ele escreve mais as anotações, a sobra da folha dividida por igual. Um produto sozinho
 * fica com metade dela: uma folha inteira de linhas para um produto só não serve para nada. A metade não desce do mínimo
 * ({@link ANOTACOES_MINIMAS_MM}) enquanto há sobra. `resumo` são os mm que o resumo do fornecedor já tomou desta folha.
 */
function alturasDosProdutos(produtos: ProdutoDoRelatorio[], linha: number, resumo: number): number[] {
  const escrito = produtos.map((p) => ALTURA_FIXA_DO_PRODUTO_MM + p.linhas.length * linha);
  const vaos = Math.max(0, produtos.length - 1) * VAO_ENTRE_PRODUTOS_MM;
  const sobra = ALTURA_UTIL_DA_FOLHA_MM - resumo - vaos - escrito.reduce((s, mm) => s + mm, 0);
  const porProduto = sobra / Math.max(1, produtos.length);
  const anotacoes = Math.max(0, sobra / Math.max(PRODUTOS_POR_FOLHA, produtos.length), Math.min(ANOTACOES_MINIMAS_MM, porProduto));
  return escrito.map((mm) => paraBaixo(mm + anotacoes));
}

/**
 * As folhas, na ordem: fecha a folha ao trocar de fornecedor, ao chegar a 2 produtos ou quando o próximo não cabe
 * ({@link cabemNaFolha}). Um produto nunca se parte; o maior que a folha sai sozinho. A letra não diminui (D1).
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
    /** Os mm já ocupados: os produtos (com as anotações no mínimo) e o que o resumo tomou. */
    usadas: number;
    linha: number;
  };
  const grupos: Grupo[] = [];
  let atual: Grupo | null = null;
  for (const p of produtos) {
    const cabe =
      atual !== null &&
      atual.fornecedor.codFornec === p.codFornec &&
      atual.produtos.length < PRODUTOS_POR_FOLHA &&
      cabemNaFolha([...atual.produtos, p]);
    if (!cabe || atual === null) {
      atual = { fornecedor: cabecalho(p.codFornec), produtos: [], pedacosDoResumo: [], usadas: 0, linha: 0 };
      grupos.push(atual);
    }
    atual.produtos.push(p);
  }
  // O que cada folha já usa: o resumo do fornecedor só entra na sobra de verdade, e deixa o mínimo para anotar.
  const soDosProdutos = (g: Grupo): number =>
    fixoDosProdutos(g.produtos.length) + filiaisDe(g.produtos) * g.linha + g.produtos.length * ANOTACOES_MINIMAS_MM;
  for (const g of grupos) {
    g.linha = linhaDaFolha(g.produtos);
    g.usadas = soDosProdutos(g);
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
      folha = { fornecedor: g.fornecedor, produtos: [], pedacosDoResumo: [], usadas: 0, linha: 0 };
      comResumo.push(folha);
      return folha;
    };
    for (const bloco of blocosDoResumo(resumo, dosProdutos)) {
      encaixarBloco(bloco, () => folha, novaFolha);
    }
  });

  return comResumo.map((g, i) => {
    const resumo = g.produtos.length === 0 ? g.usadas : g.usadas - soDosProdutos(g);
    const alturas = alturasDosProdutos(g.produtos, g.linha, resumo);
    return {
      fornecedor: g.fornecedor,
      produtos: g.produtos,
      pedacosDoResumo: g.pedacosDoResumo,
      alturaUsada: resumo + alturas.reduce((s, mm) => s + mm, 0) + Math.max(0, alturas.length - 1) * VAO_ENTRE_PRODUTOS_MM,
      linha: g.linha,
      alturas,
      numero: i + 1,
      total: comResumo.length,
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
      bloco: "total", codFornec: r.codFornec, cabeca: 0, pe: 0, linhas: 1, alturaDaLinha: ALTURA_DO_TOTAL_DO_FORNECEDOR_MM,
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
