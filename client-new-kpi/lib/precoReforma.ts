import {
  type Decimal,
  ZERO,
  arredondar,
  de,
  dividirArredondando,
  multiplicar,
  paraNumero,
  porCento,
  somar,
  subtrair,
} from "@/lib/decimalExato";
import { CASAS_DO_CALCULO, calcular, type LinhaCalculada, type PercentuaisDaLinha } from "@/lib/simuladorPreco";
import { faltaBaseDaVerba } from "@/lib/verbaTotal";
import type {
  AliquotaRtc,
  CamposDaReforma,
  ParametrosDoCenario,
  TributoRtc,
} from "@/types/simulador-preco";

/**
 * O preço novo da Reforma: CBS e IBS "por fora", pelas fórmulas da aba `Simulador_Precificacao`
 * da planilha v3 (spec 2026-11-27-simulador-calculadora-rtc, seção 3). As letras entre parênteses
 * são as colunas da planilha.
 *
 * <b>A entrada é a linha de hoje, com as edições.</b> O resultado de `calcular()` com o preço
 * digitado, os percentuais trocados e o ST digitado: é a mesma linha que o comprador vê, e o
 * `prFinal` contra o qual a diferença é medida sai da mesma conta. Única exceção: o `percCbs` (a
 * CBS da conta de hoje) NÃO entra aqui — o preço novo usa a CBS do cenário.
 *
 * <b>Sem arredondar no meio.</b> As divisões do caminho (preço médio, fator da bonificação, preço
 * base) não terminam em decimal, então a conta é feita em FRAÇÃO exata de `bigint` e só
 * arredonda onde a spec manda: CBS e IBS em 4 casas (Gabriel, 07/12/2026; eram 2, como a Receita);
 * preço novo e diferenças em 3, como o preço de hoje — sempre com o `ROUND` do Oracle (meio para longe do zero). Os passos
 * intermediários do resultado são só para exibir (memória de cálculo), com 10 casas.
 */

/**
 * "Gera crédito na entrada" e "tributa a saída" por CST do IBS/CBS — copiada da
 * `Tabelas_CST_e_Dev_API` da v3 (colunas E e F). <b>Espera a revisão do fiscal.</b> A redução
 * nunca vem daqui: vem da calculadora (P1). CST fora da tabela ou nulo = `{ true, true }`: se a
 * calculadora devolver alíquota zero, a redução de 100% já zera crédito e destaque.
 */
export const CST_IBS_CBS: Readonly<Record<string, { geraCredito: boolean; tributaSaida: boolean }>> = {
  "000": { geraCredito: true, tributaSaida: true }, // Tributação integral
  "200": { geraCredito: true, tributaSaida: true }, // Alíquota reduzida
  "400": { geraCredito: false, tributaSaida: false }, // Isenção / alíquota zero
  "410": { geraCredito: false, tributaSaida: false }, // Imunidade / não incidência
  "510": { geraCredito: false, tributaSaida: false }, // Diferimento
  "620": { geraCredito: false, tributaSaida: false }, // Tributação monofásica
};

const CST_PADRAO = { geraCredito: true, tributaSaida: true } as const;

/**
 * O hover do ICMS sobre a CBS quando o CST não tributa a saída (decisão do Gabriel, 17/12/2026):
 * sem CBS cobrada do comprador, a CBS não entra na base do ICMS nem do ST (Φ = 0).
 */
export function dicaSemCbsNaBase(cst: string | null): string {
  return (
    `CST ${cst ?? "—"}: a venda sai sem CBS cobrada do comprador, então a CBS não entra na base do ICMS nem do ST, e o preço fica igual ao sem a lei MG. ` +
    "Decisão do Gabriel, 17/12/2026: a SEF/MG (Consulta nº 020/2026) põe a CBS na base porque ela passa a ser cobrada do adquirente; " +
    "sem cobrança nem destaque não há o que somar, e nenhuma norma manda usar uma alíquota cheia fictícia. " +
    "Não há norma escrita para o caso isento ou imune (a NT 2025.002 não trata da base do ICMS)."
  );
}

/** A regra do CST de IBS/CBS (gera crédito? tributa a saída?), para quem precisa MOSTRAR a regra
 *  usada na conta (o quadro do produto, 30/11/2026). Busca só nas chaves próprias da tabela. */
export function regraDoCst(cst: string | null): { geraCredito: boolean; tributaSaida: boolean } {
  return cst !== null && Object.hasOwn(CST_IBS_CBS, cst) ? CST_IBS_CBS[cst]! : CST_PADRAO;
}

