import { MOTIVO_SEM_PRECO, regraDoCst } from "@/lib/precoReforma";
import { MENSAGEM_INDISPONIVEL, type ReformaDaLinha } from "@/lib/reformaDaLinha";
import { valoresDaSaida, type LinhaCalculada, type PercentuaisDaLinha } from "@/lib/simuladorPreco";
import { verbaTotalPct } from "@/lib/verbaTotal";
import type { ProdutoSimulado } from "@/types/simulador-preco";

/**
 * OS IMPOSTOS DE UMA LINHA: as parcelas da Entrada, do Custo e da Saída (spec
 * 2026-12-28-simulador-impostos-iguais-ao-quadro; Gabriel, 28/12/2026: "Igual ao quadro").
 *
 * A grade e a memória de cálculo do quadro leem DAQUI. Antes cada uma tinha a sua conta com os mesmos
 * nomes: a grade mostrava a do SQL (sem bonificação, sem verba, com a CBS cheia dentro do índice) e o
 * quadro, a da Reforma. Nenhuma fórmula nova: é o resultado do `calcularReforma` aberto em parcelas.
 *
 * As somas (sp107):
 * - Entrada: preço médio + IPI + frete − ICMS − PIS − COFINS = total (V)
 * - Custo: total da Entrada − CBS − IBS − verba = total (AD; no piso de R$ 0,01 quando a verba passa do custo).
 *   A CBS e o IBS não saem do total da Entrada, e sim da base da nota do fornecedor (sp108).
 * - Saída: total do Custo + margem + ICMS + PIS + COFINS = CMV (AJ)
 */
export interface Parcela {
  valor: number | null;
  /** O percentual que gerou o valor, já com o que o cenário desliga (PIS/COFINS, ICMS). */
  pct: number | null;
}

export interface ImpostosDaLinha {
  entrada: { ipi: Parcela; icms: Parcela; pis: Parcela; cofins: Parcela; frete: Parcela; total: number | null };
  custo: {
    cbs: Parcela;
    ibs: Parcela;
    /** O `pct` é a Verba total % (verba + sell in + sell out); a parte fixa está só no valor. */
    verba: Parcela;
    /** A base do crédito de CBS e IBS: a da nota do fornecedor, sem ST, IPI, ICMS, PIS e COFINS. Nula no produto novo. */
    base: number | null;
    /** Quanto do crédito de CBS/IBS se aproveita, em %: 0 se o CST não gera crédito; no Simples, o parcial. */
    aproveitado: number | null;
    total: number | null;
  };
  saida: {
    margem: Parcela;
    icms: Parcela;
    pis: Parcela;
    cofins: Parcela;
    indice: number | null;
    /** Com o ICMS sobre a CBS, quem divide o custo é o D, e o resultado é a base de saída, não o CMV. */
    indiceEhD: boolean;
    cmv: number | null;
  };
}

