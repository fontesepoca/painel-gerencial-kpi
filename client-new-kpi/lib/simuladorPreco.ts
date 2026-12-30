import {
  type Decimal,
  ZERO,
  absoluto,
  arredondar,
  de,
  dividirArredondando,
  ehZero,
  multiplicar,
  paraNumero,
  porCento,
  somar,
  subtrair,
} from "@/lib/decimalExato";
import { compraDaLinha } from "@/lib/stEntrada";
import type {
  AjusteDaLinha,
  CamposDaReforma,
  CampoPercentual,
  ProdutoNovo,
  ProdutoSimulado,
} from "@/types/simulador-preco";

/**
 * O recálculo do simulador de preço: as contas do SQL **v2**, refeitas na tela com o preço de
 * compra que a pessoa digita (decisão D1 da spec).
 *
 * <b>É a tradução do SQL, coluna por coluna.</b> Cada conta abaixo leva o nome da coluna de
 * `docs/rotinas/simulador-preco/referencia/sql-v2.sql` de onde saiu, e é feita com os MESMOS
 * `ROUND` nos mesmos pontos. Na v1 o custo somava valores já arredondados; na v2 o custo, a base e
 * o valor da CBS são UMA conta crua com um `ROUND` só — e a `sp8` tem um caso (P = 10,001) que
 * distingue as duas formas. Uma v3 do SQL reescreve este arquivo, e a `sp8` prova que ficou igual.
 *
 * <b>Os percentuais NÃO são recalculados</b>: vêm do banco, já resolvidos pelo SQL (o IPI que
 * só vale para indústria, o PIS/COFINS da exceção, o frete por fornecedor). Daqui para baixo só
 * muda o preço.
 *
 * <b>Conta em decimal exato</b> (`lib/decimalExato.ts`), nunca em `number`: o ponto flutuante
 * erra a terceira casa em algumas linhas, e o critério é bater com o SQL ao milésimo.
 */

/** Os percentuais da linha que entram na conta — tudo que não é o preço. */
export type PercentuaisDaLinha = Record<CampoPercentual, number | null>;

/**
 * Os percentuais editáveis no quadro, na ordem em que aparecem (D21) — entrada, CBS, saída.
 * `info` é o que aparece embaixo do rótulo, quando o nome sozinho engana.
 */
export const CAMPOS_PERCENTUAIS: ReadonlyArray<{ campo: CampoPercentual; rotulo: string; info?: string }> = [
  { campo: "percIpi", rotulo: "IPI", info: "Já resolvido pelo SQL: só vale para indústria." },
  { campo: "percIcmsEnt", rotulo: "ICMS de entrada" },
  { campo: "percBaseRedEnt", rotulo: "Redução de base do ICMS", info: "0 = sem redução." },
  { campo: "perPis", rotulo: "PIS", info: "Vale na entrada e na saída, como no SQL." },
  { campo: "perCofins", rotulo: "COFINS", info: "Vale na entrada e na saída, como no SQL." },
  { campo: "percFreteFob", rotulo: "Frete FOB" },
  { campo: "percCbs", rotulo: "CBS" },
  { campo: "margem", rotulo: "Margem" },
  { campo: "percIcmsSaid", rotulo: "ICMS de saída" },
];

/**
 * As casas de cada valor calculado (Gabriel, 01/12/2026): o Winthor calcula com 6; o SQL de
 * referência arredondava em 3 e passou a arredondar em 6 (sp5, adaptação A10). A tela MOSTRA 4.
 */
export const CASAS_DO_CALCULO = 6;

/** O resultado da conta, nos mesmos nomes das colunas calculadas da tela. */
export interface LinhaCalculada {
  vlUltPCompra: number;
  vlIpi: number;
  vlSt: number;
  percIcmCusto: number;
  vlIcmsEnt: number;
  vlPisEnt: number;
  vlCofinsEnt: number;
  vlFreteFobEnt: number;
  custoAntesCbs: number;
  baseCbs: number;
  vlCbs: number;
  custoCalc: number;
  indice: number;
  /** Nulo quando o índice é zero — o `NULLIF(…, 0)` do SQL. */
  prFuturo: number | null;
  /** `PRECOFINAL` (v2): o preço futuro mais o ST, num `ROUND` só. Nulo junto com o preço futuro. */
  prFinal: number | null;
  /**
   * A base do IPI quando não é o preço: o NET digitado (D19). Ausente no caso comum, em que o IPI é
   * sobre o `vlUltPCompra`. A conta da Reforma (`calcularReforma`) usa a mesma base.
   */
  baseIpi?: number;
}

