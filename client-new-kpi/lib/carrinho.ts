import { dicaDaCaixa, fechaCaixa } from "@/lib/caixasNegociadas";
import { ZERO, de, dividirArredondando, multiplicar, paraNumero, porCento, somar, subtrair, type Decimal } from "@/lib/decimalExato";
import type { ReformaDaLinha } from "@/lib/reformaDaLinha";
import { percentuaisDaVerbaEmTexto } from "@/lib/verbaTotal";
import type { CompraDaLinha } from "@/lib/stEntrada";
import type { LinhaCalculada, PercentuaisDaLinha } from "@/lib/simuladorPreco";
import type { AjusteDaLinha, CamposDaReforma, ParametrosDoCenario, PercentualTrocavel, ProdutoSimulado } from "@/types/simulador-preco";

/**
 * O CARRINHO DA PRÉ-COMPRA (spec 2026-12-03-pre-compra-carrinho-e-termo; Gabriel, 03/12/2026: "o
 * simulador passará… para um emissor Pré compra"). Sem React: a página, o quadro, a tela do
 * carrinho e o termo chamam as mesmas funções, conferidas pela sp34.
 *
 * <b>O item é CONGELADO</b> no momento em que entra: guarda os números que a tela mostrava, já
 * calculados. Mudar a simulação depois não mexe nele; para mudar, o comprador adiciona de novo e o
 * item novo substitui o antigo (mesma chave). O termo não recalcula nada.
 *
 * <b>Duas quantidades.</b> Custo, ST e IPI são por unidade COMPRADA (o que vem na NF-e). Custo NET,
 * verba e créditos são por unidade MÉDIA — o `precoReforma` rateia o preço pela comprada +
 * bonificada —, e por isso multiplicam (comprada + bonificada).
 *
 * Guardado no Local Storage por enquanto (Gabriel: "posteriormente… no banco"); ver `useCarrinho`.
 */

/**
 * O que o comprador DIGITOU nos impostos da linha (spec 2026-12-29, T2): os percentuais trocados e o ST de saída. O
 * que não está aqui veio do sistema, e a alteração do pré-pedido o recalcula com o cadastro de hoje.
 */
export interface EscolhasDoItem {
  percentuais?: Partial<Record<PercentualTrocavel, number>>;
  stSaida?: number;
}

/** As escolhas do ajuste da linha. O CBS % fica de fora: ele não entra mais na conta. */
export function escolhasDoAjuste(ajuste: AjusteDaLinha | undefined): EscolhasDoItem {
  const { percCbs: _ignorada, ...percentuais } = ajuste?.percentuais ?? {};
  return {
    ...(Object.keys(percentuais).length > 0 ? { percentuais } : {}),
    ...(ajuste?.st !== undefined ? { stSaida: ajuste.st } : {}),
  };
}