/** As parcelas da linha na conta da Reforma, ou nulo quando a Reforma não calculou ({@link motivoSemConta}). */
export function impostosDaLinha(reforma: ReformaDaLinha | null): ImpostosDaLinha | null {
  if (reforma === null || reforma.caso !== "calculado") return null;
  const { resultado: r, parametros: c, linha, percentuais, campos } = reforma;
  const n = (v: number | null | undefined) => v ?? 0;
  const fator = c.fatorIcmsSt;
  const ativo = c.pisCofinsAtivo ? 1 : 0;
  const simples = reforma.simplesNacional === "S";

  const comprada = n(campos.qtdComprada);
  const fatorBonificacao = campos.bonifGeraCredito || comprada <= 0 ? 1 : comprada / (comprada + n(campos.qtdBonificada));
  const frete = n(percentuais.percFreteFob);

  // Os tributos de saída são "por dentro", sobre a base do ICMS — sem a flag, ela é o próprio CMV.
  const pis = n(percentuais.perPis) * ativo;
  const cofins = n(percentuais.perCofins) * ativo;
  const deSaida = (pct: number) => (r.baseIcms === null ? null : (r.baseIcms * pct) / 100);

  return {
    entrada: {
      ipi: { valor: r.ipi, pct: n(percentuais.percIpi) },
      icms: { valor: r.creditoIcms, pct: simples ? 0 : n(linha.percIcmCusto) * fator },
      pis: { valor: n(linha.vlPisEnt) * ativo * fatorBonificacao, pct: Math.abs(pis) },
      cofins: { valor: n(linha.vlCofinsEnt) * ativo * fatorBonificacao, pct: Math.abs(cofins) },
      frete: { valor: (r.precoMedio * frete) / 100, pct: frete },
      total: r.baseEntrada,
    },
    custo: {
      cbs: { valor: r.creditoCbs, pct: r.efetivaCbs },
      ibs: { valor: r.creditoIbs, pct: r.efetivaIbs },
      verba: { valor: r.verba, pct: verbaTotalPct(campos) },
      base: r.baseCredito,
      aproveitado: !regraDoCst(reforma.aliquota.cst).geraCredito ? 0 : simples ? reforma.creditoSimples : 100,
      total: r.custoLiquido,
    },
    saida: {
      margem: {
        valor: r.margemBase === null || r.ajusteMg === null ? null : r.margemBase + r.ajusteMg,
        pct: n(percentuais.margem),
      },
      icms: { valor: r.icmsSaida, pct: n(percentuais.percIcmsSaid) * fator },
      pis: { valor: deSaida(pis), pct: pis },
      cofins: { valor: deSaida(cofins), pct: cofins },
      indice: r.icmsSobreCbs ? r.denominador : r.indice,
      indiceEhD: r.icmsSobreCbs,
      cmv: r.precoBase,
    },
  };
}

/**
 * O PRODUTO NOVO não tem NCM nem classe para a calculadora: o quadro dele mostra a conta de antes da
 * Reforma, e a grade mostra a mesma. Sem IBS e sem verba.
 */
export function impostosDoProdutoNovo(
  p: Pick<ProdutoSimulado, Exclude<keyof LinhaCalculada, "vlUltPCompra" | "vlSt" | "baseCbs" | "prFinal" | "baseIpi">>,
  pc: PercentuaisDaLinha,
): ImpostosDaLinha {
  // D16: índice ≤ 0 (impostos + margem ≥ 100%) não tem preço que faça sentido.
  const cmv = p.indice === null || p.indice <= 0 ? null : p.prFuturo;
  const saida = valoresDaSaida(cmv, pc);
  return {
    entrada: {
      ipi: { valor: p.vlIpi, pct: pc.percIpi },
      icms: { valor: p.vlIcmsEnt, pct: p.percIcmCusto },
      pis: { valor: p.vlPisEnt, pct: pc.perPis },
      cofins: { valor: p.vlCofinsEnt, pct: pc.perCofins },
      frete: { valor: p.vlFreteFobEnt, pct: pc.percFreteFob },
      total: p.custoAntesCbs,
    },
    custo: {
      cbs: { valor: p.vlCbs, pct: pc.percCbs },
      ibs: { valor: null, pct: null },
      verba: { valor: null, pct: null },
      base: null,
      aproveitado: null,
      total: p.custoCalc,
    },
    saida: {
      margem: { valor: saida.margem, pct: pc.margem },
      icms: { valor: saida.icms, pct: pc.percIcmsSaid },
      pis: { valor: saida.pis, pct: pc.perPis },
      cofins: { valor: saida.cofins, pct: pc.perCofins },
      indice: p.indice,
      indiceEhD: false,
      cmv,
    },
  };
}