export interface EntradaReforma {
  /** O resultado de `calcular()` com as edições da linha. */
  linha: LinhaCalculada;
  /** Os percentuais efetivos da linha (os do SQL com os trocados por cima). */
  percentuais: PercentuaisDaLinha;
  /**
   * O que a nota do fornecedor traz e o custo não separa (spec 2026-12-28-simulador-base-do-credito-cbs-ibs): o NET
   * sem o ST de entrada e a alíquota do ICMS próprio dele, a externa do ST (`PERCALIQEXT`). Ausente (testes
   * antigos) = sem ST: o NET é o custo.
   */
  nota?: { net: number; percIcmsDoSt: number | null | undefined };
  /** O ST efetivo da linha, em R$. */
  st: number;
  campos: CamposDaReforma;
  /** `PCFORNEC.SIMPLESNACIONAL`: "S", "N" ou nulo. */
  simplesNacional: string | null;
  /** O CST do IBS/CBS da linha (`PCTRIBUTACAO.CST`). */
  cst: string | null;
  aliquota: AliquotaRtc;
  cenario: ParametrosDoCenario;
  /** % de crédito do fornecedor do Simples (20 = 20%), um valor só para os 5 cenários. */
  creditoSimples: number;
  /**
   * A flag "ICMS sobre a CBS (lei MG)" JÁ resolvida: ligada pelo comprador E valendo no cenário
   * (`icmsSobreCbsVale`). Ausente (testes antigos) conta como desligada (spec 2026-12-17-simulador-icms-sobre-cbs).
   */
  icmsSobreCbs?: boolean;
}

/**
 * Os passos da conta. <b>Nulos</b> quando não há como calcular:
 * - os que dependem da alíquota (créditos de CBS/IBS em diante), quando a combinação veio sem
 *   algum tributo (`INCONSISTENCIA_ENTRADA`) — quem chama mostra "—";
 * - o preço base em diante, quando o índice é ≤ 0, como o preço de hoje, ou quando o custo
 *   líquido (AD) é ≤ 0 (verba maior que o custo).
 */