export interface ItemDoCarrinho {
  /** A chave da linha na tela (filial, região e `chaveDaLinha`, com a ocorrência). */
  chave: string;
  codProd: number;
  descricao: string;
  codFilial: string;
  numRegiao: number | null;
  nomeRegiao: string;
  codFornec: number | null;
  fornecedor: string;
  /** `simplesNacional === "S"` na linha: o regime do fornecedor no termo. */
  regimeSimples: boolean;
  /**
   * O cenário da linha, e se a conta usou o ICMS sobre a CBS (spec 2026-12-17). Item de antes da
   * flag não tem o campo: conta como sem. Os `parametros` são os da conta (ausentes no 2026, que os
   * tira da calculadora) e, com o `creditoSimples`, vão ao termo gravado (spec 2026-12-29, T10).
   */
  cenario: { id: string; rotulo: string; icmsSobreCbs?: boolean; parametros?: ParametrosDoCenario; creditoSimples?: number };
  /** ISO: quando entrou no carrinho. */
  adicionadoEm: string;
  qtdComprada: number;
  qtdBonificada: number;
  bonifGeraCredito: boolean;
  /** O custo de compra EFETIVO da linha: o digitado ou o da última compra. */
  custoCompra: number;
  percFreteFob: number;
  verbaPct: number;
  /** O sell in e o sell out em % (spec 2026-12-30-simulador-sell-in-e-sell-out). Ausentes nos itens de antes: zero. */
  sellInPct?: number;
  sellOutPct?: number;
  baseVerba: "NET" | "GROSS" | null;
  verbaFixa: number;
  /** A verba que resultou, em R$ por unidade média (o `verba` da Reforma). */
  verbaUnit: number;
  ncm: string;
  cst: string;
  cClassTrib: string;
  /** O texto da regra da reforma (o mesmo da coluna Situação RFB). */
  situacaoRfb: string;
  percIpi: number;
  /** IPI em R$ por unidade comprada. */
  vlIpi: number;
  /** ICMS de entrada como na NF-e de hoje (sem o fator do cenário). */
  percIcmsEnt: number;
  percBaseRedEnt: number;
  /** ST em R$ por unidade comprada, como na NF-e de hoje (sem o fator do cenário). */
  vlSt: number;
  perPis: number;
  perCofins: number;
  efetivaCbs: number;
  efetivaIbsUf: number;
  efetivaIbsMun: number;
  /** Custo líquido NET em R$ por unidade média. */
  custoNet: number;
  /** Créditos (ICMS + PIS/COFINS + CBS + IBS) em R$ por unidade média. */
  creditoUnit: number;
  /**
   * ICMS, PIS e COFINS da NF-e NO CENÁRIO, em R$ por unidade COMPRADA (04/12/2026, para decompor os
   * impostos do termo) — ver {@link impostosDaNota}. Opcionais: um item que entrou no carrinho antes
   * disto não os tem, e o termo dele mostra só o ST e o IPI ({@link ImpostosDoTermo.semDecomposicao}).
   */
  icmsUnit?: number;
  pisUnit?: number;
  cofinsUnit?: number;
  /**
   * A base da CBS e do IBS na nota do fornecedor, em R$ por unidade COMPRADA (spec
   * 2026-12-28-simulador-base-do-credito-cbs-ibs): sem ST, IPI, ICMS, PIS e COFINS. Opcional: um item de antes de
   * 28/12/2026 não a tem, e o termo dele continua com a base de quando entrou (B7, {@link baseDeQuandoEntrou}).
   */
  baseCreditoUnit?: number;
  /**
   * A verba chegou ao custo ou passou dele quando o item entrou (04/12/2026): o custo líquido foi ao
   * piso de R$ 0,01. O carrinho avisa; o termo, que vai para o fornecedor, não. Opcional: os itens
   * de antes não o têm.
   */
  verbaPassaDoCusto?: boolean;
  /**
   * O ST de ENTRADA e o que vem com ele (spec 2026-12-10-simulador-custo-net-e-st-entrada): o NET sem
   * ST, o ST de entrada em R$ por unidade comprada, e o IVA e as alíquotas da última entrada (PCEST)
   * de onde ele saiu. O `vlSt` acima é o de SAÍDA. Opcionais, como o `icmsUnit`: um item que entrou
   * antes de 10/12/2026 não os tem, e soma 0 de ST de entrada. (`custoSemSt`, e não `custoNet`: esse
   * nome já é o custo líquido da Reforma.)
   */
  custoSemSt?: number;
  vlStEntrada?: number;
  percIva?: number;
  percAliqInt?: number;
  percAliqExt?: number;
  /**
   * O NET foi digitado (spec 2026-12-11): vem de `compraDaLinha(...).netDigitado`, e não do
   * `precoNet` do ajuste — o NET igual ao do SQL é o caminho do SQL. A gravação manda o NET à API só
   * quando é verdadeiro. Opcional: item de antes de 11/12/2026 lê como falso (D18).
   */
  netDigitado?: boolean;
  /**
   * A margem (%) que valia na linha (trava da margem, spec 2026-12-22): vai à API só para ela conferir
   * com a da tabela de preço; não é gravada. Opcional: item de antes de 22/12/2026 não a tem, e a API
   * pede para adicioná-lo de novo a quem não pode reduzir a margem.
   */
  margem?: number;
  /** Ausente no item de antes de 30/12/2026: não dá para saber o que foi digitado. */
  escolhas?: EscolhasDoItem;
}

/** As condições que o comprador escreve, uma vez por termo. Datas `AAAA-MM-DD`. */
export interface CondicoesDoTermo {
  representante: string;
  prazo: string;
  freteEntrega: string;
  validadeInicio: string;
  validadeFim: string;
}

export interface Carrinho {
  versao: 1;
  itens: ItemDoCarrinho[];
  /** Por `chaveDoTermo`. Termo sem entrada usa `condicoesPadrao`. */
  condicoes: Record<string, CondicoesDoTermo>;
}

export const CARRINHO_VAZIO: Carrinho = Object.freeze({ versao: 1, itens: [], condicoes: {} }) as Carrinho;

/**
 * Por que a linha NÃO pode entrar no carrinho; nulo = pode. Precisa de qtd. negociada (sem ela o
 * total e o termo sairiam zerados) e de preço novo calculado (verba % sem base, combinação sem
 * alíquota da calculadora: o quadro fiscal do termo viria vazio). Com a `caixa` (28/12/2026), a quantidade
 * tem de fechá-la: a grade e o quadro a informam. O pré-pedido reaberto não, e a quantidade gravada volta como estava.
 */
export function motivoParaNaoEntrar(campos: CamposDaReforma | undefined, reforma: ReformaDaLinha, caixa?: number): string | null {
  const unidades = campos?.qtdComprada ?? 0;
  if (unidades <= 0) return "Informe a qtd. negociada desta filial.";
  if (caixa !== undefined && !fechaCaixa(unidades, caixa)) return dicaDaCaixa(unidades, caixa);
  if (reforma.caso !== "calculado" || reforma.resultado.precoNovo === null) {
    return "Sem preço novo calculado nesta filial (veja o quadro do produto).";
  }
  return null;
}