/** Por que faltam números nos três grupos: a Reforma não calculou, ou calculou e não há preço. */
export function motivoSemConta(reforma: ReformaDaLinha | null): string | undefined {
  if (reforma === null) return undefined;
  switch (reforma.caso) {
    case "semCadastro":
      return "Sem tributação RTC no cadastro: falta NCM, CST ou classe tributária no produto.";
    case "carregando":
      return "Consultando a calculadora da Receita…";
    case "indisponivel":
      return MENSAGEM_INDISPONIVEL;
    case "semResposta":
      return "A calculadora não devolveu esta combinação; preço novo não calculado.";
    case "inconsistencia":
      return reforma.mensagem;
    case "calculado":
      return reforma.resultado.semPrecoPor === null ? undefined : `Sem preço: ${MOTIVO_SEM_PRECO[reforma.resultado.semPrecoPor]}.`;
  }
}

/**
 * As dicas dos títulos da grade, pelo id da coluna. Dizem o cenário porque os três grupos mudam com ele:
 * em 2033 o ICMS acaba; de 2027 em diante, o PIS e a COFINS.
 */
export function dicasDosImpostos(rotuloDoCenario: string) {
  const no = `Cenário ${rotuloDoCenario}.`;
  const igual = "O mesmo número do quadro do produto.";
  return {
    ipi: `IPI da compra, com a bonificação rateada. ${igual} ${no}`,
    icmsEnt: `Crédito de ICMS da compra, com a bonificação rateada. Zero para fornecedor do Simples. ${igual} ${no}`,
    pisEnt: `Crédito de PIS da compra, com a bonificação rateada. Zero no cenário sem PIS/COFINS. ${igual} ${no}`,
    cofinsEnt: `Crédito de COFINS da compra, com a bonificação rateada. Zero no cenário sem PIS/COFINS. ${igual} ${no}`,
    frete: `Frete FOB sobre o preço médio, com a bonificação rateada. ${igual} ${no}`,
    totalEntrada: `Total da entrada: preço médio + IPI + frete − ICMS − PIS − COFINS. Sem bonificação, o preço médio é o custo de compra, já com o ST de entrada. ${no}`,
    cbs: `Crédito de CBS da compra: o valor da nota do fornecedor, sem ST, IPI, ICMS, PIS e COFINS, × a alíquota da Receita, já com a redução do produto. ${igual} ${no}`,
    ibsCredito: `Crédito de IBS da compra, estadual e municipal: o valor da nota do fornecedor, sem ST, IPI, ICMS, PIS e COFINS, × a alíquota já com a redução do produto. ${igual} ${no}`,
    verbaAbatida: `Verba por unidade que sai do custo: a verba % sobre a base escolhida, o sell in e o sell out sobre o NET e a verba em R$. Embaixo, a verba total em %. ${igual} ${no}`,
    totalCusto: `Total do custo: total da entrada − CBS − IBS − verba. É o custo líquido do quadro. ${no}`,
    margem: `Margem sobre o CMV. Com o ICMS sobre a CBS ligado, soma o ajuste SEF/MG. ${igual} ${no}`,
    icmsSaida: `ICMS da venda, por dentro do CMV. ${igual} ${no}`,
    pisSaida: `PIS da venda, por dentro do CMV. Zero no cenário sem PIS/COFINS. ${igual} ${no}`,
    cofinsSaida: `COFINS da venda, por dentro do CMV. Zero no cenário sem PIS/COFINS. ${igual} ${no}`,
    indice: `Índice: 1 − margem − ICMS − PIS − COFINS. A CBS e o IBS ficam fora, por cima do preço. ${no}`,
    cmv: `CMV: total do custo + margem + ICMS + PIS + COFINS, sem o ST, a CBS e o IBS. É o preço base do quadro. ${no}`,
    precoAntes:
      "O preço de hoje, antes da Reforma e com o ST, já com as edições da linha. Fica para comparar: não sai dos grupos Entrada, Custo e Saída, que mostram a conta depois da Reforma.",
  } as const;
}