export interface ResultadoReforma {
  /** (M) */
  rateio: number;
  /** (N) */
  precoMedio: number;
  /** (R) */
  creditoIcms: number;
  creditoPisCofins: number;
  /** (V) O Totalizador da Entrada: o custo depois dos créditos de hoje, COM o ST e o IPI, que são pagos. */
  baseEntrada: number;
  /**
   * A base do crédito de CBS e IBS: o valor sobre o qual o fornecedor os destaca na nota (Ian Barbosa,
   * 28/12/2026: "o credito é o mesmo valor destacado na nota do fornecedor"; LC 214/2025, art. 12, § 2º, e 47). Até
   * 28/12/2026 era a (V), como na planilha v3, com o ST e o IPI dentro.
   */
  baseCredito: number;
  /** A {@link baseCredito} aberta, no cenário e com a bonificação já rateada: net − icms − pisCofins + frete. */
  notaDoFornecedor: { net: number; percIcms: number; icms: number; pisCofins: number; frete: number };
  /** A base do IPI dentro da (V): o preço médio, ou o NET digitado rateado do mesmo jeito (D19). */
  baseIpi: number;
  /** O IPI em R$ dentro da (V): {@link baseIpi} × IPI%. */
  ipi: number;
  /** % efetivo da CBS: nominal do cenário × (1 − redução). */
  efetivaCbs: number | null;
  /** % efetivo do IBS: UF + Mun, cada um com a sua redução. */
  efetivaIbs: number | null;
  /** As duas partes do {@link efetivaIbs} (o termo da pré-compra mostra cada uma). */
  efetivaIbsUf: number | null;
  efetivaIbsMun: number | null;
  /** (W) */
  creditoCbs: number | null;
  /** (X) */
  creditoIbs: number | null;
  /** (Y) */
  custoNet: number | null;
  /** (AC) */
  verba: number | null;
  /** (AD). Com a verba passando do custo, o piso de R$ 0,01 (04/12/2026). */
  custoLiquido: number | null;
  /**
   * A verba chega ao custo ou passa dele (Gabriel, 04/12/2026: "pode ocorrer em algumas situações,
   * mas com um aviso ao comprador"): o custo líquido foi ao piso de R$ 0,01 e o preço saiu dele.
   * A grade, o quadro, a confirmação do carrinho e o carrinho avisam.
   */
  verbaPassaDoCusto: boolean;
  /** (AI) */
  indice: number;
  /** (AJ) */
  precoBase: number | null;
  /** (AK) */
  baseSaida: number | null;
  /** (AM), 4 casas (eram 2 até 07/12/2026). */
  cbs: number | null;
  /** (AO), 4 casas (eram 2 até 07/12/2026). */
  ibs: number | null;
  /** (AR), 6 casas (era 3 até 01/12/2026). */
  precoNovo: number | null;
  /**
   * A flag do ICMS sobre a CBS valeu nesta conta (spec 2026-12-17). Com ela, o {@link precoBase} é
   * o valor do produto na nota (vProd) do modo 2 do memorial, e o {@link baseSaida} é o AK.
   */
  icmsSobreCbs: boolean;
  /** D = 1 − (M ÷ (1 − T)) × (1 + T × Φ); sem a flag, o índice ÷ (1 − T). Nulo sem alíquota. */
  denominador: number | null;
  /** Margem base, sem o efeito MG: AD ÷ (1 − M ÷ (1 − T)) − AD. */
  margemBase: number | null;
  /** Ajuste SEF/MG da margem: AD ÷ D − AD ÷ (1 − M ÷ (1 − T)); zero sem a flag. */
  ajusteMg: number | null;
  /** Base do ICMS próprio: AK × (1 + Φ) ÷ (1 − T). */
  baseIcms: number | null;
  /** ICMS próprio de saída: base do ICMS × ICMS% × fator. */
  icmsSaida: number | null;
  /** PIS + COFINS de saída: base do ICMS × (PIS + COFINS)% × ativo. */
  pisCofinsSaida: number | null;
  /** O ST do preço novo: ST × fator ICMS/ST × (1 + Φ). */
  stAjustado: number | null;
  /** D12: regime nulo (ou fora de S/N), calculado como Regime Regular — a linha avisa. */
  regimeNaoInformado: boolean;
  /** Há qtd. bonificada mas não a comprada: sem rateio, e o quadro pede a comprada. */
  faltaQtdComprada: boolean;
  /**
   * Por que o preço novo é nulo, quando há alíquota: "indice" = impostos + margem ≥ 100%;
   * "indiceMg" = o índice de hoje é > 0, mas com o ICMS sobre a CBS o denominador D ficou ≤ 0;
   * "semCusto" = custo líquido ≤ 0 SEM verba — o produto não tem custo de compra (sem última compra
   * e nada digitado; 04/12/2026). A verba que passa do custo NÃO tira o preço desde 04/12/2026: vai
   * ao piso de R$ 0,01, com o aviso `verbaPassaDoCusto`; "baseVerba" = há verba % e nenhuma base
   * (NET ou GROSS) escolhida — D13, sem padrão desde 01/12/2026. Nulo quando há preço, ou quando
   * falta a alíquota (aí quem chama já mostra a situação da calculadora).
   */
  semPrecoPor: MotivoSemPreco | null;
}

/** O que o papel (termo e relatório) diz sobre a conta usada (spec 2026-12-17). */
export const TEXTO_ICMS_SOBRE_CBS = {
  com: "Com ICMS sobre a CBS (lei MG)",
  sem: "Sem ICMS sobre a CBS",
} as const;

/** Por que não há preço novo. */
export type MotivoSemPreco = "indice" | "indiceMg" | "semCusto" | "baseVerba";

/** O texto de cada motivo de não haver preço novo (grade e quadro usam o mesmo). */
/**
 * O aviso da verba que chega ao custo ou passa dele (Gabriel, 04/12/2026): a mesma frase na grade,
 * no quadro, na confirmação do carrinho e no carrinho.
 */
export const AVISO_VERBA_PASSA_DO_CUSTO =
  "A verba chega ao custo ou passa dele: o custo líquido foi ao mínimo de R$ 0,01 e o preço novo saiu dele. Confira a verba antes de comprar.";

export const MOTIVO_SEM_PRECO: Readonly<Record<MotivoSemPreco, string>> = {
  indice: "impostos + margem ≥ 100% no cenário",
  // 17/12/2026: o índice de hoje ainda é > 0; quem tira o preço é a CBS na base do ICMS (D ≤ 0).
  indiceMg: "com o ICMS sobre a CBS, impostos + margem passam de 100% no cenário (baixe a margem ou desmarque a caixinha)",
  semCusto: "sem custo de compra (o produto não tem última compra; digite o custo)",
  baseVerba: "escolha NET ou GROSS para a verba",
};

