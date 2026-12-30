import {
  coberturaEmMeses,
  filialDaLinha,
  sinalDaCobertura,
  sinalDaDiferenca,
  sinalDoPreco,
  type LinhaDoRelatorio,
  type TotalDoProduto,
} from "@/lib/relatorioPreCompra";
import { coberturaNoRitmo, textoDaCobertura, textoDoRitmo } from "@/lib/coberturaDoEstoque";
import { formatarPercentualLivre, formatarValor4, textoDiferenca } from "@/lib/formato";
import type { ExtraDaLinha } from "@/types/simulador-preco";
import {
  dataCurta,
  num as numero,
  ouTraco,
  qtd as quantidade,
  type IdDaColuna,
} from "@/components/simulador-preco/relatorio/formatoDoPapel";

/**
 * O QUE VAI ESCRITO EM CADA CÉLULA do Relatório Pré-Compra (Gabriel, 30/12/2026): para cada coluna de `COLUNAS_DO_PAPEL`, o
 * número de cima e o de baixo, já formatados, com a cor. Só texto, sem desenho: é o `BlocoDoProduto` que decide onde
 * cada um fica, e por isso o título pode mudar de lugar um dia sem mexer aqui.
 */

/**
 * A COR NO NÚMERO (Gabriel, 15/12/2026; impressora colorida): só o que pede ação do comprador. Cobertura de estoque
 * (falta / parado), o simulado contra o PV (desce / sobe), a diferença da Reforma (barateia / encarece) e o que o
 * comprador digitou (azul). O resto fica preto. É o nome da classe no CSS, sem o `rpc-`.
 */
export type CorDoNumero = "falta" | "parado" | "desce" | "sobe" | "barateia" | "encarece" | "digitado";

export interface Valor {
  texto: string;
  cor?: CorDoNumero;
}

/** Os dois números de uma coluna: o de cima (linha 1) e o de baixo (linha 2). Vazio quando não há. */
export interface ParDeValores {
  cima: Valor;
  baixo: Valor;
}

const VAZIO: Valor = { texto: "" };
const valor = (v: string | Valor): Valor => (typeof v === "string" ? { texto: v } : v);
const par = (cima: string | Valor, baixo: string | Valor = VAZIO): ParDeValores => ({ cima: valor(cima), baixo: valor(baixo) });
const comCor = (texto: string, cor: CorDoNumero | null): Valor => (cor === null ? { texto } : { texto, cor });

// O traço no zero (Gabriel, 21/12/2026): todo número do produto e do TOTAL passa por aqui.
const num = (v: number | null | undefined, casas: number) => ouTraco(numero(v, casas));
const qtd = (v: number | null | undefined) => ouTraco(quantidade(v));
const v4 = (v: number | null | undefined) => (v === null || v === undefined ? "" : ouTraco(formatarValor4(v)));
const pct = (v: number | null | undefined) => (v === null || v === undefined ? "" : ouTraco(`${formatarPercentualLivre(v)}%`));

/**
 * Compra e Verba: o digitado em azul e, sem nada digitado, a célula vazia, para escrever à mão (Gabriel, 30/12/2026: "é
 * importante ter alguns espaços em branco nas células"; entre 21 e 30/12 saía um traço).
 */
const digitado = (texto: string): Valor => ({ texto: texto === "-" ? "" : texto, cor: "digitado" });

/** O motivo de não haver número na Reforma, ou `null` quando há. Com ele, as três colunas dela dão lugar ao texto. */
export function motivoDaReforma(l: LinhaDoRelatorio): string | null {
  return "motivo" in l.reforma ? l.reforma.motivo : null;
}

