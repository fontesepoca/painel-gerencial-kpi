import { icmsSobreCbsVale, parametrosDoCenario, type IdCenario, type MudancasDosCenarios } from "@/lib/cenariosReforma";
import { calcularReforma, diferencas, type ResultadoReforma } from "@/lib/precoReforma";
import { netDaLinha } from "@/lib/stEntrada";
import {
  chaveRtc,
  combinacaoRtcDoProduto,
  type LinhaCalculada,
  type PercentuaisDaLinha,
} from "@/lib/simuladorPreco";
import type {
  AliquotaRtc,
  CamposDaReforma,
  ParametrosDoCenario,
  ProdutoSimulado,
} from "@/types/simulador-preco";

/**
 * O caso de uma linha na reforma (spec 2026-11-27-simulador-calculadora-rtc, seção 3, tabela
 * "Caso da linha"): o que a grade e o quadro do produto mostram. Sem React — a grade (uma vez por
 * linha, em `useMemo`) e o quadro (com os valores do rascunho) chamam a mesma função.
 */

/** O que vale para a página inteira: o cenário escolhido e as alíquotas que chegaram. */
export interface ContextoReforma {
  cenario: IdCenario;
  mudancas: MudancasDosCenarios;
  creditoSimples: number;
  /**
   * A flag "ICMS sobre a CBS (lei MG)" como o comprador deixou nos filtros (spec 2026-12-17). Se
   * ela vale no cenário quem decide é o {@link reformaDaLinha}, por `icmsSobreCbsVale`.
   */
  icmsSobreCbs: boolean;
  /** As alíquotas da página, por {@link chaveRtc}. */
  porChave: ReadonlyMap<string, AliquotaRtc>;
  /** As alíquotas estão a caminho (`useAliquotasRtc().carregando`). */
  carregando: boolean;
  disponivel: boolean;
}

export type ReformaDaLinha =
  /** Sem NCM, CST ou classe no cadastro: a combinação nem vai à calculadora. */
  | { caso: "semCadastro" }
  /** As alíquotas ainda não chegaram; o legado já está na tela. */
  | { caso: "carregando" }
  /** A calculadora não respondeu (a faixa do topo diz por quê). */
  | { caso: "indisponivel" }
  /** A calculadora respondeu, mas sem esta combinação (não deveria acontecer numa página). */
  | { caso: "semResposta" }
  /** `INCONSISTENCIA_ENTRADA`: a mensagem é a da Receita (ou a nossa, de formato). */
  | { caso: "inconsistencia"; mensagem: string; aliquota: AliquotaRtc }
  | {
      caso: "calculado";
      /** `CALCULO_SIMULADO` = a calculadora simulou (data fora da vigência). */
      simulado: boolean;
      aliquota: AliquotaRtc;
      parametros: ParametrosDoCenario;
      resultado: ResultadoReforma;
      /** O `prFinal` da mesma linha calculada — o preço de hoje contra o qual se mede. */
      prFinal: number | null;
      /** O ST da linha, em R$ (entra no preço novo × fator ICMS/ST). */
      st: number;
      /** A linha calculada, os percentuais e os campos da Reforma usados: o quadro mostra a alíquota
       *  de cada passo da decomposição (30/11/2026). */
      linha: LinhaCalculada;
      percentuais: PercentuaisDaLinha;
      campos: CamposDaReforma;
      /** Regime do fornecedor e % de crédito do Simples: o quadro mostra a regra do crédito. */
      simplesNacional: string | null;
      creditoSimples: number;
      difReais: number | null;
      difPct: number | null;
    };

/**
 * A chave da combinação do produto, normalizada por {@link combinacaoRtcDoProduto} — a mesma
 * função do pedido (`combinacoesRtc`), para bater com a chave do item que a API devolve. Nula se
 * faltar um campo.
 */
export function chaveRtcDoProduto(p: Pick<ProdutoSimulado, "ncm" | "cst" | "cClassTrib">): string | null {
  const c = combinacaoRtcDoProduto(p);
  return c === null ? null : chaveRtc(c.ncm, c.cst, c.cClassTrib);
}