export interface EntradaDoItem {
  chave: string;
  produto: Pick<
    ProdutoSimulado,
    | "codFilial" | "codProd" | "descricao" | "ncm" | "cst" | "cClassTrib" | "codFornec" | "fornecedor"
    | "simplesNacional" | "percIpi" | "percIcmsEnt" | "percBaseRedEnt" | "perPisEnt" | "perCofinsEnt"
    | "percFreteFobEnt" | "percIva" | "percAliqInt" | "percAliqExt"
  > & { numRegiao?: number | null };
  /** O NET e o ST de entrada que a linha mostra (`compraDaLinha`, spec 2026-12-10). */
  compra: Pick<CompraDaLinha, "net" | "stEntrada"> & Partial<Pick<CompraDaLinha, "netDigitado">>;
  campos: CamposDaReforma | undefined;
  linha: Pick<LinhaCalculada, "vlUltPCompra" | "vlIpi" | "vlSt" | "vlPisEnt" | "vlCofinsEnt">;
  /**
   * Os percentuais que VALEM na linha (os editados no quadro ou na grade, senão os do SQL): os mesmos
   * que entraram no `calcular` da `linha` — o termo não pode mostrar uma alíquota e um NET de outra
   * (revisão final, I1).
   */
  percentuais: Pick<PercentuaisDaLinha, "percIpi" | "percIcmsEnt" | "percBaseRedEnt" | "perPis" | "perCofins" | "percFreteFob" | "margem">;
  reforma: Extract<ReformaDaLinha, { caso: "calculado" }>;
  cenario: { id: string; rotulo: string };
  numRegiao?: number | null;
  nomeRegiao: string;
  situacaoRfb: string;
  /** O que foi digitado (`escolhasDoAjuste`), e não os percentuais que valem. */
  escolhas: EscolhasDoItem;
  agora: Date;
}

const n0 = (v: number | null | undefined): number => (v === null || v === undefined || Number.isNaN(v) ? 0 : v);

/** O item como a tela o mostra agora. Nulos do SQL viram zero; nada é recalculado. */
export function congelarItem(e: EntradaDoItem): ItemDoCarrinho {
  const { produto: p, campos: c, linha, reforma, percentuais: pc } = e;
  const r = reforma.resultado;
  return {
    chave: e.chave,
    codProd: p.codProd,
    descricao: p.descricao,
    codFilial: (p.codFilial ?? "").trim(),
    numRegiao: e.numRegiao ?? p.numRegiao ?? null,
    nomeRegiao: e.nomeRegiao,
    codFornec: p.codFornec,
    fornecedor: p.fornecedor ?? "",
    regimeSimples: p.simplesNacional === "S",
    // A flag que a conta da linha usou (já resolvida pelo cenário): o termo diz qual foi.
    cenario: {
      ...e.cenario,
      icmsSobreCbs: r.icmsSobreCbs === true,
      ...(e.cenario.id === "2026" ? {} : { parametros: reforma.parametros }),
      creditoSimples: reforma.creditoSimples,
    },
    adicionadoEm: e.agora.toISOString(),
    qtdComprada: n0(c?.qtdComprada),
    qtdBonificada: n0(c?.qtdBonificada),
    bonifGeraCredito: c?.bonifGeraCredito ?? false,
    custoCompra: n0(linha.vlUltPCompra),
    percFreteFob: n0(pc.percFreteFob),
    verbaPct: n0(c?.verbaPct),
    sellInPct: n0(c?.sellInPct),
    sellOutPct: n0(c?.sellOutPct),
    baseVerba: c?.baseVerba ?? null,
    verbaFixa: n0(c?.verbaFixa),
    verbaUnit: n0(r.verba),
    ncm: p.ncm ?? "",
    cst: p.cst ?? "",
    cClassTrib: p.cClassTrib ?? "",
    situacaoRfb: e.situacaoRfb,
    percIpi: n0(pc.percIpi),
    vlIpi: n0(linha.vlIpi),
    percIcmsEnt: n0(pc.percIcmsEnt),
    percBaseRedEnt: n0(pc.percBaseRedEnt),
    vlSt: n0(linha.vlSt),
    perPis: n0(pc.perPis),
    perCofins: n0(pc.perCofins),
    efetivaCbs: n0(r.efetivaCbs),
    // As duas partes como a Reforma calculou NO CENÁRIO (revisão final, I2).
    efetivaIbsUf: n0(r.efetivaIbsUf),
    efetivaIbsMun: n0(r.efetivaIbsMun),
    custoNet: n0(r.custoNet),
    custoSemSt: n0(e.compra.net),
    vlStEntrada: n0(e.compra.stEntrada),
    netDigitado: e.compra.netDigitado ?? false,
    margem: n0(pc.margem),
    percIva: n0(p.percIva),
    percAliqInt: n0(p.percAliqInt),
    percAliqExt: n0(p.percAliqExt),
    ...(r.verbaPassaDoCusto ? { verbaPassaDoCusto: true } : {}),
    creditoUnit: paraNumero(
      [r.creditoIcms, r.creditoPisCofins, r.creditoCbs, r.creditoIbs].reduce<Decimal>((s, v) => somar(s, de(n0(v))), ZERO),
    ),
    ...impostosDaNota({
      creditoIcms: n0(r.creditoIcms),
      creditoPisCofins: n0(r.creditoPisCofins),
      vlPisEnt: n0(linha.vlPisEnt),
      vlCofinsEnt: n0(linha.vlCofinsEnt),
      qtdComprada: n0(c?.qtdComprada),
      qtdBonificada: n0(c?.qtdBonificada),
      bonifGeraCredito: c?.bonifGeraCredito ?? false,
    }),
    baseCreditoUnit: porUnidadeComprada(n0(r.baseCredito), n0(c?.qtdComprada), n0(c?.qtdBonificada)),
    escolhas: e.escolhas,
  };
}