/** O `NVL(x, 0)` do SQL, já convertido para decimal. */
const nvl0 = (valor: number | null | undefined): Decimal =>
  valor === null || valor === undefined ? ZERO : de(valor);

/** Os percentuais de uma linha como o SQL os devolveu. */
export function percentuaisDe(p: ProdutoSimulado): PercentuaisDaLinha {
  return {
    percIpi: p.percIpi,
    percIcmsEnt: p.percIcmsEnt,
    percBaseRedEnt: p.percBaseRedEnt,
    perPis: p.perPisEnt,
    perCofins: p.perCofinsEnt,
    percFreteFob: p.percFreteFobEnt,
    percCbs: p.percCbs,
    margem: p.margem,
    percIcmsSaid: p.percIcmsSaid,
  };
}

/**
 * Refaz as contas do SQL v2 para um preço de compra.
 *
 * @param preco o preço de compra — o `NVL(:PCOMPRA, NVL(VLULTPCOMPRA, 0))` já resolvido.
 * @param st o `VLST` em R$ — o da tabela de preço (`NVL(TP.VLST, 0)`) ou o digitado no quadro.
 *   Ele NÃO depende do preço de compra, e na v2 só entra no preço final.
 */
/**
 * `baseIpi` (D19, spec 2026-12-11): a base do IPI quando ela não é o preço. No NET digitado, o IPI é
 * sobre o NET, sem o ST (sp50 bloco 6: 12 de 12 itens da 9815 a 5,0000% do PRNET). Sem ele, o IPI é
 * sobre o preço, como sempre (o custo da última compra, com ST: sp48, sp50 7b).
 */
