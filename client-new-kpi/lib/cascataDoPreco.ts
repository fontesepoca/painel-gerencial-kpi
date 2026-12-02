import { MOTIVO_SEM_PRECO, regraDoCst } from "@/lib/precoReforma";
import type { ReformaDaLinha } from "@/lib/reformaDaLinha";

/**
 * A CASCATA do quadro simplificado (spec 2026-12-02-simulador-quadro-simplificado; Gabriel,
 * 02/12/2026, planilha "MODIFICAÇÕES E SIMPLIFICAÇÕES CALCULADORA"): o caminho do custo de compra
 * até o preço de venda, em quatro etapas — 1. Custo, 2. Formação, 3. Por fora e Resultado.
 *
 * <b>Nenhuma conta nova.</b> Os valores são os do `ResultadoReforma` (`calcularReforma`) e as mesmas
 * parcelas que o modo auditoria (`MemoriaReforma`) mostra; aqui só se agrupa. A cascata FECHA: a
 * soma das linhas de cada etapa dá o subtotal (=), e o resultado é o `precoNovo` (teste: sp29).
 *
 * Em SQL seria um relatório com GROUP BY por etapa e uma linha de total por grupo — só que os totais
 * vêm calculados da conta, e a soma das parcelas é a conferência.
 */

export type EtapaDaCascata = "custo" | "formacao" | "porFora" | "resultado";

export interface LinhaDaCascata {
  id: string;
  etapa: EtapaDaCascata;
  sinal: "+" | "−" | "=" | "";
  /** Sem o sinal: "Créditos de impostos (ICMS + CBS + IBS)". */
  rotulo: string;
  dica?: string;
  /** Em %, ou nulo ("—"). */
  aliquota: number | null;
  /** Com o sinal da conta: créditos, bonificação e verba são negativos. Nulo = sem valor. */
  valor: number | null;
  /** O detalhe que abre ao clicar (bonificação, créditos e CBS + IBS). */
  detalhes?: LinhaDaCascata[];
}

export interface Cascata {
  linhas: LinhaDaCascata[];
  /** O preço depois da reforma (`precoNovo`); nulo quando não há preço. */
  precoVenda: number | null;
  /** Por que não há preço (o texto de hoje, `MOTIVO_SEM_PRECO`); nulo com preço. */
  motivoSemPreco: string | null;
}

type Calculada = Extract<ReformaDaLinha, { caso: "calculado" }>;