/** De R$ por unidade média (com a bonificação rateada) para R$ por unidade COMPRADA: × total ÷ comprada. */
function porUnidadeComprada(valor: number, qtdComprada: number, qtdBonificada: number): number {
  if (qtdBonificada <= 0 || qtdComprada <= 0) return valor;
  const qc = de(qtdComprada);
  return paraNumero(dividirArredondando(multiplicar(de(valor), somar(qc, de(qtdBonificada))), qc, CASAS));
}

/**
 * O ICMS, o PIS e o COFINS da NF-e, em R$ por unidade COMPRADA, a partir dos créditos da Reforma
 * (sp38). O crédito de cada um já é o valor de hoje × o fator do cenário (ICMS/ST; PIS/COFINS ativo
 * ou não) × o **fator da bonificação** (comprada ÷ total, quando a bonificada não gera crédito —
 * `precoReforma.ts`, D16). Desfazer este último devolve o imposto da nota de uma unidade comprada,
 * no cenário: em 2033 o ICMS é zero, e a decomposição não soma ICMS de hoje com IBS de amanhã.
 * O PIS/COFINS vem num crédito só e se reparte na proporção do PIS e do COFINS de hoje.
 */
export function impostosDaNota(e: {
  creditoIcms: number;
  creditoPisCofins: number;
  vlPisEnt: number;
  vlCofinsEnt: number;
  qtdComprada: number;
  qtdBonificada: number;
  bonifGeraCredito: boolean;
}): { icmsUnit: number; pisUnit: number; cofinsUnit: number } {
  const qc = de(e.qtdComprada);
  const total = somar(qc, de(e.qtdBonificada));
  // ÷ fator = × total ÷ comprada; com fator 1 (gera crédito, ou sem bonificada) fica como está.
  const semFator = (credito: number): Decimal =>
    e.bonifGeraCredito || e.qtdBonificada <= 0 || e.qtdComprada <= 0
      ? de(credito)
      : dividirArredondando(multiplicar(de(credito), total), qc, CASAS);
  const pisCofins = semFator(e.creditoPisCofins);
  const hoje = somar(de(e.vlPisEnt), de(e.vlCofinsEnt));
  // Sem PIS e COFINS de hoje para repartir (não deveria haver crédito), tudo fica no COFINS: nada se perde.
  const pis = e.vlPisEnt > 0 && e.vlPisEnt + e.vlCofinsEnt > 0 ? dividirArredondando(multiplicar(pisCofins, de(e.vlPisEnt)), hoje, CASAS) : ZERO;
  return {
    icmsUnit: paraNumero(semFator(e.creditoIcms)),
    pisUnit: paraNumero(pis),
    cofinsUnit: paraNumero(subtrair(pisCofins, pis)),
  };
}

/** As casas das contas por unidade: as do simulador (`CASAS_DO_CALCULO`). */
const CASAS = 6;

/** Os itens novos por cima; a mesma chave SUBSTITUI (o item é congelado: adicionar de novo é o jeito de mudar). */
export function adicionarItens(c: Carrinho, novos: readonly ItemDoCarrinho[]): { carrinho: Carrinho; substituidos: number } {
  const chaves = new Set(novos.map((i) => i.chave));
  const ficam = c.itens.filter((i) => !chaves.has(i.chave));
  return { carrinho: { ...c, itens: [...ficam, ...novos] }, substituidos: c.itens.length - ficam.length };
}

/**
 * Sai um item. Se era o último do termo, saem também as condições dele (revisão final, M3): senão,
 * o mesmo fornecedor e filial adicionados semanas depois voltariam com representante e validade velhos.
 */
export function removerItem(c: Carrinho, chave: string): Carrinho {
  const saindo = c.itens.find((i) => i.chave === chave);
  const itens = c.itens.filter((i) => i.chave !== chave);
  if (!saindo) return { ...c, itens };
  const termo = chaveDoTermo(saindo);
  if (itens.some((i) => chaveDoTermo(i) === termo)) return { ...c, itens };
  const condicoes = { ...c.condicoes };
  delete condicoes[termo];
  return { ...c, itens, condicoes };
}

/** Um termo inteiro: os itens dele e as condições que o comprador escreveu. */
export function removerTermo(c: Carrinho, chaveTermo: string): Carrinho {
  const condicoes = { ...c.condicoes };
  delete condicoes[chaveTermo];
  return { ...c, itens: c.itens.filter((i) => chaveDoTermo(i) !== chaveTermo), condicoes };
}

export function esvaziar(): Carrinho {
  return { versao: 1, itens: [], condicoes: {} };
}

/**
 * O cenário no cabeçalho do termo, no carrinho: com o ICMS sobre a CBS diz, para os dois termos
 * (com e sem a lei) do mesmo fornecedor e filial não parecerem iguais (revisão final, 17/12/2026).
 */
export function cenarioDoTermo(i: ItemDoCarrinho): string {
  return i.cenario.icmsSobreCbs ? `${i.cenario.rotulo} · com ICMS sobre a CBS` : i.cenario.rotulo;
}