export function calcular(preco: number, pc: PercentuaisDaLinha, st: number, baseIpi?: number): LinhaCalculada {
  const P = de(preco);
  const ST = de(st);

  const percIpi = nvl0(pc.percIpi);
  const icmsEnt = nvl0(pc.percIcmsEnt);
  const baseRed = nvl0(pc.percBaseRedEnt);

  // PERCICM_CUSTO: DECODE(NVL(PERC_BASE_RED,0), 0, PERCICMS_ENT, PERCICMS_ENT * PERC_BASE_RED / 100)
  // — SEM ROUND no SQL, então sem arredondar aqui.
  const percIcmCusto = ehZero(baseRed) ? icmsEnt : porCento(multiplicar(icmsEnt, baseRed));

  // As parcelas CRUAS. As colunas de valor arredondam cada uma; o custo e a base da CBS usam as
  // cruas, como o SQL v2, que repete as expressões dentro de um ROUND só.
  const ipiCru = porCento(multiplicar(baseIpi === undefined ? P : de(baseIpi), percIpi));
  const icmsCru = porCento(multiplicar(P, percIcmCusto));
  const baseSemIcms = subtrair(P, icmsCru);
  const pisCru = porCento(multiplicar(baseSemIcms, absoluto(nvl0(pc.perPis))));
  const cofinsCru = porCento(multiplicar(baseSemIcms, absoluto(nvl0(pc.perCofins))));
  const freteCru = porCento(multiplicar(P, nvl0(pc.percFreteFob)));

  // VLIPI, VLICMS, VLPIS, VLCOFINS, VLFRETEFOB: cada um com o seu ROUND(…, 6) desde 01/12/2026 (era 3).
  const vlIpi = arredondar(ipiCru, CASAS_DO_CALCULO);
  const vlIcms = arredondar(icmsCru, CASAS_DO_CALCULO);
  const vlPis = arredondar(pisCru, CASAS_DO_CALCULO);
  const vlCofins = arredondar(cofinsCru, CASAS_DO_CALCULO);
  const vlFrete = arredondar(freteCru, CASAS_DO_CALCULO);

  // CUSTO_ANTES_CBS: ROUND(P + IPI − ICMS − PIS − COFINS + FRETE, 6) sobre as CRUAS. O ST não
  // entra (na v2 ele vai só para o preço final).
  const custoAntesCbs = arredondar(
    somar(subtrair(subtrair(subtrair(somar(P, ipiCru), icmsCru), pisCru), cofinsCru), freteCru),
    CASAS_DO_CALCULO,
  );

  // BASE_CBS: ROUND(P − ICMS − IPI, 6), crus. VLCBS: ROUND((P − ICMS − IPI) · CBS / 100, 6).
  const semBase = subtrair(subtrair(P, icmsCru), ipiCru);
  const baseCbs = arredondar(semBase, CASAS_DO_CALCULO);
  const vlCbs = arredondar(porCento(multiplicar(semBase, nvl0(pc.percCbs))), CASAS_DO_CALCULO);

  // CUSTO_CALC: ROUND(CUSTO_ANTES_CBS − VLCBS, 6), com as duas colunas JÁ arredondadas.
  const diferenca = subtrair(custoAntesCbs, vlCbs);
  const custoCalc = arredondar(diferenca, CASAS_DO_CALCULO);
  // 1 − (MARGEM + ICMS saída + PIS + COFINS + CBS) / 100. PIS e COFINS SEM o ABS aqui — o SQL
  // só aplica ABS no valor de entrada.
  const somaSaida = somar(
    somar(somar(somar(nvl0(pc.margem), nvl0(pc.percIcmsSaid)), nvl0(pc.perPis)), nvl0(pc.perCofins)),
    nvl0(pc.percCbs),
  );
  const indiceCru = subtrair(de(1), porCento(somaSaida));
  const indice = arredondar(indiceCru, 6);

  // PR_FUTURO: ROUND((CUSTO_ANTES_CBS − VLCBS) / NULLIF(índice NÃO arredondado, 0), 6).
  // PRECOFINAL: ROUND((CUSTO_ANTES_CBS − VLCBS) / NULLIF(…) + VLST, 6) — o ST somado ANTES do
  // ROUND, à divisão crua: (diferença + ST · índice) / índice, exato.
  const prFuturo = ehZero(indiceCru) ? null : paraNumero(dividirArredondando(diferenca, indiceCru, CASAS_DO_CALCULO));
  const prFinal = ehZero(indiceCru)
    ? null
    : paraNumero(dividirArredondando(somar(diferenca, multiplicar(ST, indiceCru)), indiceCru, CASAS_DO_CALCULO));

  return {
    vlUltPCompra: paraNumero(P),
    vlIpi: paraNumero(vlIpi),
    vlSt: paraNumero(ST),
    percIcmCusto: paraNumero(percIcmCusto),
    vlIcmsEnt: paraNumero(vlIcms),
    vlPisEnt: paraNumero(vlPis),
    vlCofinsEnt: paraNumero(vlCofins),
    vlFreteFobEnt: paraNumero(vlFrete),
    custoAntesCbs: paraNumero(custoAntesCbs),
    baseCbs: paraNumero(baseCbs),
    vlCbs: paraNumero(vlCbs),
    custoCalc: paraNumero(custoCalc),
    indice: paraNumero(indice),
    prFuturo,
    prFinal,
    ...(baseIpi === undefined ? {} : { baseIpi }),
  };
}

/** A margem e os tributos de saída em R$ (nulos quando não há preço futuro). */
export interface ValoresDaSaida {
  margem: number | null;
  icms: number | null;
  pis: number | null;
  cofins: number | null;
}

/**
 * Os valores em R$ da Saída na grade (Gabriel, 01/12/2026). Os tributos de saída são "por dentro":
 * cada parcela é o preço futuro (o CMV, sem o ST) × a alíquota ÷ 100, com 6 casas (CASAS_DO_CALCULO, 01/12/2026). PIS e COFINS
 * mantêm o sinal, como no índice. Só exibição: não é coluna do SQL, a `sp8` não confere. Teste: sp25.
 */
