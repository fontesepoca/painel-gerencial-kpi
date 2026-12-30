import { MOTIVO_SEM_PRECO, dicaSemCbsNaBase, regraDoCst } from "@/lib/precoReforma";
import type { ReformaDaLinha } from "@/lib/reformaDaLinha";
import { verbaPorParte } from "@/lib/verbaTotal";

/**
 * A CASCATA do quadro simplificado (spec 2026-12-02-simulador-quadro-simplificado; Gabriel,
 * 02/12/2026, planilha "MODIFICAÇÕES E SIMPLIFICAÇÕES CALCULADORA"): o caminho do custo de compra
 * até o preço de venda, em quatro etapas — 1. Custo, 2. Formação, 3. Por fora e Resultado.
 *
 * <b>Base × taxa = valor (Gabriel, 07/12/2026).</b> Cada linha mostra a sua conta: a BASE, as TAXAS
 * que a multiplicam (ou dividem) e o VALOR. Cada taxa diz o que é — `aliquota` (imposto),
 * `proporcao` (conta de quantidade, como 100 ÷ 550), `comercial` (margem, verba, frete) ou `fixo`
 * (R$ digitado ou da nota); a taxa sem etiqueta é um passo da conta (o índice "100% − 17% − 12%").
 *
 * <b>A base é o valor de onde a linha parte (Gabriel, 07/12/2026: "base é o valor que utilizamos
 * para calcular a próxima etapa").</b> Toda base é um valor que já apareceu ACIMA na tabela — o custo
 * de compra ou um subtotal (=). Por isso a cascata tem os subtotais do caminho (preço médio, custo
 * sem ICMS, custo NET, custo líquido, preço base), e a margem e o ICMS de saída partem do CUSTO
 * LÍQUIDO (× % ÷ índice), não do preço base que eles mesmos formam.
 *
 * Cada linha traz também o texto de cada célula para o hover e o passo a passo que abre ao clicar.
 *
 * <b>Nenhuma conta nova.</b> Os valores são os do `ResultadoReforma` (`calcularReforma`); base, taxas
 * e textos só explicam de onde cada um saiu. A cascata FECHA: a soma das linhas de cada trecho dá o
 * subtotal (=), e o resultado é o `precoNovo` (teste: sp29). Base × taxas confere com o valor até o
 * arredondamento (CBS e IBS a 4 casas).
 *
 * Em SQL seria um relatório com GROUP BY por etapa e uma linha de total por grupo — só que os totais
 * vêm calculados da conta, e a soma das parcelas é a conferência.
 */

export type EtapaDaCascata = "custo" | "formacao" | "porFora" | "resultado";

/** O que a taxa é: a etiqueta colorida na tela. */
export type TipoDaTaxa = "aliquota" | "proporcao" | "comercial" | "fixo";

export interface TaxaDaConta {
  /** Como entra na conta: "×" multiplica, "÷" divide, "+" soma (verba fixa); "" = é o próprio valor. */
  op: "×" | "÷" | "+" | "";
  valor: number;
  unidade: "%" | "R$";
  /** Nulo = um passo da conta, sem etiqueta (o índice, o "sem o ICMS"). */
  tipo: TipoDaTaxa | null;
  /** O texto da etiqueta, quando não é o do tipo ("margem", "verba", "frete", "Simples"). */
  etiqueta?: string;
  /** Curta, embaixo da taxa: "100 ÷ 550". */
  nota?: string;
  /** O hover da taxa: o que ela é e de onde vem. */
  dica?: string;
}

export interface LinhaDaCascata {
  id: string;
  etapa: EtapaDaCascata;
  sinal: "+" | "−" | "=" | "";
  /** Sem o sinal: "Crédito de ICMS". */
  rotulo: string;
  /** Curta, embaixo do rótulo: "100 grátis de 550 recebidas". */
  nota?: string;
  /** O hover do item: o que a linha é. */
  descricao: string;
  /** A base em R$ (sempre positiva); nulo = a linha não parte de uma base (custo de compra, R$ fixo). */
  base: number | null;
  /** Curto, embaixo da base: de que linha ela vem ("custo líquido"). */
  baseRotulo?: string;
  /** O hover da base. */
  baseDica?: string;
  /** As taxas, na ordem da conta. Vazio = a linha não tem taxa (custo de compra, subtotais de soma). */
  taxas: TaxaDaConta[];
  /** Com o sinal da conta: créditos, bonificação e verba são negativos. Nulo = sem valor. */
  valor: number | null;
  /** O hover do valor: a conta com os números ("5,1118 × 17% ÷ 71% = 1,2240"). */
  conta?: string;
  /** O passo a passo que abre ao clicar na linha. */
  passos?: string[];
}

export interface Cascata {
  linhas: LinhaDaCascata[];
  /** O preço depois da reforma (`precoNovo`); nulo quando não há preço. */
  precoVenda: number | null;
  /** Por que não há preço (o texto de hoje, `MOTIVO_SEM_PRECO`); nulo com preço. */
  motivoSemPreco: string | null;
}

type Calculada = Extract<ReformaDaLinha, { caso: "calculado" }>;

/** "0,9%" — o percentual das notas e dos textos, sem zeros sobrando. */
const pct = (x: number) => `${new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 4 }).format(x)}%`;
/** "5,1118" — o R$ dos textos, com as 4 casas da tabela. */
const reais = (x: number) => new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 4, maximumFractionDigits: 4 }).format(x);
const qtd = (x: number) => new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 }).format(x);

/**
 * A conta da linha em texto, para o hover do valor: "base × taxa ÷ taxa = valor". Quando o valor é
 * arredondado (CBS e IBS a 4 casas), mostra a conta exata e o arredondamento.
 */