/** Um termo por fornecedor + filial + região + cenário (o cabeçalho do termo tem um de cada). */
export function chaveDoTermo(i: ItemDoCarrinho): string {
  // Com o ICMS sobre a CBS, outro termo (spec 2026-12-17); sem ele, a chave de sempre — as
  // condições guardadas dos termos de antes continuam valendo.
  return `${i.codFornec ?? ""}|${i.codFilial}|${i.numRegiao ?? ""}|${i.cenario.id}${i.cenario.icmsSobreCbs ? "|icms-cbs" : ""}`;
}

const doisDigitos = (n: number) => String(n).padStart(2, "0");
const dataIso = (d: Date) => `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}-${doisDigitos(d.getDate())}`;

/** Representante, prazo e frete em branco; validade de hoje até o último dia do mês. */
export function condicoesPadrao(agora: Date): CondicoesDoTermo {
  const fimDoMes = new Date(agora.getFullYear(), agora.getMonth() + 1, 0);
  return { representante: "", prazo: "", freteEntrega: "", validadeInicio: dataIso(agora), validadeFim: dataIso(fimDoMes) };
}

/**
 * O prazo de pagamento do cadastro do fornecedor (o plano de pagamento ou o PRAZO1..PRAZO6; Gabriel,
 * 04/12/2026) como o termo o escreve. A API manda os dias separados por "/":
 * "30/60/90" → "30/60/90 dias". O dia 0 é à vista (escolha do Gabriel): "0" → "À vista",
 * "0/14" → "À vista e 14 dias". Sem cadastro → vazio.
 */
export function prazoDoCadastro(prazo: string | null | undefined): string {
  const dias = (prazo ?? "")
    .split("/")
    .map((d) => d.trim())
    .filter((d) => d !== "");
  if (dias.length === 0) return "";
  const aVista = dias.some((d) => Number(d) === 0);
  const aPrazo = dias.filter((d) => Number(d) !== 0);
  if (aPrazo.length === 0) return "À vista";
  const texto = `${aPrazo.join("/")} dias`;
  return aVista ? `À vista e ${texto}` : texto;
}

/**
 * "Preenchido e editável" (Gabriel, 04/12/2026): o termo que ainda não tem condições gravadas ganha
 * as condições padrão com o prazo do cadastro do fornecedor. Só UMA vez — depois a entrada existe e
 * o que o comprador escrever (ou apagar) fica. Fornecedor sem prazo cadastrado não grava nada. Sem
 * mudança, devolve o MESMO carrinho (o chamador não regrava nem entra em laço).
 */
export function preencherPrazosDoCadastro(c: Carrinho, prazos: ReadonlyMap<number, string | null>, agora: Date): Carrinho {
  let novas: Record<string, CondicoesDoTermo> | null = null;
  for (const i of c.itens) {
    if (i.codFornec === null) continue;
    const chave = chaveDoTermo(i);
    if (c.condicoes[chave] !== undefined || novas?.[chave] !== undefined) continue;
    const prazo = prazoDoCadastro(prazos.get(i.codFornec));
    if (!prazo) continue;
    novas ??= { ...c.condicoes };
    novas[chave] = { ...condicoesPadrao(agora), prazo };
  }
  return novas ? { ...c, condicoes: novas } : c;
}

export interface TermoAgrupado {
  chave: string;
  itens: ItemDoCarrinho[];
  condicoes: CondicoesDoTermo;
}

/** Os termos do carrinho, por fornecedor e depois filial (números em ordem numérica). */
export function agruparEmTermos(c: Carrinho, agora: Date): TermoAgrupado[] {
  const grupos = new Map<string, ItemDoCarrinho[]>();
  for (const i of c.itens) {
    const k = chaveDoTermo(i);
    const lista = grupos.get(k);
    if (lista) lista.push(i);
    else grupos.set(k, [i]);
  }
  const numero = (s: string) => Number(s) || 0;
  return [...grupos.entries()]
    .map(([chave, itens]) => ({ chave, itens, condicoes: c.condicoes[chave] ?? condicoesPadrao(agora) }))
    .sort((a, b) => {
      const x = a.itens[0]!;
      const y = b.itens[0]!;
      return (
        (x.codFornec ?? 0) - (y.codFornec ?? 0) ||
        numero(x.codFilial) - numero(y.codFilial) ||
        (x.numRegiao ?? 0) - (y.numRegiao ?? 0) ||
        x.cenario.id.localeCompare(y.cenario.id)
      );
    });
}

export interface TotaisDoTermo {
  skus: number;
  qtdComprada: number;
  qtdBonificada: number;
  totalBruto: number;
  /** O ST de SAÍDA (o `vlSt` dos itens): é ele que entra no total da NF-e, como antes. */
  totalSt: number;
  /** O ST de ENTRADA (spec 2026-12-10): mostrado e detalhado; não muda o total da NF-e. */
  totalStEntrada: number;
  totalIpi: number;
  totalNfe: number;
  bonificacaoValor: number;
  verbas: number;
  creditos: number;
}