export function valoresDaSaida(prFuturo: number | null, pc: PercentuaisDaLinha): ValoresDaSaida {
  if (prFuturo === null) return { margem: null, icms: null, pis: null, cofins: null };
  const preco = de(prFuturo);
  const parcela = (pct: number | null | undefined) =>
    paraNumero(arredondar(porCento(multiplicar(preco, nvl0(pct))), CASAS_DO_CALCULO));
  return {
    margem: parcela(pc.margem),
    icms: parcela(pc.percIcmsSaid),
    pis: parcela(pc.perPis),
    cofins: parcela(pc.perCofins),
  };
}

/** As colunas que {@link calcular} produz — é o que a `sp8` confere contra o SQL. */
export const COLUNAS_CALCULADAS = [
  "vlUltPCompra",
  "vlIpi",
  "vlSt",
  "percIcmCusto",
  "vlIcmsEnt",
  "vlPisEnt",
  "vlCofinsEnt",
  "vlFreteFobEnt",
  "custoAntesCbs",
  "baseCbs",
  "vlCbs",
  "custoCalc",
  "indice",
  "prFuturo",
  "prFinal",
] as const satisfies ReadonlyArray<keyof LinhaCalculada & keyof ProdutoSimulado>;

/**
 * Os percentuais que valem numa linha: os do SQL, com os que a pessoa trocou no quadro por cima.
 * Menos a % CBS (Gabriel, 14/12/2026): CBS e IBS não se alteram no quadro do produto, só em
 * Parâmetros; uma % CBS digitada antes, numa simulação salva, é ignorada e vale a do SQL. sp64.
 */
export function percentuaisEfetivos(p: ProdutoSimulado, ajuste: AjusteDaLinha | undefined): PercentuaisDaLinha {
  const { percCbs: _ignorada, ...trocados } = ajuste?.percentuais ?? {};
  return { ...percentuaisDe(p), ...trocados };
}

/**
 * O custo que vale na conta do preço de uma linha: o do SQL; o digitado antigo (custo com ST); ou,
 * com o NET digitado, NET + ST de entrada (spec 2026-12-10). Quem decide é {@link compraDaLinha}.
 */
export function precoEfetivo(p: ProdutoSimulado, ajuste: AjusteDaLinha | undefined): number {
  return compraDaLinha(p, ajuste).custo;
}

/**
 * O ajuste não guarda nada: sem preço, sem percentual e sem ST. É quando a linha volta ao SQL e o
 * ajuste é apagado do armazenamento. Revisão final de 23/11/2026: a página olhava só preço e
 * percentuais, e apagava sem aviso o ajuste que só tinha ST (decisão V2).
 */
export function ajusteVazio(ajuste: AjusteDaLinha | undefined): boolean {
  return (
    ajuste === undefined ||
    (ajuste.preco === undefined &&
      ajuste.percentuais === undefined &&
      ajuste.st === undefined &&
      reformaPadrao(ajuste.reforma))
  );
}

/**
 * Os campos da Reforma estão todos no padrão (ou ausentes)? Padrão: quantidades 0, bonificação
 * NÃO gera crédito e verba 0 (com o sell in e o sell out). A base da verba (D13) não tem padrão desde 01/12/2026 (Gabriel):
 * com verba % 0 ela não importa e não conta; com verba % > 0 a verba já tira do padrão. Uma
 * `reforma` só com padrões NÃO é simulação — e o `ajusteVazio` a limpa do armazenamento.
 */
export function reformaPadrao(r: CamposDaReforma | undefined): boolean {
  return (
    r === undefined ||
    ((r.qtdComprada ?? 0) === 0 &&
      (r.qtdBonificada ?? 0) === 0 &&
      (r.bonifGeraCredito ?? false) === false &&
      (r.verbaPct ?? 0) === 0 &&
      (r.sellInPct ?? 0) === 0 &&
      (r.sellOutPct ?? 0) === 0 &&
      (r.verbaFixa ?? 0) === 0)
  );
}

/** A chave de uma combinação fiscal na resposta das alíquotas (NCM, CST e classe tributária). */
export function chaveRtc(ncm: string, cst: string, cClassTrib: string): string {
  return `${ncm}|${cst}|${cClassTrib}`;
}

/** Resposta boa das alíquotas fica fresca 1 h; `disponivel: false` (ou sem dado) fica velha na hora. */
export function staleTimeDasAliquotas(resposta: { disponivel: boolean } | undefined): number {
  return resposta?.disponivel === true ? 60 * 60 * 1000 : 0;
}