export function contaDaTaxa(l: Pick<LinhaDaCascata, "base" | "taxas" | "valor">): string | undefined {
  if (l.taxas.length === 0 || l.valor === null) return undefined;
  const [unica] = l.taxas;
  if (l.base === null && l.taxas.length === 1 && unica && unica.unidade === "R$") {
    // Um R$ fixo sozinho não tem conta: diz de onde o valor vem.
    return `${reais(unica.valor)}: ${unica.dica ?? "valor fixo"}`;
  }
  let conta = l.base ?? 0;
  let texto = l.base === null ? "" : reais(l.base);
  for (const t of l.taxas) {
    if (t.unidade === "R$") {
      conta = t.op === "+" ? conta + t.valor : t.valor;
      texto += t.op === "+" ? ` + ${reais(t.valor)}` : reais(t.valor);
    } else {
      conta = t.op === "÷" ? conta / (t.valor / 100) : conta * (t.valor / 100);
      texto += ` ${t.op === "÷" ? "÷" : "×"} ${pct(t.valor)}`;
    }
  }
  const valor = Math.abs(l.valor);
  return Math.abs(conta - valor) > 5e-5
    ? `${texto} = ${reais(conta)} → arredondado a 4 casas: ${reais(valor)}`
    : `${texto} = ${reais(valor)}`;
}

/** O ST de entrada do item (spec 2026-12-10): R$/un e o %. Ausente no produto novo. */
export interface StEntradaDaCascata {
  valor: number;
  percentual: number;
}