/**
 * A verba DIGITADA de um item, para o carrinho e o termo: o %, os R$ por unidade ou OS DOIS, "5,00% + R$ 0,0500"
 * (Gabriel, 30/12/2026: "Mostrar as duas"; antes, com os dois, só aparecia o %, e o total não se explicava). O % é a
 * verba total, com as partes entre parênteses quando há sell in ou sell out: "5,00% (verba 3,00% + sell in 2,00%)".
 * Cada tela escreve o número no formato dela. A linha só quebra antes do "+" e do parêntese.
 */
export function textoDaVerba(
  i: Pick<ItemDoCarrinho, "verbaPct" | "sellInPct" | "sellOutPct" | "verbaFixa">,
  escrever: { pct: (n: number) => string; fixa: (n: number) => string; nenhuma: string },
): string {
  const partes = [percentuaisDaVerbaEmTexto(i, escrever.pct), i.verbaFixa > 0 ? escrever.fixa(i.verbaFixa) : null];
  return partes.filter((p) => p !== null).join(" +\u00a0") || escrever.nenhuma;
}

/** O total bruto de UM item (qtd. comprada × custo), em decimal exato: o mesmo da soma do termo (revisão final, I3). */
export function totalBrutoDoItem(i: Pick<ItemDoCarrinho, "qtdComprada" | "custoCompra">): number {
  return paraNumero(multiplicar(de(n0(i.qtdComprada)), de(n0(i.custoCompra))));
}

/**
 * O ST de UM item, em R$ (qtd. comprada × ST por unidade), em decimal exato: as mesmas contas de
 * {@link totaisDoTermo}, item por item (spec 2026-12-22-simulador-st-por-item). O de ENTRADA já está no custo;
 * o de SAÍDA soma no total a pagar. Entrada nula = o item entrou antes de 10/12/2026 e não guardou o ST.
 */
export function stDoItem(
  i: Pick<ItemDoCarrinho, "qtdComprada" | "vlSt" | "vlStEntrada">,
): { entrada: number | null; saida: number } {
  const qtd = de(n0(i.qtdComprada));
  return {
    entrada: i.vlStEntrada === undefined ? null : paraNumero(multiplicar(qtd, de(n0(i.vlStEntrada)))),
    saida: paraNumero(multiplicar(qtd, de(n0(i.vlSt)))),
  };
}

/** A cláusula 5 do termo, em decimal exato. Arredondar só na exibição. */
export function totaisDoTermo(itens: readonly ItemDoCarrinho[]): TotaisDoTermo {
  let comprada = ZERO;
  let bonificada = ZERO;
  let bruto = ZERO;
  let st = ZERO;
  let stEntrada = ZERO;
  let ipi = ZERO;
  let bonificacao = ZERO;
  let verbas = ZERO;
  let creditos = ZERO;
  for (const i of itens) {
    const qc = de(n0(i.qtdComprada));
    const qb = de(n0(i.qtdBonificada));
    const media = somar(qc, qb);
    comprada = somar(comprada, qc);
    bonificada = somar(bonificada, qb);
    bruto = somar(bruto, multiplicar(qc, de(n0(i.custoCompra))));
    st = somar(st, multiplicar(qc, de(n0(i.vlSt))));
    stEntrada = somar(stEntrada, multiplicar(qc, de(n0(i.vlStEntrada))));
    ipi = somar(ipi, multiplicar(qc, de(n0(i.vlIpi))));
    bonificacao = somar(bonificacao, multiplicar(qb, de(n0(i.custoCompra))));
    verbas = somar(verbas, multiplicar(media, de(n0(i.verbaUnit))));
    creditos = somar(creditos, multiplicar(media, de(n0(i.creditoUnit))));
  }
  return {
    skus: itens.length,
    qtdComprada: paraNumero(comprada),
    qtdBonificada: paraNumero(bonificada),
    totalBruto: paraNumero(bruto),
    totalSt: paraNumero(st),
    totalStEntrada: paraNumero(stEntrada),
    totalIpi: paraNumero(ipi),
    totalNfe: paraNumero(somar(somar(bruto, st), ipi)),
    bonificacaoValor: paraNumero(bonificacao),
    verbas: paraNumero(verbas),
    creditos: paraNumero(creditos),
  };
}

/**
 * A parte sobre a base, em % (o % ao lado dos totais do carrinho; Gabriel, 04/12/2026): 1.500 de
 * 20.000 = 7,5. Base zero ou negativa → nulo (a tela não mostra o %). Arredondar só na exibição.
 */
export function percentualDe(parte: number, base: number): number | null {
  if (!(base > 0)) return null;
  return (parte / base) * 100;
}

/** Os impostos de um termo, em R$, só sobre as unidades COMPRADAS (Gabriel, 04/12/2026). */
export interface ImpostosDoTermo {
  /** Somam ao preço (estão no "Total a pagar"). */
  st: number;
  ipi: number;
  /** Já estão dentro do preço (destacados na nota). */
  icms: number;
  pis: number;
  cofins: number;
  cbs: number;
  ibsUf: number;
  ibsMun: number;
  /** Todos acima. */
  total: number;
  /** Itens que entraram antes da decomposição: deles só contam o ST e o IPI. */
  semDecomposicao: number;
}