/**
 * O erro é o HTTP 400 da NOSSA rota (ex.: filial sem código IBGE único): validação nossa, não a
 * calculadora fora do ar. Pelo formato (`status`), e não por `instanceof ApiError`, para esta
 * função continuar sem React e testável no Node (o `ApiError` usa propriedade no construtor).
 */
function erroDeValidacao(erro: unknown): boolean {
  return erro instanceof Error && (erro as { status?: unknown }).status === 400;
}

/**
 * O estado que a tela vê, a partir da resposta e do erro do React Query: erro vira
 * `disponivel: false` com a mensagem dele; resposta indisponível leva a mensagem da API.
 * `validacao` = a mensagem é da nossa validação (HTTP 400): a faixa mostra só ela, sem a frase
 * de "calculadora indisponível".
 */
export function estadoDasAliquotas(
  resposta: { disponivel: boolean; mensagem: string | null } | undefined,
  erro: unknown,
): { disponivel: boolean; mensagem: string | null; validacao: boolean } {
  if (erro) {
    return {
      disponivel: false,
      mensagem: erro instanceof Error && erro.message ? erro.message : "Não foi possível consultar as alíquotas.",
      validacao: erroDeValidacao(erro),
    };
  }
  return { disponivel: resposta?.disponivel ?? false, mensagem: resposta?.mensagem ?? null, validacao: false };
}

/**
 * O `retry` da consulta das alíquotas: o 400 da nossa validação não muda tentando de novo; o
 * resto (rede, 5xx) tenta uma vez mais.
 */
export function deveTentarDeNovoAliquotas(tentativas: number, erro: unknown): boolean {
  return !erroDeValidacao(erro) && tentativas < 1;
}

/** O máximo de combinações por pedido: uma página do simulador (100 linhas). */
export const MAX_COMBINACOES_RTC = 100;

/** Só dígitos com 1 caractere ou mais: o que o TO_CHAR de um NUMBER entrega. */
const SO_DIGITOS = /^\d+$/;

/** Completa com zeros à esquerda o que é só dígitos; o resto vai como veio (a API diz o erro). */
function completarComZeros(texto: string | null | undefined, tamanho: number): string {
  const t = texto?.trim() ?? "";
  return SO_DIGITOS.test(t) ? t.padStart(tamanho, "0") : t;
}

/**
 * A combinação fiscal de um produto, no formato que a calculadora espera — a ÚNICA normalização
 * do NCM, CST e classe, usada pelo pedido ({@link combinacoesRtc}) e pela chave do produto
 * (`chaveRtcDoProduto`). Tem de ser a mesma nos dois: a API devolve o que recebe, e é pela chave
 * que o item da resposta encontra a linha.
 *
 * - NCM: só os dígitos (`"3305.10.00"` → `"33051000"`).
 * - CST: só dígitos → zeros à esquerda até 3 (`"0"` → `"000"`, do TO_CHAR de um NUMBER).
 * - Classe: só dígitos → zeros à esquerda até 6 (`"1"` → `"000001"`).
 *
 * Nula se algum ficar vazio (NCM sem nenhum dígito conta como vazio): nem vai à calculadora.
 * A API NÃO normaliza: o que sobrar fora do formato volta com o erro de formato dela.
 */
export function combinacaoRtcDoProduto(
  p: Pick<ProdutoSimulado, "ncm" | "cst" | "cClassTrib">,
): { ncm: string; cst: string; cClassTrib: string } | null {
  const ncm = (p.ncm ?? "").replace(/\D/g, "");
  const cst = completarComZeros(p.cst, 3);
  const cClassTrib = completarComZeros(p.cClassTrib, 6);
  if (ncm === "" || cst === "" || cClassTrib === "") return null;
  return { ncm, cst, cClassTrib };
}

/**
 * As combinações distintas (NCM, CST, classe) das linhas, normalizadas por
 * {@link combinacaoRtcDoProduto}, ordenadas (queryKey estável) e sem as que têm algum campo
 * vazio. Passando de {@link MAX_COMBINACOES_RTC}, fica com as primeiras na ordem e `cortou` avisa.
 */