// ── Fração exata ──────────────────────────────────────────────────────────────
// `n / d`, com `d > 0`. O `decimalExato` só divide arredondando; aqui as divisões do meio da
// conta não podem arredondar, então elas ficam como fração até o ROUND final.

interface Fracao {
  readonly n: bigint;
  readonly d: bigint;
}

function mdc(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b;
  while (y !== 0n) [x, y] = [y, x % y];
  return x === 0n ? 1n : x;
}

function fracao(n: bigint, d: bigint): Fracao {
  if (d === 0n) throw new Error("Divisão por zero.");
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  const g = mdc(n, d);
  return { n: n / g, d: d / g };
}

/** Um decimal vira fração: `12,345` = `12345 / 1000`. */
const fr = (a: Decimal): Fracao => fracao(a.m, 10n ** BigInt(a.e));
const deNumero = (valor: number | null | undefined): Fracao =>
  valor === null || valor === undefined ? fr(ZERO) : fr(de(valor));

const mais = (a: Fracao, b: Fracao): Fracao => fracao(a.n * b.d + b.n * a.d, a.d * b.d);
const menos = (a: Fracao, b: Fracao): Fracao => fracao(a.n * b.d - b.n * a.d, a.d * b.d);
const vezes = (a: Fracao, b: Fracao): Fracao => fracao(a.n * b.n, a.d * b.d);
const dividido = (a: Fracao, b: Fracao): Fracao => fracao(a.n * b.d, a.d * b.n);
/** O "/ 100" de todo percentual. */
const pct = (a: Fracao): Fracao => fracao(a.n, a.d * 100n);

const UM = fracao(1n, 1n);
/** O piso do custo líquido quando a verba passa do custo: R$ 0,01 (Gabriel, 04/12/2026). */
const PISO_DO_CUSTO_LIQUIDO = fracao(1n, 100n);
/**
 * As casas da CBS e do IBS por fora: 4 (Gabriel, 07/12/2026: "vamos usar 4 casas"). Eram 2, como a
 * Receita arredonda na nota; com 2, um IBS de R$ 0,0025 virava zero no preço.
 */
export const CASAS_CBS_IBS = 4;
const NADA = fracao(0n, 1n);

/** `ROUND(f, casas)` do Oracle, direto da fração: sem nenhum arredondamento antes. */
const arredondarFracao = (f: Fracao, casas: number): Decimal =>
  dividirArredondando({ m: f.n, e: 0 }, { m: f.d, e: 0 }, casas);

/** Para exibir um passo intermediário: 10 casas. */
const exibir = (f: Fracao): number => paraNumero(arredondarFracao(f, 10));

/** % efetivo de um tributo: nominal × (1 − redução ÷ 100). Exato: os dois são decimais. */
function efetiva(nominal: number, tributo: TributoRtc): Decimal {
  return multiplicar(de(nominal), subtrair(de(1), porCento(de(tributo.reducao))));
}

/**
 * A conta do preço novo, passo a passo, na ordem da tabela da spec (seção 3).
 *
 * Percentual nulo conta como zero (o `NVL` de sempre). Sem qtd. comprada não há rateio: o preço
 * médio é o preço, e o fator da bonificação é 1 (com bonificada e sem comprada, avisa).
 */