type ItemParaImpostos = Pick<
  ItemDoCarrinho,
  "qtdComprada" | "custoCompra" | "percIpi" | "percFreteFob" | "vlIpi" | "vlSt" | "efetivaCbs" | "efetivaIbsUf" | "efetivaIbsMun"
> &
  Partial<Pick<ItemDoCarrinho, "icmsUnit" | "pisUnit" | "cofinsUnit" | "baseCreditoUnit">>;

const numero = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/**
 * A base da CBS e do IBS de um item que entrou no carrinho até 28/12/2026, sem a `baseCreditoUnit`: preço × (1 +
 * IPI% + frete%) − ICMS − PIS − COFINS. O item é congelado: guarda os números de quando entrou (B7).
 */
function baseDeQuandoEntrou(i: ItemParaImpostos, icmsUn: Decimal, pisUn: Decimal, cofinsUn: Decimal): Decimal {
  const acrescimos = porCento(somar(de(n0(i.percIpi)), de(n0(i.percFreteFob))));
  return subtrair(subtrair(subtrair(multiplicar(de(n0(i.custoCompra)), somar(de(1), acrescimos)), icmsUn), pisUn), cofinsUn);
}

/**
 * OS IMPOSTOS DO TERMO, DECOMPOSTOS (Gabriel, 04/12/2026; sp38): todos os da NF-e, só das unidades
 * compradas — o mesmo recorte do "Total a pagar".
 *
 * - ST e IPI: os R$ por unidade de hoje, como no total a pagar.
 * - ICMS, PIS e COFINS: os da nota no cenário ({@link impostosDaNota}).
 * - CBS e IBS: a alíquota efetiva do cenário sobre a base da nota que o simulador usou no crédito
 *   (`baseCredito`, `precoReforma.ts`), guardada no item.
 */
export function impostosDoTermo(itens: readonly ItemParaImpostos[]): ImpostosDoTermo {
  let st = ZERO;
  let ipi = ZERO;
  let icms = ZERO;
  let pis = ZERO;
  let cofins = ZERO;
  let cbs = ZERO;
  let ibsUf = ZERO;
  let ibsMun = ZERO;
  let semDecomposicao = 0;
  for (const i of itens) {
    const qc = de(n0(i.qtdComprada));
    st = somar(st, multiplicar(qc, de(n0(i.vlSt))));
    ipi = somar(ipi, multiplicar(qc, de(n0(i.vlIpi))));
    if (!numero(i.icmsUnit) || !numero(i.pisUnit) || !numero(i.cofinsUnit)) {
      semDecomposicao++;
      continue;
    }
    const icmsUn = de(i.icmsUnit);
    const pisUn = de(i.pisUnit);
    const cofinsUn = de(i.cofinsUnit);
    icms = somar(icms, multiplicar(qc, icmsUn));
    pis = somar(pis, multiplicar(qc, pisUn));
    cofins = somar(cofins, multiplicar(qc, cofinsUn));
    const base = multiplicar(qc, numero(i.baseCreditoUnit) ? de(i.baseCreditoUnit) : baseDeQuandoEntrou(i, icmsUn, pisUn, cofinsUn));
    cbs = somar(cbs, multiplicar(base, porCento(de(n0(i.efetivaCbs)))));
    ibsUf = somar(ibsUf, multiplicar(base, porCento(de(n0(i.efetivaIbsUf)))));
    ibsMun = somar(ibsMun, multiplicar(base, porCento(de(n0(i.efetivaIbsMun)))));
  }
  const total = [st, ipi, icms, pis, cofins, cbs, ibsUf, ibsMun].reduce((s, v) => somar(s, v), ZERO);
  return {
    st: paraNumero(st),
    ipi: paraNumero(ipi),
    icms: paraNumero(icms),
    pis: paraNumero(pis),
    cofins: paraNumero(cofins),
    cbs: paraNumero(cbs),
    ibsUf: paraNumero(ibsUf),
    ibsMun: paraNumero(ibsMun),
    total: paraNumero(total),
    semDecomposicao,
  };
}

/**
 * O que o cabeçalho mostra: itens (produto × filial) e o total A PAGAR, com impostos — bruto + ST +
 * IPI, o total da NF-e (Gabriel, 03/12/2026: "a ideia central é ver o total do pedido a pagar com
 * impostos"). A discriminação fica embaixo dos itens, na tela do carrinho.
 */
export function resumoDoCarrinho(c: Carrinho): { itens: number; total: number } {
  return { itens: c.itens.length, total: totaisDoTermo(c.itens).totalNfe };
}

/**
 * O número do termo até o carrinho ir ao banco: `AAAAMMDD-HHMM-F<filial>-<fornecedor>`. Uma
 * sequência no navegador repetiria números entre compradores.
 */
export function numeroProvisorio(agora: Date, codFilial: string, codFornec: number | null): string {
  const d = `${agora.getFullYear()}${doisDigitos(agora.getMonth() + 1)}${doisDigitos(agora.getDate())}`;
  return `${d}-${doisDigitos(agora.getHours())}${doisDigitos(agora.getMinutes())}-F${codFilial.trim()}-${codFornec ?? ""}`;
}