export function combinacoesRtc(
  linhas: ReadonlyArray<Pick<ProdutoSimulado, "ncm" | "cst" | "cClassTrib">>,
): { combinacoes: Array<{ ncm: string; cst: string; cClassTrib: string }>; cortou: boolean } {
  const distintas = new Map<string, { ncm: string; cst: string; cClassTrib: string }>();
  for (const l of linhas) {
    const c = combinacaoRtcDoProduto(l);
    if (c === null) continue;
    distintas.set(chaveRtc(c.ncm, c.cst, c.cClassTrib), c);
  }
  const ordenadas = [...distintas.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([, v]) => v);
  return { combinacoes: ordenadas.slice(0, MAX_COMBINACOES_RTC), cortou: ordenadas.length > MAX_COMBINACOES_RTC };
}

/**
 * TODAS as combinações distintas das linhas, em lotes de {@link MAX_COMBINACOES_RTC} (o máximo por
 * pedido à calculadora): o Relatório Pré-Compra leva todas as páginas da consulta, e não pode cortar
 * como a página da grade. Mesma normalização e mesma ordem de {@link combinacoesRtc}.
 */
export function lotesDeCombinacoesRtc(
  linhas: ReadonlyArray<Pick<ProdutoSimulado, "ncm" | "cst" | "cClassTrib">>,
): Array<Array<{ ncm: string; cst: string; cClassTrib: string }>> {
  const distintas = new Map<string, { ncm: string; cst: string; cClassTrib: string }>();
  for (const l of linhas) {
    const c = combinacaoRtcDoProduto(l);
    if (c === null) continue;
    distintas.set(chaveRtc(c.ncm, c.cst, c.cClassTrib), c);
  }
  const ordenadas = [...distintas.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([, v]) => v);
  const lotes: Array<Array<{ ncm: string; cst: string; cClassTrib: string }>> = [];
  for (let i = 0; i < ordenadas.length; i += MAX_COMBINACOES_RTC) lotes.push(ordenadas.slice(i, i + MAX_COMBINACOES_RTC));
  return lotes;
}

/**
 * O ST que vale numa linha: o digitado no quadro, se houver; senão, o `VLST` do SQL (zero quando
 * nulo, como o `NVL` da v2). Simulação salva antes da v2 não tem `st`, e cai no do SQL.
 */
/**
 * A linha calculada com as edições: a mesma chamada para a grade e o carrinho. No NET digitado, o IPI
 * é sobre o NET (D19).
 */
export function linhaCalculada(p: ProdutoSimulado, ajuste: AjusteDaLinha | undefined): LinhaCalculada {
  const compra = compraDaLinha(p, ajuste);
  return calcular(compra.custo, percentuaisEfetivos(p, ajuste), stEfetivo(p, ajuste), compra.netDigitado ? compra.net : undefined);
}

export function stEfetivo(p: ProdutoSimulado, ajuste: AjusteDaLinha | undefined): number {
  return ajuste?.st ?? p.vlSt ?? 0;
}

/**
 * A linha está simulada — o preço (ou o NET) digitado difere do SQL, algum percentual foi trocado, o ST
 * digitado difere do ST do SQL, ou algum campo da Reforma saiu do padrão.
 */
export function linhaSimulada(p: ProdutoSimulado, ajuste: AjusteDaLinha | undefined): boolean {
  if (!ajuste) return false;
  const percentuais = Object.keys(ajuste.percentuais ?? {}).length > 0;
  const compra = compraDaLinha(p, ajuste);
  // NET digitado: simula se difere do NET calculado do SQL; o digitado antigo, se difere do custo.
  const preco = compra.netDigitado
    ? compra.net !== compraDaLinha(p, undefined).net
    : compra.custo !== (p.vlUltPCompra ?? 0);
  const st = ajuste.st !== undefined && ajuste.st !== (p.vlSt ?? 0);
  return percentuais || preco || st || !reformaPadrao(ajuste.reforma);
}

/**
 * Um produto novo na forma de uma linha da tabela, para a seção "Produtos novos simulados"
 * usar as mesmas colunas (D26). O que o SQL traria do cadastro fica vazio; o resto é a conta.
 */