export function calcularReforma(e: EntradaReforma): ResultadoReforma {
  const { linha, percentuais: pc, campos, cenario } = e;

  const comprada = deNumero(campos.qtdComprada ?? 0);
  const bonificada = deNumero(campos.qtdBonificada ?? 0);
  const quantidade = mais(comprada, bonificada);
  // O rateio só existe com qtd. COMPRADA (Gabriel, 30/11/2026). Com só a bonificada, o preço
  // médio daria preço × 0 ÷ bonificada = 0 e o preço novo sumia: sem comprada não há rateio, e
  // a tela pede a quantidade comprada (`faltaQtdComprada`).
  const comQuantidade = comprada.n > 0n;
  const faltaQtdComprada = !comQuantidade && bonificada.n > 0n;

  const preco = deNumero(linha.vlUltPCompra);
  const fatorIcmsSt = deNumero(cenario.fatorIcmsSt);
  const pisCofinsAtivo = cenario.pisCofinsAtivo ? UM : NADA;

  // D12: "S" = Simples; "N" = Regime Regular; o resto (nulo) = Regime Regular com aviso.
  const simples = e.simplesNacional === "S";
  const regimeNaoInformado = e.simplesNacional !== "S" && e.simplesNacional !== "N";

  const cst = (e.cst !== null && CST_IBS_CBS[e.cst]) || CST_PADRAO;

  // (M) Rateio: bonificada ÷ (comprada + bonificada); zero sem quantidades.
  const rateio = comQuantidade ? dividido(bonificada, quantidade) : NADA;
  // (N) Preço médio: preço × comprada ÷ (comprada + bonificada); sem quantidades, o preço.
  const precoMedio = comQuantidade ? dividido(vezes(preco, comprada), quantidade) : preco;
  // D16: fator de crédito da bonificação — 1 se gera crédito (ou sem quantidades); senão
  // comprada ÷ (comprada + bonificada).
  const fatorBonificacao = campos.bonifGeraCredito || !comQuantidade ? UM : dividido(comprada, quantidade);

  // (R) Crédito de ICMS: o valor de hoje (D15) × fator ICMS/ST × fator da bonificação; zero no Simples.
  const creditoIcms = simples
    ? NADA
    : vezes(vezes(deNumero(linha.vlIcmsEnt), fatorIcmsSt), fatorBonificacao);
  // Crédito de PIS e COFINS: os valores de hoje (Minhas decisões, item 2) × ativo × fator da bonificação.
  const creditoPisCofins = vezes(
    vezes(mais(deNumero(linha.vlPisEnt), deNumero(linha.vlCofinsEnt)), pisCofinsAtivo),
    fatorBonificacao,
  );

  // (V) Base RTC de entrada: N × (1 + frete%) + IPI − R − PIS/COFINS. O IPI é o da planilha,
  // N × IPI%, quando a base dele é o preço; com o NET digitado (D19, 11/12/2026) é o NET × IPI%,
  // rateado como o preço: comprada ÷ (comprada + bonificada).
  const baseDoIpi =
    linha.baseIpi === undefined
      ? precoMedio
      : comQuantidade
        ? dividido(vezes(deNumero(linha.baseIpi), comprada), quantidade)
        : deNumero(linha.baseIpi);
  const ipiMedio = vezes(baseDoIpi, pct(deNumero(pc.percIpi)));
  const comFrete = vezes(precoMedio, mais(UM, pct(deNumero(pc.percFreteFob))));
  const baseEntrada = menos(menos(mais(comFrete, ipiMedio), creditoIcms), creditoPisCofins);

  // A base do crédito de CBS e IBS: a nota do fornecedor, sem o ST e o IPI e sem o ICMS, o PIS e a COFINS dela.
  // É a mesma conta do `calcular`, só que sobre o NET, e com o ICMS que o fornecedor DESTACA: quando a linha não
  // tem crédito de ICMS (produto com ST), ele é a alíquota externa do ST. Só as compradas contam: a bonificação não
  // tem CBS nem IBS na nota (D16), mesmo quando gera crédito de ICMS. O frete FOB fica, com o documento próprio dele.
  const percIcmsDaNota = linha.percIcmCusto !== 0 || simples ? linha.percIcmCusto : (e.nota?.percIcmsDoSt ?? 0);
  const net = e.nota?.net ?? linha.vlUltPCompra;
  const contaDaNota = calcular(net, { ...pc, percIcmsEnt: percIcmsDaNota, percBaseRedEnt: 0 }, 0);
  const fatorComprada = comQuantidade ? dividido(comprada, quantidade) : UM;
  const netDaNota = vezes(deNumero(net), fatorComprada);
  const icmsDaNota = simples ? NADA : vezes(vezes(deNumero(contaDaNota.vlIcmsEnt), fatorIcmsSt), fatorComprada);
  const pisCofinsDaNota = vezes(
    vezes(mais(deNumero(contaDaNota.vlPisEnt), deNumero(contaDaNota.vlCofinsEnt)), pisCofinsAtivo),
    fatorComprada,
  );
  const freteDaCompra = menos(comFrete, precoMedio);
  const baseCredito = mais(menos(menos(netDaNota, icmsDaNota), pisCofinsDaNota), freteDaCompra);

  // (AI) Índice: 1 − margem − ICMS saída × fator − (PIS + COFINS) × ativo. Sem a CBS: ela vai por fora.
  const tributosSaida = mais(
    vezes(deNumero(pc.percIcmsSaid), fatorIcmsSt),
    vezes(mais(deNumero(pc.perPis), deNumero(pc.perCofins)), pisCofinsAtivo),
  );
  const indice = menos(menos(UM, pct(deNumero(pc.margem))), pct(tributosSaida));

  const semAliquota = {
    efetivaCbs: null,
    efetivaIbs: null,
    efetivaIbsUf: null,
    efetivaIbsMun: null,
    creditoCbs: null,
    creditoIbs: null,
    custoNet: null,
    verba: null,
    custoLiquido: null,
    precoBase: null,
    baseSaida: null,
    cbs: null,
    ibs: null,
    precoNovo: null,
    icmsSobreCbs: false,
    denominador: null,
    margemBase: null,
    ajusteMg: null,
    baseIcms: null,
    icmsSaida: null,
    pisCofinsSaida: null,
    stAjustado: null,
  };
  const inicio = {
    rateio: exibir(rateio),
    precoMedio: exibir(precoMedio),
    creditoIcms: exibir(creditoIcms),
    creditoPisCofins: exibir(creditoPisCofins),
    baseEntrada: exibir(baseEntrada),
    baseCredito: exibir(baseCredito),
    notaDoFornecedor: {
      net: exibir(netDaNota),
      percIcms: simples ? 0 : paraNumero(multiplicar(de(percIcmsDaNota), de(cenario.fatorIcmsSt))),
      icms: exibir(icmsDaNota),
      pisCofins: exibir(pisCofinsDaNota),
      frete: exibir(freteDaCompra),
    },
    baseIpi: exibir(baseDoIpi),
    ipi: exibir(ipiMedio),
    indice: exibir(indice),
  };

  // Combinação sem algum tributo (INCONSISTENCIA_ENTRADA): a reforma não tem como ser calculada.
  const { cbs: tCbs, ibsUf: tIbsUf, ibsMun: tIbsMun } = e.aliquota;
  if (tCbs === null || tIbsUf === null || tIbsMun === null) {
    return { ...inicio, ...semAliquota, regimeNaoInformado, faltaQtdComprada, verbaPassaDoCusto: false, semPrecoPor: null };
  }

  // Efetiva de cada tributo: nominal do cenário × (1 − redução da combinação). IBS = UF + Mun.
  const efetivaCbs = efetiva(cenario.cbs, tCbs);
  const efetivaIbsUf = efetiva(cenario.ibsUf, tIbsUf);
  const efetivaIbsMun = efetiva(cenario.ibsMun, tIbsMun);
  const efetivaIbs = somar(efetivaIbsUf, efetivaIbsMun);
  const aliqCbs = pct(fr(efetivaCbs));
  const aliqIbs = pct(fr(efetivaIbs));

  // (W) e (X) Créditos de CBS e IBS: a base da nota × efetiva, se o CST gera crédito; × % do Simples se "S".
  // Na planilha v3 a base é a (V); mudou em 28/12/2026 (ver `baseCredito`).
  const fatorCredito = !cst.geraCredito ? NADA : simples ? pct(deNumero(e.creditoSimples)) : UM;
  const creditoCbs = vezes(vezes(baseCredito, aliqCbs), fatorCredito);
  const creditoIbs = vezes(vezes(baseCredito, aliqIbs), fatorCredito);

  // (Y) Custo NET: V − W − X.
  const custoNet = menos(menos(baseEntrada, creditoCbs), creditoIbs);

  // (AC) Verba (D13): NET = Y × verba% + fixa; GROSS = N × verba% + fixa. Nunca muda a base de crédito.
  // Desde 30/12/2026 (spec 2026-12-30-simulador-sell-in-e-sell-out) ela tem mais duas partes, o SELL IN e o SELL OUT,
  // SEMPRE sobre o NET (Y), qualquer que seja a base escolhida para a verba %.
  // A base NÃO tem padrão (Gabriel, 01/12/2026): com verba % e sem base escolhida, não há verba
  // nem preço novo — o quadro pede a escolha. A verba fixa, o sell in e o sell out não dependem dela.
  if (faltaBaseDaVerba(campos)) {
    return {
      ...inicio,
      ...semAliquota,
      efetivaCbs: paraNumero(efetivaCbs),
      efetivaIbs: paraNumero(efetivaIbs),
      efetivaIbsUf: paraNumero(efetivaIbsUf),
      efetivaIbsMun: paraNumero(efetivaIbsMun),
      creditoCbs: exibir(creditoCbs),
      creditoIbs: exibir(creditoIbs),
      custoNet: exibir(custoNet),
      regimeNaoInformado,
      faltaQtdComprada,
      verbaPassaDoCusto: false,
      semPrecoPor: "baseVerba",
    };
  }
  const baseDaVerba = campos.baseVerba === "GROSS" ? precoMedio : custoNet;
  const daVerba = vezes(baseDaVerba, pct(deNumero(campos.verbaPct ?? 0)));
  const doSell = vezes(custoNet, pct(mais(deNumero(campos.sellInPct ?? 0), deNumero(campos.sellOutPct ?? 0))));
  const verba = mais(mais(daVerba, doSell), deNumero(campos.verbaFixa ?? 0));

  // (AD) Custo líquido: Y − AC. A VERBA PODE PASSAR DO CUSTO (Gabriel, 04/12/2026): com verba e
  // custo líquido ≤ 0, a conta segue com o piso de R$ 0,01 — sem ele o preço sairia zero ou
  // negativo — e a linha avisa. Sem verba, custo líquido ≤ 0 é falta de custo: sem preço (abaixo).
  const custoLiquidoDaConta = menos(custoNet, verba);
  const verbaPassaDoCusto = custoLiquidoDaConta.n <= 0n && verba.n > 0n;
  const custoLiquido = verbaPassaDoCusto ? PISO_DO_CUSTO_LIQUIDO : custoLiquidoDaConta;

  // Φ (spec 2026-12-17): a CBS efetiva quando a flag vale e há CBS na nota; senão 0, e a conta
  // abaixo vira a de hoje. O IBS não entra na base do ICMS (Flag_IBS = 0 em MG).
  const icmsSobreCbs = e.icmsSobreCbs === true;
  const phi = icmsSobreCbs && cst.tributaSaida ? aliqCbs : NADA;
  const tT = pct(tributosSaida);
  const umMenosT = menos(UM, tT);
  // r = M ÷ (1 − T); D = 1 − r × (1 + T × Φ). Com 1 − T ≤ 0 o índice já é ≤ 0 (sem preço).
  const razao = umMenosT.n > 0n ? dividido(pct(deNumero(pc.margem)), umMenosT) : null;
  const denominador = razao === null ? null : menos(UM, vezes(razao, mais(UM, vezes(tT, phi))));

  // O ST do preço novo: ST × fator ICMS/ST × (1 + Φ) (Consulta SEF/MG nº 020/2026). Não depende do
  // preço: fica à vista mesmo quando não há preço novo (17/12/2026; era "—").
  const stAjustado = vezes(vezes(deNumero(e.st), fatorIcmsSt), mais(UM, phi));

  const meio = {
    ...inicio,
    icmsSobreCbs,
    denominador: denominador === null ? null : exibir(denominador),
    margemBase: null,
    ajusteMg: null,
    baseIcms: null,
    icmsSaida: null,
    pisCofinsSaida: null,
    stAjustado: exibir(stAjustado),
    efetivaCbs: paraNumero(efetivaCbs),
    efetivaIbs: paraNumero(efetivaIbs),
      efetivaIbsUf: paraNumero(efetivaIbsUf),
      efetivaIbsMun: paraNumero(efetivaIbsMun),
    creditoCbs: exibir(creditoCbs),
    creditoIbs: exibir(creditoIbs),
    custoNet: exibir(custoNet),
    verba: exibir(verba),
    custoLiquido: exibir(custoLiquido),
    regimeNaoInformado,
    faltaQtdComprada,
    verbaPassaDoCusto,
  };

  // Índice ≤ 0: o preço base em diante é "—", como o preço de hoje. Custo líquido ≤ 0 SEM verba
  // (sem custo de compra) também. Com verba, o piso acima já deixou o custo líquido positivo.
  if (indice.n <= 0n || denominador === null || denominador.n <= 0n || razao === null || custoLiquido.n <= 0n) {
    return {
      ...meio,
      precoBase: null,
      baseSaida: null,
      cbs: null,
      ibs: null,
      precoNovo: null,
      // Custo líquido ≤ 0 aqui é só SEM verba: falta de custo (04/12/2026).
      semPrecoPor:
        indice.n <= 0n || denominador === null ? "indice" : denominador.n <= 0n ? "indiceMg" : "semCusto",
    };
  }

  // (AK) Base de saída: AD ÷ D. Sem a flag (Φ = 0) é o AJ × (1 − T) de sempre, exato.
  const baseSaida = dividido(custoLiquido, denominador);
  // Margem base (sem o efeito MG) e o ajuste SEF/MG: AD ÷ I − AD e AK − AD ÷ I, I = 1 − r.
  const semEfeitoMg = dividido(custoLiquido, menos(UM, razao));
  const margemBase = menos(semEfeitoMg, custoLiquido);
  const ajusteMg = menos(baseSaida, semEfeitoMg);
  // Base do ICMS = AK × (1 + Φ) ÷ (1 − T); ICMS e PIS/COFINS de saída "por dentro", sobre ela.
  const baseIcms = dividido(vezes(baseSaida, mais(UM, phi)), umMenosT);
  const icmsSaida = vezes(baseIcms, pct(vezes(deNumero(pc.percIcmsSaid), fatorIcmsSt)));
  const pisCofinsSaida = vezes(baseIcms, pct(vezes(mais(deNumero(pc.perPis), deNumero(pc.perCofins)), pisCofinsAtivo)));
  // (AJ) Preço base = o valor do produto (vProd): AK + ICMS + PIS/COFINS. Sem a flag, AD ÷ AI.
  const precoBase = mais(mais(baseSaida, icmsSaida), pisCofinsSaida);

  // (AM) e (AO) CBS e IBS por fora: AK × efetiva, se o CST tributa a saída; 4 casas (07/12/2026).
  const cbs = cst.tributaSaida ? arredondarFracao(vezes(baseSaida, aliqCbs), CASAS_CBS_IBS) : arredondar(ZERO, CASAS_CBS_IBS);
  const ibs = cst.tributaSaida ? arredondarFracao(vezes(baseSaida, aliqIbs), CASAS_CBS_IBS) : arredondar(ZERO, CASAS_CBS_IBS);

  // (AR) Preço novo: AJ (exato) + AM + AO + ST × fator ICMS/ST; 6 casas (era 3 até 01/12/2026).
  const precoNovo = arredondarFracao(
    mais(mais(mais(precoBase, fr(cbs)), fr(ibs)), stAjustado),
    CASAS_DO_CALCULO,
  );

  return {
    ...meio,
    precoBase: exibir(precoBase),
    baseSaida: exibir(baseSaida),
    cbs: paraNumero(cbs),
    ibs: paraNumero(ibs),
    precoNovo: paraNumero(precoNovo),
    margemBase: exibir(margemBase),
    ajusteMg: exibir(ajusteMg),
    baseIcms: exibir(baseIcms),
    icmsSaida: exibir(icmsSaida),
    pisCofinsSaida: exibir(pisCofinsSaida),
    stAjustado: exibir(stAjustado),
    semPrecoPor: null,
  };
}