export function cascataDoPreco(reforma: Calculada): Cascata {
  const { resultado: r, parametros: c, aliquota: a, linha, percentuais: pc, campos } = reforma;
  const n = (x: number | null | undefined) => x ?? 0;
  const fator = c.fatorIcmsSt;
  const ativo = c.pisCofinsAtivo ? 1 : 0;
  const custoCompra = linha.vlUltPCompra;

  // As mesmas parcelas de exibição do modo auditoria.
  const comprada = n(campos.qtdComprada);
  const bonificada = n(campos.qtdBonificada);
  const fatorBonif = campos.bonifGeraCredito || comprada <= 0 ? 1 : comprada / (comprada + bonificada);
  const simples = reforma.simplesNacional === "S";
  const cst = regraDoCst(a.cst);
  const efetiva = (nominal: number, t: { reducao: number } | null) => (t === null ? null : nominal * (1 - t.reducao / 100));
  const efUf = efetiva(c.ibsUf, a.ibsUf);
  const efMun = efetiva(c.ibsMun, a.ibsMun);
  const parteDoIbs = (total: number | null, ef: number | null) =>
    total === null || ef === null || !r.efetivaIbs ? 0 : (total * ef) / r.efetivaIbs;
  const saida = (pct: number) => (r.precoBase === null ? null : (r.precoBase * pct) / 100);

  const linhas: LinhaDaCascata[] = [];
  const custo = (l: Omit<LinhaDaCascata, "etapa">) => linhas.push({ etapa: "custo", ...l });
  const formacao = (l: Omit<LinhaDaCascata, "etapa">) => linhas.push({ etapa: "formacao", ...l });
  const porFora = (l: Omit<LinhaDaCascata, "etapa">) => linhas.push({ etapa: "porFora", ...l });

  // ── 1. Custo ──
  custo({ id: "custoCompra", sinal: "", rotulo: "Custo de compra", aliquota: null, valor: custoCompra });
  const pctAcrescimos = n(pc.percIpi) + n(pc.percFreteFob);
  if (pctAcrescimos !== 0) {
    custo({
      id: "ipiFrete",
      sinal: "+",
      rotulo: "IPI e frete",
      dica: `IPI ${n(pc.percIpi)}% e frete FOB ${n(pc.percFreteFob)}% sobre o preço médio`,
      aliquota: pctAcrescimos,
      valor: (r.precoMedio * pctAcrescimos) / 100,
    });
  }
  // Sempre, mesmo zerada (Gabriel, 02/12/2026): o comprador vê que a bonificação existe.
  custo({
    id: "bonificacao",
    sinal: "−",
    rotulo: "Bonificação (preço médio)",
    dica: "O custo de compra dividido pelas unidades pagas e bonificadas: preço × negociada ÷ (negociada + bonificada)",
    aliquota: r.rateio * 100,
    valor: r.precoMedio - custoCompra,
    detalhes: [
      { id: "qtdNegociada", etapa: "custo", sinal: "", rotulo: `Qtd. negociada: ${comprada}`, aliquota: null, valor: null },
      { id: "qtdBonificada", etapa: "custo", sinal: "", rotulo: `Qtd. bonificada: ${bonificada}`, aliquota: null, valor: null },
      {
        id: "bonifGeraCredito",
        etapa: "custo",
        sinal: "",
        rotulo: `Bonificação gera crédito: ${campos.bonifGeraCredito ? "sim" : "não"}`,
        aliquota: fatorBonif * 100,
        valor: null,
      },
    ],
  });
  custo({
    id: "verba",
    sinal: "−",
    rotulo: campos.baseVerba ? `Verba (base ${campos.baseVerba})` : "Verba",
    dica: "Verba % sobre a base escolhida (NET = custo depois dos créditos; GROSS = preço médio) + verba fixa por unidade",
    aliquota: campos.verbaPct ? n(campos.verbaPct) : null,
    valor: r.verba === null ? null : -r.verba,
  });
  const credIcms = r.creditoIcms;
  const credPisCofins = r.creditoPisCofins;
  const credCbs = n(r.creditoCbs);
  const credIbsUf = parteDoIbs(r.creditoIbs, efUf);
  const credIbsMun = n(r.creditoIbs) - credIbsUf;
  const creditos = credIcms + credPisCofins + credCbs + n(r.creditoIbs);
  custo({
    id: "creditos",
    sinal: "−",
    rotulo: "Créditos de impostos (ICMS + CBS + IBS)",
    dica:
      "Os impostos da compra que voltam como crédito" +
      (simples ? " · fornecedor do Simples: sem crédito de ICMS" : "") +
      (!cst.geraCredito ? " · CST não gera crédito de CBS/IBS" : ""),
    // Total dos créditos ÷ preço médio (chamada do Claude, 02/12/2026 — o Gabriel vai conferir).
    aliquota: r.precoMedio === 0 ? null : (creditos / r.precoMedio) * 100,
    valor: -creditos,
    detalhes: [
      { id: "credIcms", etapa: "custo", sinal: "−", rotulo: "ICMS", aliquota: simples ? 0 : n(linha.percIcmCusto) * fator, valor: -credIcms },
      ...(credPisCofins !== 0
        ? [{ id: "credPisCofins", etapa: "custo" as const, sinal: "−" as const, rotulo: "PIS e COFINS", aliquota: (Math.abs(n(pc.perPis)) + Math.abs(n(pc.perCofins))) * ativo, valor: -credPisCofins }]
        : []),
      { id: "credCbs", etapa: "custo", sinal: "−", rotulo: "CBS", aliquota: r.efetivaCbs, valor: -credCbs },
      { id: "credIbsUf", etapa: "custo", sinal: "−", rotulo: "IBS estadual", aliquota: efUf, valor: -credIbsUf },
      { id: "credIbsMun", etapa: "custo", sinal: "−", rotulo: "IBS municipal", aliquota: efMun, valor: -credIbsMun },
    ],
  });
  custo({ id: "custoLiquido", sinal: "=", rotulo: "Custo líquido real", aliquota: null, valor: r.custoLiquido });

  // ── 2. Formação ──
  formacao({ id: "margem", sinal: "+", rotulo: "Margem desejada (sobre preço base)", aliquota: n(pc.margem), valor: saida(n(pc.margem)) });
  const icmsSaida = n(pc.percIcmsSaid) * fator;
  formacao({
    id: "icmsSaida",
    sinal: "+",
    rotulo: "ICMS de saída",
    dica: fator === 1 ? undefined : `ICMS de saída × fator ${String(fator).replace(".", ",")} do cenário`,
    aliquota: icmsSaida,
    valor: saida(icmsSaida),
  });
  const pisCofinsSaida = (n(pc.perPis) + n(pc.perCofins)) * ativo;
  if (pisCofinsSaida !== 0) {
    formacao({ id: "pisCofinsSaida", sinal: "+", rotulo: "PIS e COFINS de saída", aliquota: pisCofinsSaida, valor: saida(pisCofinsSaida) });
  }
  formacao({ id: "precoBase", sinal: "=", rotulo: "Preço base", aliquota: null, valor: r.precoBase });

  // ── 3. Por fora ──
  const cbs = r.cbs;
  const ibs = r.ibs;
  const ibsUf = parteDoIbs(ibs, efUf);
  const reducoes = [a.cbs?.reducao, a.ibsUf?.reducao, a.ibsMun?.reducao].map((x) => n(x));
  const reducaoIbs = n(a.ibsUf?.reducao);
  const textoReducao =
    reducoes.every((x) => x === 0)
      ? ""
      : reducoes.every((x) => x === reducoes[0])
        ? ` (redução de ${reducoes[0]}%)`
        : ` (redução CBS ${reducoes[0]}% · IBS ${reducaoIbs}%)`;
  porFora({
    id: "cbsIbs",
    sinal: "+",
    rotulo: `CBS + IBS por fora${textoReducao}`,
    dica: cst.tributaSaida ? "Sobre o preço base sem ICMS (CBS e IBS não incidem sobre o ICMS)" : "CST não tributa a saída",
    aliquota: r.efetivaCbs === null && r.efetivaIbs === null ? null : n(r.efetivaCbs) + n(r.efetivaIbs),
    valor: cbs === null && ibs === null ? null : n(cbs) + n(ibs),
    detalhes: [
      { id: "cbs", etapa: "porFora", sinal: "+", rotulo: "CBS", aliquota: r.efetivaCbs, valor: n(cbs) },
      { id: "ibsUf", etapa: "porFora", sinal: "+", rotulo: "IBS estadual", aliquota: efUf, valor: ibsUf },
      { id: "ibsMun", etapa: "porFora", sinal: "+", rotulo: "IBS municipal", aliquota: efMun, valor: n(ibs) - ibsUf },
    ],
  });
  porFora({
    id: "st",
    sinal: "+",
    rotulo: "Substituição Tributária (ST)",
    dica: fator === 1 ? undefined : `ST × fator ${String(fator).replace(".", ",")} do cenário`,
    aliquota: null,
    valor: reforma.st * fator,
  });

  // ── Resultado ──
  if (r.precoNovo !== null) {
    linhas.push({ id: "precoVenda", etapa: "resultado", sinal: "=", rotulo: "Preço de Venda", aliquota: null, valor: r.precoNovo });
  }

  return {
    linhas,
    precoVenda: r.precoNovo,
    motivoSemPreco: r.semPrecoPor ? MOTIVO_SEM_PRECO[r.semPrecoPor] : null,
  };
}