export function linhaDeProdutoNovo(n: ProdutoNovo): ProdutoSimulado {
  const r = calcular(n.preco, n.percentuais, n.st ?? 0);
  return {
    codFilial: n.codFilial ?? null,
    codProd: 0,
    // Não vem do Oracle: a chave do produto novo é o próprio id, nunca `chaveDaLinha`.
    ocorrencia: 1,
    codFornec: null,
    fornecedor: null,
    cClassTrib: null,
    cst: null,
    classeComissao: null,
    simplesNacional: null,
    // Produto novo fica fora dos totais da negociação, como do resto da Reforma.
    codFornecPrinc: null,
    // Produto novo não tem estoque (Gabriel, 01/12/2026): as células ficam em branco.
    qtEstGer: null,
    qtReserv: null,
    qtBloqueada: null,
    estoqueDisponivel: null,
    qtVendMes: null,
    qtVendMes1: null,
    qtVendMes2: null,
    qtVendMes3: null,
    diasUteisPassados: null,
    diasUteisMes: null,
    diasUteisGiro: null,
    foraDeLinha: null,
    motivoForaDeLinha: null,
    // Produto novo não tem custo médio (18/12/2026): a célula fica vazia.
    custoMedioWinthor: null,
    custoMedioTresEntradas: null,
    entradasCustoMedio: 0,
    // Nem unidades por caixa (23/12/2026): elas vêm do cadastro.
    qtUnitCx: null,
    // Nem palete (28/12/2026): é do cadastro da filial.
    qtTotPal: null,
    lastroPal: null,
    alturaPal: null,
    // Nem preço revista e oferta (23/12/2026): são da tabela de preço e das ofertas do produto.
    precoRevista: null,
    precoOferta: null,
    // Nem próximo vencimento (28/12/2026): produto novo não tem estoque.
    proxVencimento: null,
    descricao: n.descricao,
    classeVenda: null,
    ncm: null,
    codigoTributacao: null,
    descricaoTributacao: null,
    tipoImposto: null,
    percIpi: n.percentuais.percIpi,
    percSt: 0,
    // Sem última entrada: sem ST de entrada.
    percIva: null,
    percAliqInt: null,
    percAliqExt: null,
    percIcmsEnt: n.percentuais.percIcmsEnt,
    percBaseRedEnt: n.percentuais.percBaseRedEnt,
    perPisEnt: n.percentuais.perPis,
    perCofinsEnt: n.percentuais.perCofins,
    percFreteFobEnt: n.percentuais.percFreteFob,
    percCbs: n.percentuais.percCbs,
    margem: n.percentuais.margem,
    percIcmsSaid: n.percentuais.percIcmsSaid,
    perPisSaid: n.percentuais.perPis,
    perCofinsSaid: n.percentuais.perCofins,
    ...r,
  };
}

/**
 * Lê um percentual digitado. Como {@link lerPreco}, mas aceita negativo: há PIS e COFINS
 * negativos no cadastro, e é por isso que o SQL aplica `ABS` no valor de entrada.
 */
export function lerPercentual(texto: string): number | null {
  const limpo = texto.replace(/%|\s/g, "");
  if (limpo === "") return null;
  const negativo = limpo.startsWith("-");
  const valor = lerPreco(negativo ? limpo.slice(1) : limpo);
  if (valor === null || Number.isNaN(valor)) return Number.NaN;
  return negativo ? -valor : valor;
}

/**
 * Lê o que a pessoa digitou no campo de preço, no jeito brasileiro.
 *
 * Aceita `12,5`, `12.5`, `1.234,56` e `R$ 1.234,56`. Devolve `null` para vazio (volta ao preço
 * do SQL) e `NaN` para o que não é um preço — a tela avisa em vez de calcular com lixo.
 * Negativo é `NaN`: preço de compra negativo não é simulação, é digitação errada.
 */
export function lerPreco(texto: string): number | null {
  const limpo = texto.replace(/R\$|\s/g, "");
  if (limpo === "") return null;

  // Com vírgula, o ponto é separador de milhar; sem vírgula, o ponto é a casa decimal.
  const normal = limpo.includes(",") ? limpo.replace(/\./g, "").replace(",", ".") : limpo;
  if (!/^\d+(\.\d+)?$/.test(normal)) return Number.NaN;
  return Number(normal);
}