/**
 * (AT) e (AU) A diferença do preço novo contra o `prFinal` da linha (o preço de hoje, já com as
 * edições): em R$ e em %, 6 casas cada (CASAS_DO_CALCULO). Nulas quando falta um dos dois, ou quando o `prFinal` é
 * zero (o % não existe).
 */
export function diferencas(
  precoNovo: number | null,
  prFinal: number | null,
): { reais: number | null; pct: number | null } {
  if (precoNovo === null || prFinal === null || prFinal === 0) return { reais: null, pct: null };
  const diferenca = subtrair(de(precoNovo), de(prFinal));
  return {
    reais: paraNumero(arredondar(diferenca, CASAS_DO_CALCULO)),
    pct: paraNumero(dividirArredondando(multiplicar(diferenca, de(100)), de(prFinal), CASAS_DO_CALCULO)),
  };
}

/**
 * O preço NET ANTES da reforma (Gabriel, 01/12/2026: NET sem tributos, GROSS com todos): o preço
 * futuro do SQL v2 sem o ICMS, o PIS, a COFINS e a CBS de saída — ou seja, custo + margem.
 * `custoCalc × (1 − tributos de saída) ÷ índice`, com o índice CRU, como o `PR_FUTURO`; 6 casas (CASAS_DO_CALCULO).
 * Nulo quando o índice é ≤ 0 (o preço de hoje também não existe). O GROSS antes é o `prFinal`.
 *
 * Depois da reforma, o NET é a base de saída (`ResultadoReforma.baseSaida`): custo líquido +
 * margem; o GROSS é o `precoNovo`.
 */
export function netAntesDaReforma(linha: LinhaCalculada, pc: PercentuaisDaLinha): number | null {
  const v = (x: number | null) => de(x ?? 0);
  const tributos = somar(somar(somar(v(pc.percIcmsSaid), v(pc.perPis)), v(pc.perCofins)), v(pc.percCbs));
  const indice = subtrair(de(1), porCento(somar(v(pc.margem), tributos)));
  if (indice.m <= 0n) return null;
  const semTributos = multiplicar(v(linha.custoCalc), subtrair(de(1), porCento(tributos)));
  return paraNumero(dividirArredondando(semTributos, indice, CASAS_DO_CALCULO));
}
