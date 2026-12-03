import { ZERO, de, multiplicar, paraNumero, somar, type Decimal } from "@/lib/decimalExato";
import type { ReformaDaLinha } from "@/lib/reformaDaLinha";
import type { LinhaCalculada, PercentuaisDaLinha } from "@/lib/simuladorPreco";
import type { CamposDaReforma, ProdutoSimulado } from "@/types/simulador-preco";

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
  cenario: { id: string; rotulo: string };
  /** ISO: quando entrou no carrinho. */
  adicionadoEm: string;
  qtdComprada: number;
  qtdBonificada: number;
  bonifGeraCredito: boolean;
  /** O custo de compra EFETIVO da linha: o digitado ou o da última compra. */
  custoCompra: number;
  percFreteFob: number;
  verbaPct: number;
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
 * alíquota da calculadora: o quadro fiscal do termo viria vazio).
 */
export function motivoParaNaoEntrar(campos: CamposDaReforma | undefined, reforma: ReformaDaLinha): string | null {
  if ((campos?.qtdComprada ?? 0) <= 0) return "Informe a qtd. negociada desta filial.";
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
    | "percFreteFobEnt"
  > & { numRegiao?: number | null };
  campos: CamposDaReforma | undefined;
  linha: Pick<LinhaCalculada, "vlUltPCompra" | "vlIpi" | "vlSt">;
  /**
   * Os percentuais que VALEM na linha (os editados no quadro ou na grade, senão os do SQL): os mesmos
   * que entraram no `calcular` da `linha` — o termo não pode mostrar uma alíquota e um NET de outra
   * (revisão final, I1).
   */
  percentuais: Pick<PercentuaisDaLinha, "percIpi" | "percIcmsEnt" | "percBaseRedEnt" | "perPis" | "perCofins" | "percFreteFob">;
  reforma: Extract<ReformaDaLinha, { caso: "calculado" }>;
  cenario: { id: string; rotulo: string };
  numRegiao?: number | null;
  nomeRegiao: string;
  situacaoRfb: string;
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
    cenario: e.cenario,
    adicionadoEm: e.agora.toISOString(),
    qtdComprada: n0(c?.qtdComprada),
    qtdBonificada: n0(c?.qtdBonificada),
    bonifGeraCredito: c?.bonifGeraCredito ?? false,
    custoCompra: n0(linha.vlUltPCompra),
    percFreteFob: n0(pc.percFreteFob),
    verbaPct: n0(c?.verbaPct),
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
    creditoUnit: paraNumero(
      [r.creditoIcms, r.creditoPisCofins, r.creditoCbs, r.creditoIbs].reduce<Decimal>((s, v) => somar(s, de(n0(v))), ZERO),
    ),
  };
}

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

/** Um termo por fornecedor + filial + região + cenário (o cabeçalho do termo tem um de cada). */
export function chaveDoTermo(i: ItemDoCarrinho): string {
  return `${i.codFornec ?? ""}|${i.codFilial}|${i.numRegiao ?? ""}|${i.cenario.id}`;
}

const doisDigitos = (n: number) => String(n).padStart(2, "0");
const dataIso = (d: Date) => `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}-${doisDigitos(d.getDate())}`;

/** Representante, prazo e frete em branco; validade de hoje até o último dia do mês. */
export function condicoesPadrao(agora: Date): CondicoesDoTermo {
  const fimDoMes = new Date(agora.getFullYear(), agora.getMonth() + 1, 0);
  return { representante: "", prazo: "", freteEntrega: "", validadeInicio: dataIso(agora), validadeFim: dataIso(fimDoMes) };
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
  totalSt: number;
  totalIpi: number;
  totalNfe: number;
  bonificacaoValor: number;
  verbas: number;
  creditos: number;
}

/** O total bruto de UM item (qtd. comprada × custo), em decimal exato: o mesmo da soma do termo (revisão final, I3). */
export function totalBrutoDoItem(i: Pick<ItemDoCarrinho, "qtdComprada" | "custoCompra">): number {
  return paraNumero(multiplicar(de(n0(i.qtdComprada)), de(n0(i.custoCompra))));
}

/** A cláusula 5 do termo, em decimal exato. Arredondar só na exibição. */
export function totaisDoTermo(itens: readonly ItemDoCarrinho[]): TotaisDoTermo {
  let comprada = ZERO;
  let bonificada = ZERO;
  let bruto = ZERO;
  let st = ZERO;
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
    totalIpi: paraNumero(ipi),
    totalNfe: paraNumero(somar(somar(bruto, st), ipi)),
    bonificacaoValor: paraNumero(bonificacao),
    verbas: paraNumero(verbas),
    creditos: paraNumero(creditos),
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
const CAMPOS_DE_TEXTO = ["chave", "descricao", "codFilial", "nomeRegiao", "fornecedor", "ncm", "cst", "cClassTrib", "situacaoRfb"] as const;

/** A forma mínima de um item guardado: o que as telas leem sem conferir. */
function itemValido(x: unknown): x is ItemDoCarrinho {
  if (typeof x !== "object" || x === null) return false;
  const i = x as Record<string, unknown>;
  const cenario = i.cenario as { id?: unknown; rotulo?: unknown } | null | undefined;
  return (
    CAMPOS_NUMERICOS.every((k) => typeof i[k] === "number" && Number.isFinite(i[k])) &&
    CAMPOS_DE_TEXTO.every((k) => typeof i[k] === "string") &&
    typeof cenario === "object" && cenario !== null && typeof cenario.id === "string" && typeof cenario.rotulo === "string" &&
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