const CAMPOS_NUMERICOS = [
  "codProd", "qtdComprada", "qtdBonificada", "custoCompra", "percFreteFob", "verbaPct", "verbaFixa", "verbaUnit",
  "percIpi", "vlIpi", "percIcmsEnt", "percBaseRedEnt", "vlSt", "perPis", "perCofins", "efetivaCbs",
  "efetivaIbsUf", "efetivaIbsMun", "custoNet", "creditoUnit",
] as const;
/** Numéricos que um item de antes pode não ter; quando há, têm de ser número. */
const CAMPOS_NUMERICOS_OPCIONAIS = ["sellInPct", "sellOutPct", "custoSemSt", "vlStEntrada", "percIva", "percAliqInt", "percAliqExt", "margem", "baseCreditoUnit"] as const;
const CAMPOS_DE_TEXTO = ["chave", "descricao", "codFilial", "nomeRegiao", "fornecedor", "ncm", "cst", "cClassTrib", "situacaoRfb"] as const;

const ehNumero = (v: unknown): boolean => typeof v === "number" && Number.isFinite(v);
const ausente = (v: unknown): boolean => v === undefined;

/** As escolhas e os parâmetros do cenário (30/12/2026) são opcionais; quando há, têm de estar inteiros. */
function escolhasValidas(x: unknown): boolean {
  if (ausente(x)) return true;
  if (typeof x !== "object" || x === null) return false;
  const e = x as { percentuais?: unknown; stSaida?: unknown };
  const percentuaisOk =
    ausente(e.percentuais) || (typeof e.percentuais === "object" && e.percentuais !== null && Object.values(e.percentuais).every(ehNumero));
  return percentuaisOk && (ausente(e.stSaida) || ehNumero(e.stSaida));
}

function parametrosValidos(x: unknown): boolean {
  if (ausente(x)) return true;
  if (typeof x !== "object" || x === null) return false;
  const p = x as Record<string, unknown>;
  return ["cbs", "ibsUf", "ibsMun", "fatorIcmsSt"].every((k) => ehNumero(p[k])) && typeof p.pisCofinsAtivo === "boolean";
}

/** A forma mínima de um item guardado: o que as telas leem sem conferir. */
function itemValido(x: unknown): x is ItemDoCarrinho {
  if (typeof x !== "object" || x === null) return false;
  const i = x as Record<string, unknown>;
  const cenario = i.cenario as
    | { id?: unknown; rotulo?: unknown; icmsSobreCbs?: unknown; parametros?: unknown; creditoSimples?: unknown }
    | null
    | undefined;
  return (
    CAMPOS_NUMERICOS.every((k) => typeof i[k] === "number" && Number.isFinite(i[k])) &&
    CAMPOS_NUMERICOS_OPCIONAIS.every((k) => i[k] === undefined || (typeof i[k] === "number" && Number.isFinite(i[k]))) &&
    CAMPOS_DE_TEXTO.every((k) => typeof i[k] === "string") &&
    typeof cenario === "object" && cenario !== null && typeof cenario.id === "string" && typeof cenario.rotulo === "string" &&
    (cenario.icmsSobreCbs === undefined || typeof cenario.icmsSobreCbs === "boolean") &&
    parametrosValidos(cenario.parametros) && (ausente(cenario.creditoSimples) || ehNumero(cenario.creditoSimples)) &&
    escolhasValidas(i.escolhas) &&
    (i.netDigitado === undefined || typeof i.netDigitado === "boolean") &&
    (i.codFornec === null || typeof i.codFornec === "number") &&
    (i.numRegiao === null || typeof i.numRegiao === "number")
  );
}

/** O que o navegador guardou. Qualquer coisa estranha (JSON quebrado, outra versão) = carrinho vazio. */
export function lerCarrinho(texto: string | null): Carrinho {
  if (texto === null) return CARRINHO_VAZIO;
  try {
    const v: unknown = JSON.parse(texto);
    if (
      typeof v !== "object" || v === null ||
      (v as { versao?: unknown }).versao !== 1 ||
      !Array.isArray((v as { itens?: unknown }).itens)
    ) {
      return CARRINHO_VAZIO;
    }
    // Item por item (revisão final, M2): o que não tem a forma mínima sai, em vez de quebrar a tela
    // do carrinho ou o termo mais adiante. Condição sem um campo ganha texto vazio.
    const bruto = v as { itens: unknown[]; condicoes?: unknown };
    const itens = bruto.itens.filter(itemValido);
    const condicoes: Record<string, CondicoesDoTermo> = {};
    if (typeof bruto.condicoes === "object" && bruto.condicoes !== null) {
      for (const [k, x] of Object.entries(bruto.condicoes as Record<string, unknown>)) {
        if (typeof x !== "object" || x === null) continue;
        const o = x as Record<string, unknown>;
        const texto = (campo: keyof CondicoesDoTermo) => (typeof o[campo] === "string" ? (o[campo] as string) : "");
        condicoes[k] = {
          representante: texto("representante"),
          prazo: texto("prazo"),
          freteEntrega: texto("freteEntrega"),
          validadeInicio: texto("validadeInicio"),
          validadeFim: texto("validadeFim"),
        };
      }
    }
    return { versao: 1, itens, condicoes };
  } catch {
    return CARRINHO_VAZIO;
  }
}