export interface EntradaDaLinha {
  produto: ProdutoSimulado;
  /** O `calcular()` da linha COM as edições (preço, percentuais, ST): a mesma linha da tela. */
  linha: LinhaCalculada;
  percentuais: PercentuaisDaLinha;
  st: number;
  campos: CamposDaReforma | undefined;
}

export function reformaDaLinha(e: EntradaDaLinha, ctx: ContextoReforma): ReformaDaLinha {
  const chave = chaveRtcDoProduto(e.produto);
  if (chave === null) return { caso: "semCadastro" };

  const aliquota = ctx.porChave.get(chave);
  if (!aliquota) {
    if (ctx.carregando) return { caso: "carregando" };
    return ctx.disponivel ? { caso: "semResposta" } : { caso: "indisponivel" };
  }

  if (
    aliquota.estado === "INCONSISTENCIA_ENTRADA" ||
    aliquota.cbs === null ||
    aliquota.ibsUf === null ||
    aliquota.ibsMun === null
  ) {
    return {
      caso: "inconsistencia",
      mensagem: aliquota.erro?.mensagem ?? "A calculadora da Receita não calculou esta combinação.",
      aliquota,
    };
  }

  const parametros = parametrosDoCenario(ctx.cenario, ctx.mudancas, aliquota);
  const resultado = calcularReforma({
    linha: e.linha,
    percentuais: e.percentuais,
    nota: { net: netDaLinha(e.linha, e.produto), percIcmsDoSt: e.produto.percAliqExt },
    st: e.st,
    campos: e.campos ?? {},
    simplesNacional: e.produto.simplesNacional,
    // O CST normalizado (o que foi à calculadora): "0" do cadastro é o "000" da tabela de CST.
    cst: aliquota.cst,
    aliquota,
    cenario: parametros,
    creditoSimples: ctx.creditoSimples,
    icmsSobreCbs: ctx.icmsSobreCbs && icmsSobreCbsVale(ctx.cenario, parametros),
  });
  const dif = diferencas(resultado.precoNovo, e.linha.prFinal);

  return {
    caso: "calculado",
    simulado: aliquota.estado === "CALCULO_SIMULADO",
    aliquota,
    parametros,
    resultado,
    prFinal: e.linha.prFinal,
    st: e.st,
    linha: e.linha,
    percentuais: e.percentuais,
    campos: e.campos ?? {},
    simplesNacional: e.produto.simplesNacional,
    creditoSimples: ctx.creditoSimples,
    difReais: dif.reais,
    difPct: dif.pct,
  };
}

/**
 * A alíquota efetiva da linha: CBS % + IBS % (Gabriel, 29/12/2026), as mesmas das duas colunas. Nula se faltar uma: a
 * soma pela metade pareceria a alíquota inteira. Arredonda na 10ª casa só para tirar a sujeira da vírgula binária.
 */
export function aliquotaEfetiva(r: Pick<ResultadoReforma, "efetivaCbs" | "efetivaIbs">): number | null {
  return somaDosDois(r.efetivaCbs, r.efetivaIbs);
}

/** A CBS e o IBS da venda somados, em R$ por unidade: o valor da alíquota efetiva no papel (Gabriel, 29/12/2026). */
export function valorDaCbsEDoIbs(r: Pick<ResultadoReforma, "cbs" | "ibs">): number | null {
  return somaDosDois(r.cbs, r.ibs);
}

const somaDosDois = (cbs: number | null, ibs: number | null): number | null =>
  cbs === null || ibs === null ? null : Number((cbs + ibs).toFixed(10));

/** A dica do Preço sugerido sistema, na grade e no quadro do produto (Gabriel, 29/12/2026: dizer que é o GROSS). */
export const DICA_DO_PRECO_SUGERIDO =
  "É o GROSS depois reforma: o preço de venda que o sistema calcula, com todos os tributos (preço base + CBS + IBS + ST × fator do cenário). É o Preço de venda do quadro do produto.";

/** D12, palavra por palavra. */
export const AVISO_REGIME =
  "regime do fornecedor não informado no cadastro; calculado como Regime Regular";

/** A faixa do topo e o "—" da grade, quando a calculadora não responde (spec, seção 2). */
export const MENSAGEM_INDISPONIVEL = "Calculadora da Receita indisponível; preço novo não calculado.";