/** Uma filial do produto. As contas são as da grade (`linhaDoRelatorio`); aqui só se escreve. */
export function celulasDaFilial(l: LinhaDoRelatorio): Record<IdDaColuna, ParDeValores> {
  const p = l.produto;
  const x = l.extra;
  const r = "motivo" in l.reforma ? null : l.reforma;
  const cobertura = coberturaEmMeses(p.estoqueDisponivel, l.giroMes);
  const noRitmo = coberturaNoRitmo(p.estoqueDisponivel, l.ritmo);
  // Produto novo, sem calendário nem venda: a Cobe.R em branco.
  const ritmo = p.diasUteisMes === null ? "" : textoDoRitmo(l.ritmo, noRitmo, "papel");
  return {
    fil: par(filialDaLinha(l)),
    icms: par(x?.icms ?? "", num(x?.percCkt, 2)),
    ultPr: par(num(p.vlUltPCompra, 2), x?.classe ?? ""),
    // O NET (sem ST) da grade, com as 4 casas dela, e embaixo o ST que falta para chegar no Ult.Pr (Gabriel, 30/12/2026).
    net: par(v4(l.net), v4(l.stEntrada.valor)),
    ultEnt: par(num(x?.valorUltEnt, 2), dataCurta(x?.dtUltEnt)),
    qtUltEnt: par(qtd(x?.qtUltEnt), num(x?.custoFin, 2)),
    mes0: par(qtd(p.qtVendMes), qtd(x?.pendente)),
    mes1: par(qtd(p.qtVendMes1), qtd(x?.transito)),
    mes2: par(qtd(p.qtVendMes2), qtd(l.giroMes)),
    mes3: par(qtd(p.qtVendMes3)),
    // As DUAS coberturas (Gabriel, 17/12/2026): a dos 3 meses fechados na Cobe; a do ritmo do mês embaixo da Res, no lugar
    // do Furo, que na 9815 dá sempre 0. Cada uma com a sua cor.
    res: par(qtd(p.qtReserv), comCor(ritmo, sinalDaCobertura(noRitmo))),
    disp: par(qtd(p.estoqueDisponivel), qtd(x?.qtAvaria)),
    cobe: par(comCor(textoDaCobertura(cobertura), sinalDaCobertura(cobertura)), qtd(x?.qtVencido)),
    pv: par(num(x?.prVenda, 2), num(x?.margem, 2)),
    revista: par(num(p.precoRevista, 2), num(p.precoOferta, 2)),
    fut: par(
      comCor(v4(l.simulado.futuro), sinalDoPreco(l.simulado.futuro, x?.prVenda)),
      comCor(v4(l.simulado.final), sinalDoPreco(l.simulado.final, x?.prVenda)),
    ),
    ipi: par(num(p.percIpi, 2), num(l.stEntrada.pct, 2)),
    iva: par(num(p.percIva, 2)),
    compraQde: par(digitado(qtd(l.compra.qde)), digitado(qtd(l.compra.bonif))),
    compraPreco: par(digitado(v4(l.compra.preco))),
    verba: par(digitado(num(l.verba.pct, 2)), digitado(v4(l.verba.valor))),
    aliquota: par(pct(r?.aliquotaEfetiva), v4(r?.cbsIbs)),
    netDep: par(v4(r?.net), v4(r?.gross)),
    dif: par(
      comCor(textoDaDiferenca(r?.difPct, "%"), sinalDaDiferenca(r?.difPct)),
      comCor(textoDaDiferenca(r?.difValor), sinalDaDiferenca(r?.difValor)),
    ),
  };
}

const textoDaDiferenca = (v: number | null | undefined, sufixo = ""): string =>
  v === null || v === undefined ? "" : ouTraco(textoDiferenca(v, sufixo));

/** As colunas que o TOTAL preenche. Cobe e Cobe.R são uma divisão feita com as somas, não a soma das coberturas. */
export type ColunaSomada = "mes0" | "mes1" | "mes2" | "mes3" | "res" | "disp" | "cobe" | "compraQde";

/**
 * O TOTAL do produto e o do fornecedor. O do fornecedor não tem as coberturas (`coberturas: false`): ficam em branco, e não com o "—" de quem ainda não tem ritmo.
 */
export function celulasDoTotal(t: TotalDoProduto, { coberturas = true } = {}): Record<ColunaSomada, ParDeValores> {
  const ritmo = !coberturas ? "" : t.coberturaRitmo === null ? "—" : textoDaCobertura(t.coberturaRitmo);
  return {
    mes0: par(qtd(t.qtVendMes), qtd(t.pendente)),
    mes1: par(qtd(t.qtVendMes1), qtd(t.transito)),
    mes2: par(qtd(t.qtVendMes2), qtd(t.giroMes)),
    mes3: par(qtd(t.qtVendMes3)),
    res: par(qtd(t.qtReserv), comCor(ritmo, sinalDaCobertura(t.coberturaRitmo))),
    disp: par(qtd(t.qtDisp), qtd(t.qtAvaria)),
    cobe: par(comCor(textoDaCobertura(t.cobertura), sinalDaCobertura(t.cobertura)), qtd(t.qtVencido)),
    compraQde: par(digitado(qtd(t.compraQde)), digitado(qtd(t.compraBonif))),
  };
}

/** Os oito dados do produto, no painel à esquerda. Sem os da 9815, os campos saem em branco. */
export function painelDoProduto(x: ExtraDaLinha | null): [campo: string, valor: string][] {
  return [
    ["PesoBr", num(x?.pesoBruto, 3)],
    ["Repos", qtd(x?.repos)],
    ["Cx", qtd(x?.qtUnitCx)],
    ["Palet", qtd(x?.qtTotPal)],
    ["Alt", qtd(x?.alturaPal)],
    ["Las", qtd(x?.lastroPal)],
    ["Pick", qtd(x?.capacidadePicking)],
    ["Pis/Cof", x?.pisCofins ?? ""],
  ];
}