export function cascataDoPreco(reforma: Calculada, stEntrada?: StEntradaDaCascata): Cascata {
  const { resultado: r, parametros: c, aliquota: a, linha, percentuais: pc, campos } = reforma;
  const n = (x: number | null | undefined) => x ?? 0;
  const fator = c.fatorIcmsSt;
  const ativo = c.pisCofinsAtivo ? 1 : 0;
  const custoCompra = linha.vlUltPCompra;
  const notaDoFator = fator === 1 ? undefined : `× fator ${qtd(fator)} do cenário`;

  const comprada = n(campos.qtdComprada);
  const bonificada = n(campos.qtdBonificada);
  const recebidas = comprada + bonificada;
  const comQuantidade = comprada > 0;
  const fatorBonif = campos.bonifGeraCredito || !comQuantidade ? 1 : comprada / recebidas;
  /** O fator do crédito, quando a bonificação não gera crédito: só as unidades pagas. */
  const taxaDasPagas: TaxaDaConta[] =
    fatorBonif === 1
      ? []
      : [
          {
            op: "×",
            valor: fatorBonif * 100,
            unidade: "%",
            tipo: "proporcao",
            nota: `${qtd(comprada)} ÷ ${qtd(recebidas)}`,
            dica: `Só as unidades pagas geram crédito: ${qtd(comprada)} pagas ÷ ${qtd(recebidas)} recebidas = ${pct(fatorBonif * 100)} (a bonificação não gera crédito)`,
          },
        ];
  const notaDasPagas = fatorBonif === 1 ? undefined : `só as ${qtd(comprada)} pagas geram crédito`;

  const simples = reforma.simplesNacional === "S";
  const cst = regraDoCst(a.cst);
  const efetiva = (nominal: number, t: { reducao: number } | null) => (t === null ? null : nominal * (1 - t.reducao / 100));
  const efUf = efetiva(c.ibsUf, a.ibsUf);
  const efMun = efetiva(c.ibsMun, a.ibsMun);
  const parteDoIbs = (total: number | null, ef: number | null) =>
    total === null || ef === null || !r.efetivaIbs ? 0 : (total * ef) / r.efetivaIbs;
  const comReducao = (nominal: number, reducao: number | undefined) =>
    n(reducao) === 0 ? undefined : `${pct(nominal)} com redução de ${pct(n(reducao))}`;

  const linhas: LinhaDaCascata[] = [];
  const custo = (l: Omit<LinhaDaCascata, "etapa">) => linhas.push({ etapa: "custo", ...l });
  const formacao = (l: Omit<LinhaDaCascata, "etapa">) => linhas.push({ etapa: "formacao", ...l });
  const porFora = (l: Omit<LinhaDaCascata, "etapa">) => linhas.push({ etapa: "porFora", ...l });

  // ── 1. Custo ──────────────────────────────────────────────────────────────────
  custo({
    id: "custoCompra",
    sinal: "",
    rotulo: "Custo de compra",
    descricao: "O preço da última compra, por unidade (ou o custo que você digitou). É de onde a conta parte.",
    base: null,
    taxas: [],
    valor: custoCompra,
  });

  // O ST de entrada, só informativo (Gabriel, 10/12/2026: "ele tem que saber de tudo"): já está
  // DENTRO do custo de compra, por isso não soma de novo e a cascata fecha igual.
  if (stEntrada) {
    custo({
      id: "stEntrada",
      sinal: "",
      rotulo: "ST entrada",
      nota: `${pct(stEntrada.percentual)} · já no custo de compra`,
      descricao:
        "O ST pago na compra, que já está dentro do custo de compra: (1 + IVA) × alíquota interna − alíquota externa, com os percentuais da última entrada (PCEST). Mostrado mesmo quando a nota não o destaca; não soma de novo.",
      base: null,
      taxas: [],
      valor: stEntrada.valor,
      conta: `${pct(stEntrada.percentual)} do NET = ${reais(stEntrada.valor)} (já no custo de compra)`,
    });
  }

  // Sempre, mesmo zerada (Gabriel, 02/12/2026): o comprador vê que a bonificação existe.
  custo({
    id: "bonificacao",
    sinal: "−",
    rotulo: "Bonificação",
    nota: bonificada > 0 && comQuantidade ? `${qtd(bonificada)} grátis de ${qtd(recebidas)} recebidas` : undefined,
    descricao:
      "Quanto o custo de cada unidade cai porque parte das unidades veio de graça: o que você paga é dividido por todas as unidades recebidas.",
    base: custoCompra,
    baseRotulo: "custo de compra",
    baseDica: "O custo de compra (linha acima): o preço de cada unidade na nota.",
    taxas: [
      {
        op: "×",
        valor: r.rateio * 100,
        unidade: "%",
        tipo: "proporcao",
        nota: comQuantidade ? `${qtd(bonificada)} ÷ ${qtd(recebidas)}` : undefined,
        dica: comQuantidade
          ? `A parte das unidades que veio de graça: ${qtd(bonificada)} bonificadas ÷ ${qtd(recebidas)} recebidas (${qtd(comprada)} + ${qtd(bonificada)}) = ${pct(r.rateio * 100)}`
          : "Sem quantidade negociada não há rateio: a bonificação é zero.",
      },
    ],
    valor: r.precoMedio - custoCompra,
    passos: comQuantidade
      ? [
          `Você paga ${qtd(comprada)} × ${reais(custoCompra)} = ${reais(comprada * custoCompra)}`,
          `e recebe ${qtd(comprada)} + ${qtd(bonificada)} = ${qtd(recebidas)} unidades.`,
          `Preço médio = ${reais(comprada * custoCompra)} ÷ ${qtd(recebidas)} = ${reais(r.precoMedio)}`,
          `Bonificação = ${reais(custoCompra)} − ${reais(r.precoMedio)} = ${reais(custoCompra - r.precoMedio)} (o mesmo que ${reais(custoCompra)} × ${pct(r.rateio * 100)})`,
        ]
      : ["Sem quantidade negociada: sem bonificação, e o preço médio é o custo de compra."],
  });
  const temBonificacao = r.rateio > 0;
  if (temBonificacao) {
    custo({
      id: "precoMedio",
      sinal: "=",
      rotulo: "Preço médio pago",
      descricao: "O que cada unidade custa de verdade, contando as que vieram de graça. É a base do IPI, do frete e da verba GROSS.",
      base: null,
      taxas: [],
      valor: r.precoMedio,
    });
  }
  const rotuloDoMedio = temBonificacao ? "preço médio pago" : "custo de compra";
  const dicaDoMedio = temBonificacao
    ? "O preço médio pago (subtotal acima): o custo de cada unidade contando as grátis."
    : "O custo de compra (sem bonificação, o preço médio é o próprio custo).";

  const percIpi = n(pc.percIpi);
  if (percIpi !== 0) {
    custo({
      id: "ipi",
      sinal: "+",
      rotulo: "IPI",
      descricao: "O IPI da nota de compra: não gera crédito, então entra no custo.",
      // Com o NET digitado, o IPI é sobre o NET (D19), rateado como o preço médio. O NET não é uma
      // linha da cascata, e a base tem de ser um valor de cima (07/12/2026): a conta vai na nota,
      // como na linha do ST de entrada.
      ...(linha.baseIpi === undefined
        ? {
            base: r.precoMedio,
            baseRotulo: rotuloDoMedio,
            baseDica: dicaDoMedio,
            taxas: [{ op: "×", valor: percIpi, unidade: "%", tipo: "aliquota", dica: "A alíquota de IPI do produto (campo IPI % do quadro)." }],
          }
        : {
            base: null,
            taxas: [],
            // A nota vira a conta do hover no laço do fim ("R$ 0,4000: 5% do NET digitado").
            nota: `${pct(percIpi)} do NET digitado${temBonificacao ? ", rateado" : ""}, como na 9815`,
          }),
      valor: r.ipi,
    });
  }
  const percFrete = n(pc.percFreteFob);
  if (percFrete !== 0) {
    custo({
      id: "frete",
      sinal: "+",
      rotulo: "Frete FOB",
      descricao: "O frete pago pela Época na compra FOB, em % do preço: entra no custo.",
      base: r.precoMedio,
      baseRotulo: rotuloDoMedio,
      baseDica: dicaDoMedio,
      taxas: [{ op: "×", valor: percFrete, unidade: "%", tipo: "comercial", etiqueta: "frete", dica: "O % de frete FOB (campo Frete FOB % do quadro)." }],
      valor: (r.precoMedio * percFrete) / 100,
    });
  }

  // Os créditos de ICMS e de PIS/COFINS partem do CUSTO DE COMPRA: é o valor da nota de entrada.
  const percIcm = n(linha.percIcmCusto);
  custo({
    id: "credIcms",
    sinal: "−",
    rotulo: "Crédito de ICMS",
    nota: simples ? "fornecedor do Simples: sem crédito de ICMS" : notaDasPagas,
    descricao: simples
      ? "Fornecedor do Simples Nacional: a nota não dá crédito de ICMS."
      : "O ICMS pago na nota de compra volta como crédito: reduz o custo.",
    base: custoCompra,
    baseRotulo: "custo de compra",
    baseDica: "O custo de compra: o ICMS da nota é calculado sobre o preço da nota, não sobre o preço médio.",
    taxas: simples
      ? []
      : [
          {
            op: "×",
            valor: percIcm * fator,
            unidade: "%",
            tipo: "aliquota",
            nota: notaDoFator,
            dica:
              "O ICMS de entrada do produto (campo ICMS Ent. %, já com a redução de base, se houver)" +
              (fator === 1 ? "." : `, × o fator ${qtd(fator)} de ICMS/ST do cenário.`),
          },
          ...taxaDasPagas,
        ],
    valor: -r.creditoIcms,
    passos: simples
      ? undefined
      : [
          `ICMS da nota = ${reais(custoCompra)} × ${pct(percIcm)} = ${reais((custoCompra * percIcm) / 100)}`,
          ...(fator === 1 ? [] : [`× fator ${qtd(fator)} do cenário = ${reais((custoCompra * percIcm * fator) / 100)}`]),
          ...(fatorBonif === 1 ? [] : [`Só as ${qtd(comprada)} pagas: × ${pct(fatorBonif * 100)} = ${reais(r.creditoIcms)}`]),
        ],
  });
  if (r.creditoPisCofins !== 0) {
    const pisCofins = (Math.abs(n(pc.perPis)) + Math.abs(n(pc.perCofins))) * ativo;
    custo({
      id: "credPisCofins",
      sinal: "−",
      rotulo: "Crédito de PIS e COFINS",
      nota: notaDasPagas,
      descricao: "O PIS e a COFINS pagos na nota de compra voltam como crédito. Eles incidem sobre o preço sem o ICMS.",
      base: custoCompra,
      baseRotulo: "custo de compra",
      baseDica: "O custo de compra: o PIS e a COFINS da nota são calculados sobre o preço da nota.",
      taxas: [
        {
          op: "×",
          valor: 100 - percIcm,
          unidade: "%",
          tipo: null,
          nota: `100% − ICMS ${pct(percIcm)}`,
          dica: `O PIS e a COFINS não incidem sobre o ICMS: a base é o preço sem o ICMS (100% − ${pct(percIcm)}).`,
        },
        { op: "×", valor: pisCofins, unidade: "%", tipo: "aliquota", dica: "PIS + COFINS de entrada do produto." },
        ...taxaDasPagas,
      ],
      valor: -r.creditoPisCofins,
    });
  }
  custo({
    id: "custoSemIcms",
    sinal: "=",
    rotulo: r.creditoPisCofins !== 0 ? "Custo sem ICMS, PIS e COFINS" : "Custo sem ICMS",
    descricao: "O custo depois dos créditos dos impostos de hoje. O ST de entrada e o IPI continuam nele, porque são pagos.",
    base: null,
    taxas: [],
    valor: r.baseEntrada,
  });

  // A base do crédito de CBS e IBS é a da nota do fornecedor (28/12/2026). Sem ST, sem IPI e sem bonificação que
  // gera crédito ela É o subtotal acima, e a linha não aparece. Quando difere, vem à vista, informativa como a do ST
  // de entrada: a base de toda linha tem de ser um valor de cima (07/12/2026).
  const nota = r.notaDoFornecedor;
  const baseEhOSubtotal = Math.abs(r.baseCredito - r.baseEntrada) < 1e-9;
  const tributosDaNota = nota.pisCofins !== 0 ? "ST, IPI, ICMS, PIS e COFINS" : "ST, IPI e ICMS";
  if (!baseEhOSubtotal) {
    custo({
      id: "baseNota",
      sinal: "",
      rotulo: "Base da nota do fornecedor",
      nota: `sem ${tributosDaNota}`,
      descricao:
        "O valor sobre o qual o fornecedor destaca a CBS e o IBS na nota, sem o ST, o IPI, o ICMS, o PIS e a COFINS. O crédito é o valor destacado. Só informativo: não soma na conta.",
      base: null,
      taxas: [],
      valor: r.baseCredito,
      conta: [
        `${reais(nota.net)} do NET`,
        ` − ${reais(nota.icms)} de ICMS`,
        nota.pisCofins !== 0 ? ` − ${reais(nota.pisCofins)} de PIS e COFINS` : "",
        nota.frete !== 0 ? ` + ${reais(nota.frete)} de frete` : "",
        ` = ${reais(r.baseCredito)}`,
      ].join(""),
      passos: [
        `NET, o custo sem o ST e sem o IPI${temBonificacao ? ", rateado com a bonificação" : ""} = ${reais(nota.net)}`,
        simples ? "Fornecedor do Simples: sem ICMS destacado." : `− ICMS do fornecedor na nota (${pct(nota.percIcms)}) = ${reais(nota.icms)}`,
        ...(nota.pisCofins !== 0 ? [`− PIS e COFINS da nota = ${reais(nota.pisCofins)}`] : []),
        ...(nota.frete !== 0 ? [`+ frete FOB = ${reais(nota.frete)}`] : []),
        `Base da nota = ${reais(r.baseCredito)}`,
      ],
    });
  }

  const credCbs = n(r.creditoCbs);
  const credIbs = n(r.creditoIbs);
  const credIbsUf = parteDoIbs(r.creditoIbs, efUf);
  const aliqCbsIbs = n(r.efetivaCbs) + n(r.efetivaIbs);
  // No Simples, o crédito é a % do Simples sobre a conta cheia (`fatorCredito` do calcularReforma).
  const taxaDoSimples: TaxaDaConta[] =
    simples && cst.geraCredito
      ? [
          {
            op: "×",
            valor: n(reforma.creditoSimples),
            unidade: "%",
            tipo: "aliquota",
            etiqueta: "Simples",
            nota: "crédito do Simples",
            dica: "Fornecedor do Simples: só a % de crédito do Simples vale.",
          },
        ]
      : [];
  custo({
    id: "credCbsIbs",
    sinal: "−",
    rotulo: "Crédito de CBS + IBS",
    nota: cst.geraCredito ? undefined : "o CST não gera crédito de CBS e IBS",
    descricao: cst.geraCredito
      ? "A CBS e o IBS da compra (os impostos novos da Reforma) voltam como crédito."
      : "O CST do produto não gera crédito de CBS e IBS.",
    base: r.baseCredito,
    baseRotulo: !baseEhOSubtotal ? "base da nota" : r.creditoPisCofins !== 0 ? "custo sem ICMS, PIS e COFINS" : "custo sem ICMS",
    baseDica: baseEhOSubtotal
      ? "O subtotal acima: a CBS e o IBS não incidem sobre o ICMS, o PIS e a COFINS."
      : "A linha acima: o valor sobre o qual o fornecedor destaca a CBS e o IBS na nota.",
    taxas: cst.geraCredito
      ? [
          {
            op: "×",
            valor: aliqCbsIbs,
            unidade: "%",
            tipo: "aliquota",
            nota: comReducao(c.cbs + c.ibsUf + c.ibsMun, a.cbs?.reducao),
            dica: `CBS ${pct(n(r.efetivaCbs))} + IBS ${pct(n(r.efetivaIbs))}, as alíquotas efetivas do cenário (já com a redução do produto).`,
          },
          ...taxaDoSimples,
        ]
      : [],
    valor: -(credCbs + credIbs),
    passos: cst.geraCredito
      ? [
          `CBS: ${reais(r.baseCredito)} × ${pct(n(r.efetivaCbs))} = ${reais(credCbs)}`,
          `IBS estadual: ${reais(r.baseCredito)} × ${pct(n(efUf))} = ${reais(credIbsUf)}`,
          `IBS municipal: ${reais(r.baseCredito)} × ${pct(n(efMun))} = ${reais(credIbs - credIbsUf)}`,
          ...(taxaDoSimples.length > 0 ? [`(Simples: × ${pct(n(reforma.creditoSimples))} em cada um)`] : []),
        ]
      : undefined,
  });
  custo({
    id: "custoNet",
    sinal: "=",
    rotulo: "Custo NET",
    descricao: "O custo depois de todos os créditos. É a base da verba NET.",
    base: null,
    taxas: [],
    valor: r.custoNet,
  });

  const verbaPct = n(campos.verbaPct);
  const verbaFixa = n(campos.verbaFixa);
  const verbaGross = campos.baseVerba === "GROSS";
  const baseDaVerba = verbaPct > 0 ? (verbaGross ? r.precoMedio : r.custoNet) : null;
  const { verba: daVerba, sellIn: doSellIn, sellOut: doSellOut } = verbaPorParte(campos, r);
  const sellInPct = n(campos.sellInPct);
  const sellOutPct = n(campos.sellOutPct);
  custo({
    id: "verba",
    sinal: "−",
    rotulo: campos.baseVerba && verbaPct > 0 ? `Verba (base ${campos.baseVerba})` : "Verba",
    descricao: "O desconto negociado com o fornecedor: verba % sobre a base escolhida (NET ou GROSS) + verba fixa por unidade.",
    base: baseDaVerba,
    baseRotulo: verbaPct > 0 ? (verbaGross ? `${rotuloDoMedio} (GROSS)` : "custo NET") : undefined,
    baseDica:
      verbaPct > 0
        ? verbaGross
          ? `Base GROSS: ${dicaDoMedio}`
          : "Base NET: o custo NET (subtotal acima), depois de todos os créditos."
        : undefined,
    taxas: [
      ...(verbaPct > 0
        ? [
            {
              op: "×" as const,
              valor: verbaPct,
              unidade: "%" as const,
              tipo: "comercial" as const,
              etiqueta: "verba",
              dica: "A verba % negociada (campo Verba %).",
            },
          ]
        : []),
      ...(verbaFixa > 0
        ? [
            {
              op: verbaPct > 0 ? ("+" as const) : ("" as const),
              valor: verbaFixa,
              unidade: "R$" as const,
              tipo: "fixo" as const,
              nota: "por unidade",
              dica: "A verba fixa por unidade (campo Verba R$/un).",
            },
          ]
        : []),
    ],
    valor: daVerba === null ? null : -daVerba,
    passos:
      verbaPct > 0 && verbaFixa > 0 && baseDaVerba !== null
        ? [
            `Verba % = ${reais(baseDaVerba)} × ${pct(verbaPct)} = ${reais((baseDaVerba * verbaPct) / 100)}`,
            `Verba fixa = ${reais(verbaFixa)} por unidade`,
            `Total = ${reais(n(daVerba))}`,
          ]
        : undefined,
  });
  // O sell in e o sell out (spec 2026-12-30-simulador-sell-in-e-sell-out): uma linha para cada um, porque cada linha tem
  // uma base só, e os dois ficam no NET mesmo com a verba no GROSS. Só aparecem quando digitados.
  if (sellInPct > 0) {
    custo({
      id: "sellIn",
      sinal: "−",
      rotulo: "Sell in (base NET)",
      descricao: "O sell in negociado com o fornecedor, sempre sobre o custo NET.",
      base: r.custoNet,
      baseRotulo: "custo NET",
      baseDica: "O sell in é sempre sobre o custo NET (subtotal acima), depois de todos os créditos.",
      taxas: [{ op: "×", valor: sellInPct, unidade: "%", tipo: "comercial", etiqueta: "sell in", dica: "O sell in negociado (campo Sell in %)." }],
      valor: doSellIn === null ? null : -doSellIn,
    });
  }
  if (sellOutPct > 0) {
    custo({
      id: "sellOut",
      sinal: "−",
      rotulo: "Sell out (base NET)",
      descricao: "O sell out negociado com o fornecedor, sempre sobre o custo NET.",
      base: r.custoNet,
      baseRotulo: "custo NET",
      baseDica: "O sell out é sempre sobre o custo NET (subtotal acima), depois de todos os créditos.",
      taxas: [{ op: "×", valor: sellOutPct, unidade: "%", tipo: "comercial", etiqueta: "sell out", dica: "O sell out negociado (campo Sell out %)." }],
      valor: doSellOut === null ? null : -doSellOut,
    });
  }
  custo({
    id: "custoLiquido",
    sinal: "=",
    rotulo: "Custo líquido real",
    nota: r.verbaPassaDoCusto ? "a verba passa do custo: vai ao mínimo de R$ 0,01" : undefined,
    descricao:
      "O que a unidade custa para a Época depois de bonificação, créditos e verba. É a base da formação do preço." +
      (r.verbaPassaDoCusto ? " A verba passou do custo: a conta usa o mínimo de R$ 0,01." : ""),
    base: null,
    taxas: [],
    valor: r.custoLiquido,
  });

  // ── 2. Formação ── (do custo líquido ao preço base) ───────────────────────────
  // A margem e os impostos de saída são % do PREÇO BASE ("por dentro"). A conta parte do custo
  // líquido e divide pelo que sobra do preço: margem = custo líquido × margem% ÷ índice.
  const margem = n(pc.margem);
  const icmsSaida = n(pc.percIcmsSaid) * fator;
  const pisCofinsSaida = (n(pc.perPis) + n(pc.perCofins)) * ativo;
  const indicePct = r.indice * 100;
  const partesDoIndice = [margem, icmsSaida, pisCofinsSaida].filter((x) => x !== 0);
  const textoDoIndice = `100% − ${partesDoIndice.map(pct).join(" − ")}`;
  const taxaDoIndice: TaxaDaConta = {
    op: "÷",
    valor: indicePct,
    unidade: "%",
    tipo: null,
    nota: partesDoIndice.length === 0 ? undefined : textoDoIndice,
    dica: `O que sobra do preço base para pagar o custo, depois da margem e dos impostos de saída: ${textoDoIndice} = ${pct(indicePct)}`,
  };
  const custoLiq = n(r.custoLiquido);
  const precoBase = r.precoBase;
  const sobrePrecoBase = (p: number) => (precoBase === null ? null : (precoBase * p) / 100);
  const baseDaFormacao = {
    base: r.custoLiquido,
    baseRotulo: "custo líquido",
    baseDica: "O custo líquido real (fim da etapa Custo): toda a formação parte dele.",
  };
  const parcelaDaFormacao = (p: number, nome: string): string[] =>
    precoBase === null
      ? []
      : [
          `Sobre o custo: ${reais(custoLiq)} × ${pct(p)} ÷ ${pct(indicePct)} = ${reais((precoBase * p) / 100)}`,
          `É o mesmo que ${pct(p)} do preço base: ${reais(precoBase)} × ${pct(p)} = ${reais((precoBase * p) / 100)}`,
          `Dividir pelo índice (${pct(indicePct)}) é o que faz ${nome} ficar em ${pct(p)} do PREÇO, e não do custo.`,
        ];
  // Com o ICMS sobre a CBS (spec 2026-12-17) a formação é a do modo 2 do memorial, logo abaixo.
  if (!r.icmsSobreCbs) {
  formacao({
    id: "margem",
    sinal: "+",
    rotulo: "Margem desejada",
    nota: `${pct(margem)} do preço base`,
    descricao: "A margem que você quer, em % do preço base (por dentro). Parte do custo líquido e divide pelo índice.",
    ...baseDaFormacao,
    taxas: [
      { op: "×", valor: margem, unidade: "%", tipo: "comercial", etiqueta: "margem", dica: "A margem desejada (campo Margem %), em % do preço base." },
      taxaDoIndice,
    ],
    valor: sobrePrecoBase(margem),
    passos: parcelaDaFormacao(margem, "a margem"),
  });
  formacao({
    id: "icmsSaida",
    sinal: "+",
    rotulo: "ICMS de saída",
    nota: `${pct(icmsSaida)} do preço base`,
    descricao: "O ICMS da venda, em % do preço base (por dentro). Parte do custo líquido e divide pelo índice.",
    ...baseDaFormacao,
    taxas: [
      {
        op: "×",
        valor: icmsSaida,
        unidade: "%",
        tipo: "aliquota",
        nota: notaDoFator,
        dica: "O ICMS de saída (campo ICMS Saída %)" + (fator === 1 ? "." : `, × o fator ${qtd(fator)} de ICMS/ST do cenário.`),
      },
      taxaDoIndice,
    ],
    valor: sobrePrecoBase(icmsSaida),
    passos: parcelaDaFormacao(icmsSaida, "o ICMS"),
  });
  if (pisCofinsSaida !== 0) {
    formacao({
      id: "pisCofinsSaida",
      sinal: "+",
      rotulo: "PIS e COFINS de saída",
      nota: `${pct(pisCofinsSaida)} do preço base`,
      descricao: "O PIS e a COFINS da venda, em % do preço base (por dentro).",
      ...baseDaFormacao,
      taxas: [{ op: "×", valor: pisCofinsSaida, unidade: "%", tipo: "aliquota", dica: "PIS + COFINS de saída." }, taxaDoIndice],
      valor: sobrePrecoBase(pisCofinsSaida),
      passos: parcelaDaFormacao(pisCofinsSaida, "o PIS e a COFINS"),
    });
  }
  formacao({
    id: "precoBase",
    sinal: "=",
    rotulo: "Preço base",
    nota: "custo líquido ÷ o que sobra do preço",
    descricao:
      "O preço que paga o custo líquido, a margem e os impostos de saída. Como a margem e os impostos são % dele mesmo, a conta divide o custo pelo que sobra.",
    ...baseDaFormacao,
    taxas: [taxaDoIndice],
    valor: precoBase,
    passos:
      precoBase === null
        ? undefined
        : [
            "Preço base = custo líquido ÷ (100% − margem − impostos de saída)",
            `= ${reais(custoLiq)} ÷ (${textoDoIndice})`,
            `= ${reais(custoLiq)} ÷ ${pct(indicePct)} = ${reais(precoBase)}`,
            `Conferência: ${[custoLiq, ...partesDoIndice.map((p) => (precoBase * p) / 100)].map(reais).join(" + ")} = ${reais(precoBase)}`,
          ],
  });
  }

  // ── 2'. Formação com o ICMS sobre a CBS (lei MG, modo 2 do memorial) ──────────
  // AK = AD ÷ D; a margem fica exata em % do valor do produto. O ICMS e o PIS/COFINS saem da base
  // do ICMS, que leva a CBS: AK × (1 + Φ) ÷ (1 − T).
  const phi = r.icmsSobreCbs && cst.tributaSaida ? n(r.efetivaCbs) : 0;
  const tSaida = icmsSaida + pisCofinsSaida;
  const razaoPct = tSaida >= 100 ? 0 : (margem / (100 - tSaida)) * 100;
  const iPct = 100 - razaoPct;
  const dPct = n(r.denominador) * 100;
  // CST que não tributa a saída (400/410…): CBS 0% na base, com a decisão no hover (17/12/2026).
  const semCbsNaBase = r.icmsSobreCbs && !cst.tributaSaida;
  const taxaDoPhi: TaxaDaConta = {
    op: "×",
    valor: 100 + phi,
    unidade: "%",
    tipo: null,
    nota: semCbsNaBase ? `100% + CBS 0% (CST ${a.cst ?? "—"})` : `100% + CBS ${pct(phi)}`,
    dica: semCbsNaBase
      ? dicaSemCbsNaBase(a.cst)
      : `A CBS entra na base do ICMS (lei MG a partir de 2027): a base é o AK + ${pct(phi)} dele.`,
  };
  const taxaSemOsTributos: TaxaDaConta = {
    op: "÷",
    valor: 100 - tSaida,
    unidade: "%",
    tipo: null,
    nota: `100% − ${pct(tSaida)}`,
    dica: `O ICMS${pisCofinsSaida !== 0 ? ", o PIS e a COFINS" : ""} vão por dentro: dividir por 100% − ${pct(tSaida)} dá a base do ICMS.`,
  };
  if (r.icmsSobreCbs) {
    const baseIcms = r.baseIcms;
    formacao({
      id: "margemBase",
      sinal: "+",
      rotulo: "Margem (base)",
      nota: `${pct(margem)} do valor do produto, sem o efeito MG`,
      descricao: "A margem como seria sem o ICMS sobre a CBS: custo líquido ÷ (1 − margem ÷ (1 − impostos de saída)) − custo líquido.",
      ...baseDaFormacao,
      taxas: [
        { op: "×", valor: razaoPct, unidade: "%", tipo: "comercial", etiqueta: "margem", nota: `${pct(margem)} ÷ ${pct(100 - tSaida)}`, dica: "A margem desejada sobre o que sobra sem os impostos de saída: M ÷ (1 − T)." },
        { op: "÷", valor: iPct, unidade: "%", tipo: null, nota: `100% − ${pct(razaoPct)}`, dica: "O índice base, sem o efeito MG: 1 − M ÷ (1 − T)." },
      ],
      valor: r.margemBase,
      passos: r.margemBase === null ? undefined : [
        `Índice base = 1 − ${pct(margem)} ÷ ${pct(100 - tSaida)} = ${pct(iPct)}`,
        `Margem base = ${reais(custoLiq)} ÷ ${pct(iPct)} − ${reais(custoLiq)} = ${reais(r.margemBase)}`,
      ],
    });
    formacao({
      id: "ajusteMg",
      sinal: "+",
      rotulo: "Ajuste SEF/MG",
      nota: "o que a margem precisa a mais para seguir exata com o ICMS sobre a CBS",
      descricao: "O acréscimo de margem que o ICMS sobre a CBS pede para a margem continuar exata em % do valor do produto: custo líquido ÷ D − custo líquido ÷ índice base.",
      ...baseDaFormacao,
      taxas: [
        { op: "×", valor: iPct - dPct, unidade: "%", tipo: null, nota: `${pct(iPct)} − ${pct(dPct)}`, dica: "Índice base − denominador final (I − D)." },
        { op: "÷", valor: iPct, unidade: "%", tipo: null, nota: "índice base", dica: "O índice base, 1 − M ÷ (1 − T)." },
        { op: "÷", valor: dPct, unidade: "%", tipo: null, nota: "denominador final", dica: `D = 1 − M ÷ (1 − T) × (1 + T × CBS) = ${pct(dPct)}` },
      ],
      valor: r.ajusteMg,
      passos: r.ajusteMg === null ? undefined : [
        `D = 1 − ${pct(razaoPct)} × (1 + ${pct(tSaida)} × ${pct(phi)}) = ${pct(dPct)}`,
        `Ajuste = ${reais(custoLiq)} ÷ ${pct(dPct)} − ${reais(custoLiq)} ÷ ${pct(iPct)} = ${reais(r.ajusteMg)}`,
      ],
    });
    formacao({
      id: "baseSaida",
      sinal: "=",
      rotulo: "Base líquida (AK)",
      nota: "custo líquido + margem; a base da CBS e do IBS",
      descricao: "A receita líquida: paga o custo líquido e a margem. É a base da CBS e do IBS, que vão por fora.",
      base: null,
      taxas: [],
      valor: r.baseSaida,
      passos: r.baseSaida === null ? undefined : [`AK = ${reais(custoLiq)} ÷ ${pct(dPct)} = ${reais(r.baseSaida)}`],
    });
    const baseDoAk = { base: r.baseSaida, baseRotulo: "base líquida (AK)", baseDica: "A base líquida (AK), logo acima." };
    formacao({
      id: "icmsSaida",
      sinal: "+",
      rotulo: "ICMS de saída",
      nota: `${pct(icmsSaida)} da base do ICMS, que leva a CBS`,
      descricao: "O ICMS da venda, sobre a base do ICMS: o AK com a CBS (lei MG), por dentro.",
      ...baseDoAk,
      taxas: [
        taxaDoPhi,
        taxaSemOsTributos,
        { op: "×", valor: icmsSaida, unidade: "%", tipo: "aliquota", nota: notaDoFator, dica: "O ICMS de saída (campo ICMS Saída %)" + (fator === 1 ? "." : `, × o fator ${qtd(fator)} de ICMS/ST do cenário.`) },
      ],
      valor: r.icmsSaida,
      passos: baseIcms === null || r.baseSaida === null ? undefined : [
        `Base do ICMS = ${reais(r.baseSaida)} × ${pct(100 + phi)} ÷ ${pct(100 - tSaida)} = ${reais(baseIcms)}`,
        `ICMS = ${reais(baseIcms)} × ${pct(icmsSaida)} = ${reais(n(r.icmsSaida))}`,
      ],
    });
    if (pisCofinsSaida !== 0) {
      formacao({
        id: "pisCofinsSaida",
        sinal: "+",
        rotulo: "PIS e COFINS de saída",
        nota: `${pct(pisCofinsSaida)} da base do ICMS`,
        descricao: "O PIS e a COFINS da venda, sobre a mesma base do ICMS, por dentro.",
        ...baseDoAk,
        taxas: [taxaDoPhi, taxaSemOsTributos, { op: "×", valor: pisCofinsSaida, unidade: "%", tipo: "aliquota", dica: "PIS + COFINS de saída." }],
        valor: r.pisCofinsSaida,
      });
    }
    formacao({
      id: "precoBase",
      sinal: "=",
      rotulo: "Valor do produto",
      nota: "AK + ICMS + PIS/COFINS (o vProd da nota)",
      descricao: "O valor do produto na nota: a base líquida mais o ICMS e o PIS/COFINS por dentro. A margem é exata em % dele.",
      base: null,
      taxas: [],
      valor: r.precoBase,
    });
  }

  // ── 3. Por fora ── (do preço base; CBS e IBS sem os impostos de saída, em 4 casas) ─
  const tributosSaida = icmsSaida + pisCofinsSaida;
  const nomeDosTributos = pisCofinsSaida !== 0 ? "ICMS, PIS e COFINS" : "ICMS";
  // Com a lei, o fim da Formação é o "Valor do produto" (o vProd); sem ela, o "preço base" (17/12/2026).
  const somadaAo = r.icmsSobreCbs ? "valor do produto" : "preço base";
  const baseDoPorFora = r.icmsSobreCbs
    ? { base: r.baseSaida, baseRotulo: "base líquida (AK)", baseDica: "A base líquida (AK): a CBS e o IBS incidem sobre ela, sem o ICMS." }
    : {
        base: precoBase,
        baseRotulo: "preço base",
        baseDica: "O preço base (fim da etapa Formação): os impostos por fora são somados a ele.",
      };
  /** Com o ICMS sobre a CBS a base já é o AK: sem a taxa "sem os tributos". */
  const semOsTributosSeHoje = (t: TaxaDaConta): TaxaDaConta[] => (r.icmsSobreCbs ? [] : [t]);
  const semOsTributos: TaxaDaConta = {
    op: "×",
    valor: 100 - tributosSaida,
    unidade: "%",
    tipo: null,
    nota: `100% − ${nomeDosTributos} ${pct(tributosSaida)}`,
    dica: `A CBS e o IBS não incidem sobre o ${nomeDosTributos} de saída: a base é o preço base sem ele (100% − ${pct(tributosSaida)}).`,
  };
  const naoTributa = cst.tributaSaida ? undefined : "o CST não tributa a saída";
  const passosPorFora = (nome: string, aliq: number, valor: number | null, extra: string[] = []) =>
    precoBase === null || r.baseSaida === null || valor === null || !cst.tributaSaida
      ? undefined
      : [
          ...(r.icmsSobreCbs ? [] : [`Sem o ${nomeDosTributos}: ${reais(precoBase)} × ${pct(100 - tributosSaida)} = ${reais(r.baseSaida)}`]),
          `${nome}: ${reais(r.baseSaida)} × ${pct(aliq)} = ${reais((r.baseSaida * aliq) / 100)}`,
          ...extra,
        ];
  porFora({
    id: "cbs",
    sinal: "+",
    rotulo: "CBS",
    nota: naoTributa,
    descricao: `A Contribuição sobre Bens e Serviços da venda (federal). Vai por fora: somada ao ${somadaAo}.`,
    ...baseDoPorFora,
    taxas: cst.tributaSaida
      ? [
          ...semOsTributosSeHoje(semOsTributos),
          {
            op: "×",
            valor: n(r.efetivaCbs),
            unidade: "%",
            tipo: "aliquota",
            nota: comReducao(c.cbs, a.cbs?.reducao),
            dica:
              `A alíquota efetiva da CBS no cenário: ${pct(c.cbs)}` +
              (n(a.cbs?.reducao) === 0 ? "." : ` com a redução de ${pct(n(a.cbs?.reducao))} do produto.`),
          },
        ]
      : [],
    valor: r.cbs,
    passos: passosPorFora("CBS", n(r.efetivaCbs), r.cbs),
  });
  const ibsUf = parteDoIbs(r.ibs, efUf);
  porFora({
    id: "ibs",
    sinal: "+",
    rotulo: "IBS",
    nota: naoTributa,
    descricao: `O Imposto sobre Bens e Serviços da venda (estadual + municipal). Vai por fora: somado ao ${somadaAo}.`,
    ...baseDoPorFora,
    taxas: cst.tributaSaida
      ? [
          ...semOsTributosSeHoje(semOsTributos),
          {
            op: "×",
            valor: n(r.efetivaIbs),
            unidade: "%",
            tipo: "aliquota",
            nota: `estadual ${pct(n(efUf))} + municipal ${pct(n(efMun))}`,
            dica: `A alíquota efetiva do IBS no cenário: estadual ${pct(n(efUf))} + municipal ${pct(n(efMun))}.`,
          },
        ]
      : [],
    valor: r.ibs,
    passos: passosPorFora("IBS", n(r.efetivaIbs), r.ibs, r.ibs === null ? [] : [`(estadual ${reais(ibsUf)} + municipal ${reais(r.ibs - ibsUf)})`]),
  });
  porFora({
    id: "st",
    sinal: "+",
    rotulo: "Substituição tributária (ST)",
    descricao: "O ICMS-ST da nota, por unidade: repassado no preço, por fora, sem margem.",
    base: null,
    taxas: [
      {
        op: "",
        valor: reforma.st * fator,
        unidade: "R$",
        tipo: "fixo",
        nota: notaDoFator ? `da nota ${notaDoFator}` : "da nota",
        dica: "O valor do ST da nota, por unidade (campo ST R$)" + (fator === 1 ? "." : `, × o fator ${qtd(fator)} do cenário.`),
      },
      // Lei MG (spec 2026-12-17): a CBS também entra na base do ST.
      ...(r.icmsSobreCbs && phi !== 0
        ? [{ op: "×" as const, valor: 100 + phi, unidade: "%" as const, tipo: null, nota: `100% + CBS ${pct(phi)}`, dica: "A CBS entra na base do ST (Consulta SEF/MG nº 020/2026)." }]
        : semCbsNaBase
          ? [{ op: "×" as const, valor: 100, unidade: "%" as const, tipo: null, nota: `100% + CBS 0% (CST ${a.cst ?? "—"})`, dica: dicaSemCbsNaBase(a.cst) }]
          : []),
    ],
    valor: r.icmsSobreCbs ? r.stAjustado : reforma.st * fator,
  });

  // ── Resultado ──
  if (r.precoNovo !== null) {
    linhas.push({
      id: "precoVenda",
      etapa: "resultado",
      sinal: "=",
      rotulo: "Preço de venda",
      descricao: `O ${somadaAo} + os impostos por fora (CBS, IBS e ST).`,
      base: null,
      taxas: [],
      valor: r.precoNovo,
    });
  }

  // A conta de cada linha, para o hover do valor: com taxa, base × taxa; nos subtotais de soma, o
  // subtotal anterior com as linhas desde ele ("10,0000 − 1,8182 = 8,1818"). O preço base tem taxa
  // (custo ÷ índice) e recomeça a soma: o preço de venda é o preço base + CBS + IBS + ST.
  let partida: number | null = null;
  let parcelas: number[] = [];
  for (const l of linhas) {
    if (l.taxas.length > 0) {
      l.conta = contaDaTaxa(l);
      if (l.sinal === "=") {
        partida = l.valor;
        parcelas = [];
      } else parcelas.push(n(l.valor));
    } else if (l.sinal === "") {
      partida = l.valor;
      parcelas = [];
    } else if (l.sinal === "=") {
      if (l.valor !== null && partida !== null) {
        const sinais = parcelas.map((p) => `${p < 0 ? "−" : "+"} ${reais(Math.abs(p))}`).join(" ");
        l.conta = `${reais(partida)} ${sinais} = ${reais(l.valor)}`;
      }
      partida = l.valor;
      parcelas = [];
    } else {
      // Sem taxa e sem ser subtotal: a linha zerada (sem verba, Simples, CST sem crédito) diz por quê.
      l.conta = `${reais(Math.abs(n(l.valor)))}: ${l.nota ?? (l.id === "verba" ? "sem verba negociada" : "nada a aplicar neste produto")}`;
      parcelas.push(n(l.valor));
    }
  }
  // A verba que passa do custo: a soma dá zero ou negativo, e a conta usa o piso (04/12/2026).
  const liquido = linhas.find((l) => l.id === "custoLiquido");
  if (liquido && r.verbaPassaDoCusto && r.custoNet !== null && r.verba !== null) {
    liquido.conta = `${reais(r.custoNet)} − ${reais(r.verba)} = ${reais(r.custoNet - r.verba)} → mínimo de R$ 0,01`;
  }

  return {
    linhas,
    precoVenda: r.precoNovo,
    motivoSemPreco: r.semPrecoPor ? MOTIVO_SEM_PRECO[r.semPrecoPor] : null,
  };
}
