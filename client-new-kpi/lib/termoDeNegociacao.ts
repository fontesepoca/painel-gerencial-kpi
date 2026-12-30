import {
  agruparEmTermos, numeroProvisorio, prazoDoCadastro, textoDaVerba, totalBrutoDoItem, totaisDoTermo, type Carrinho, type ItemDoCarrinho, type TermoAgrupado,
} from "@/lib/carrinho";
import { itemParaOPapel } from "@/lib/termoGravado";
import { percentualStEntrada } from "@/lib/stEntrada";
import { TEXTO_ICMS_SOBRE_CBS } from "@/lib/precoReforma";
import { arredondar, de, paraNumero } from "@/lib/decimalExato";
import { baseDaVerbaEmTexto } from "@/lib/verbaTotal";
import type { ParteDoTermo, PartesDoTermo, TermosDoPrePedido } from "@/types/termo";

/**
 * O TERMO DE NEGOCIAÇÃO montado a partir do carrinho (spec 2026-12-03-pre-compra-carrinho-e-termo,
 * seção 7; modelo: o docx que o Gabriel mandou em 03/12/2026). Sem React: a rota do termo só
 * desenha o que sai daqui, e a sp35 confere os textos contra o modelo.
 *
 * <b>Não recalcula nada</b>: usa só o que o item congelou e os totais de `totaisDoTermo`. Tudo sai
 * como TEXTO já formatado (pt-BR, as casas do modelo). O que falta no cadastro ou nas condições sai
 * `[ ]`, como no modelo: o termo imprime mesmo assim, e o campo é preenchido à mão.
 */

export const EM_BRANCO = "[ ]";

export interface ParteDoComprador {
  razaoSocial: string;
  cnpj: string;
  ie: string;
  endereco: string;
  /** O comprador logado (sessão). */
  nome: string;
}

export interface ParteDoFornecedor {
  razaoSocial: string;
  cnpj: string;
  ie: string;
  endereco: string;
  regime: string;
  representante: string;
}

export interface LinhaDoItem {
  cod: string;
  descricao: string;
  qtd: string;
  bonif: string;
  geraCredito: string;
  custo: string;
  freteFob: string;
  verba: string;
  baseVerba: string;
  totalBruto: string;
}

export interface LinhaFiscal {
  cod: string;
  ncm: string;
  cstClass: string;
  regra: string;
  ipi: string;
  icms: string;
  redBase: string;
  /** O ST de SAÍDA (o `vlSt`), em R$/un. */
  st: string;
  /** O ST de ENTRADA (spec 2026-12-10), em R$/un e o %; 0 no item que entrou antes dele. */
  stEntrada: string;
  pisCofins: string;
  cbs: string;
  ibs: string;
  custoNet: string;
}

export interface TermoMontado {
  chave: string;
  numero: string;
  dataEmissao: string;
  filialRegiao: string;
  /** Filial só com o código ("7"): a entrega do frete e o rodapé. */
  codFilial: string;
  cenario: string;
  /** Qual conta da Reforma foi usada (spec 2026-12-17): `TEXTO_ICMS_SOBRE_CBS`. */
  icmsSobreCbs: string;
  validade: string;
  comprador: ParteDoComprador;
  fornecedor: ParteDoFornecedor;
  itens: LinhaDoItem[];
  linhaTotal: { skus: string; qtd: string; bonif: string; verba: string; totalBruto: string };
  fiscal: LinhaFiscal[];
  /** A UF da filial (destino da ST, cláusula 4). `[ ]` sem cadastro. */
  ufDestino: string;
  resumo: Array<{ indicador: string; valor: string }>;
  localData: string;
  foro: string;
}

/** O título da aba do termo, que também é o nome sugerido do PDF (22/12/2026). Sem as partes, sem o fornecedor. */
export function tituloDosTermos(
  termos: readonly { codFilial: string; fornecedor: { razaoSocial: string } }[],
): string {
  const [termo] = termos;
  if (!termo) return "Termos de negociação";
  if (termos.length > 1) return `Termos de negociação - ${termos.length} termos`;
  const { razaoSocial } = termo.fornecedor;
  const fornecedor = razaoSocial === EM_BRANCO ? "" : ` - ${razaoSocial}`;
  return `Termo de negociação${fornecedor} - Filial ${termo.codFilial}`;
}

// ── Os textos fixos do modelo (cláusulas 2, 4, 6 e 7), palavra por palavra ──
export const TEXTO_OBJETO =
  "O presente Termo formaliza as condições comerciais, logísticas e tributárias acordadas entre as partes no Simulador de Formação de Preços para os itens listados no carrinho de compras abaixo. Os custos líquidos e volumes negociados têm como premissa obrigatória o cumprimento exato das alíquotas, classificações fiscais (NCM, CST, cClassTrib) e regras da Reforma Tributária (CBS/IBS) discriminadas na Cláusula 4.";
export const TEXTO_FISCAL_INTRO =
  "As alíquotas abaixo compõem a formação do Custo Líquido (NET) aprovado pelo Comprador e deverão constar fielmente no XML da Nota Fiscal Eletrônica (NF-e) emitida pelo Fornecedor:";
export const TEXTO_CREDITO =
  "100% dos créditos fiscais destacados acima (ICMS, PIS, COFINS, CBS e IBS) foram considerados na formação do preço de venda do Comprador.";
export const textoSt = (uf: string) =>
  `Os valores de ST informados em R$/unidade referem-se ao destaque/recolhimento na operação para o estado de destino (${uf}).`;
export const TEXTO_DIVERGENCIA =
  "Caso a Nota Fiscal emitida pelo Fornecedor apresente divergência de preço unitário, NCM, CST, cClassTrib, alíquotas de ICMS, PIS/COFINS, CBS, IBS ou valor de ST que resulte em aumento do Custo Líquido (NET) acordado na Cláusula 4, o Comprador reserva-se o direito de:";
export const OPCOES_DIVERGENCIA = [
  "Recusar o recebimento da mercadoria no ato da entrega; ou",
  "Receber a mercadoria e efetuar o abatimento automático da diferença financeira no título de pagamento (boleto) ou via emissão de nota de débito.",
] as const;
export const TEXTO_GARANTIA =
  "O Fornecedor declara estar regular perante o Fisco para fins de geração integral dos créditos de CBS e IBS nas operações sujeitas ao regime não cumulativo.";
export const TEXTO_CANCELAMENTO =
  "O não cumprimento do prazo de entrega ou o faturamento parcial sem autorização prévia poderá acarretar o cancelamento do saldo pendente sem ônus ao Comprador.";
export const textoForo = (foro: string) =>
  `As partes elegem o foro da Comarca de ${foro} para dirimir quaisquer dúvidas ou controvérsias oriundas deste Termo, renunciando a qualquer outro, por mais privilegiado que seja. E por estarem justas e acordadas, as partes assinam o presente instrumento em via digital (com validade jurídica nos termos da MP nº 2.200-2/2001) ou em 2 (duas) vias físicas de igual teor.`;

// ── Formatação ──
const formatos = new Map<number, Intl.NumberFormat>();
/** Número pt-BR com `casas` fixas, arredondado em decimal exato (361,025 → 361,03). */
function num(v: number, casas: number): string {
  let f = formatos.get(casas);
  if (!f) {
    f = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
    formatos.set(casas, f);
  }
  return f.format(paraNumero(arredondar(de(Number.isFinite(v) ? v : 0), casas)));
}
const QTD = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 });
const qtd = (v: number) => QTD.format(Number.isFinite(v) ? v : 0);
const pct = (v: number, casas = 2) => `${num(v, casas)}%`;
const reais = (v: number) => `R$ ${num(v, 2)}`;
const ouBranco = (s: string | null | undefined) => (s && s.trim() !== "" ? s.trim() : EM_BRANCO);

const MESES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];
const dd = (n: number) => String(n).padStart(2, "0");
const dataCurta = (d: Date) => `${dd(d.getDate())}/${dd(d.getMonth() + 1)}/${d.getFullYear()}`;
/** `AAAA-MM-DD` → `DD/MM/AAAA`; vazio ou outro formato → `[ ]`. */
function dataIsoCurta(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  return m ? `${m[3]}/${m[2]}/${m[1]}` : EM_BRANCO;
}

/** CNPJ (14 dígitos) e CPF (11) com máscara; outro formato, como veio; nada, `[ ]`. */
export function formatarDocumento(doc: string | null | undefined): string {
  if (!doc || doc.trim() === "") return EM_BRANCO;
  const d = doc.replace(/\D/g, "");
  if (d.length === 14) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
  if (d.length === 11) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
  return doc.trim();
}

/** "RUA A, 100 – CENTRO – CONTAGEM/MG – CEP 32000-000", sem as partes que faltam; nada, `[ ]`. */
export function enderecoCompleto(
  p: Pick<ParteDoTermo, "endereco" | "numero" | "bairro" | "cep" | "cidade" | "uf"> | undefined,
): string {
  if (!p) return EM_BRANCO;
  const t = (s: string | null) => (s ?? "").trim();
  const rua = t(p.endereco) && t(p.numero) ? `${t(p.endereco)}, ${t(p.numero)}` : t(p.endereco);
  const cidade = [t(p.cidade), t(p.uf)].filter(Boolean).join("/");
  const cepDig = t(p.cep).replace(/\D/g, "");
  const cep = cepDig.length === 8 ? `CEP ${cepDig.slice(0, 5)}-${cepDig.slice(5)}` : t(p.cep) ? `CEP ${t(p.cep)}` : "";
  const partes = [rua, t(p.bairro), cidade, cep].filter(Boolean);
  return partes.length > 0 ? partes.join(" – ") : EM_BRANCO;
}

const mesmoCodigo = (a: string, b: string) => {
  const x = a.trim();
  const y = b.trim();
  return x === y || (/^\d+$/.test(x) && /^\d+$/.test(y) && Number(x) === Number(y));
};

function linhaDoItem(i: ItemDoCarrinho): LinhaDoItem {
  return {
    cod: String(i.codProd),
    descricao: i.descricao,
    qtd: qtd(i.qtdComprada),
    bonif: qtd(i.qtdBonificada),
    geraCredito: i.bonifGeraCredito ? "Sim" : "Não",
    custo: num(i.custoCompra, 4),
    freteFob: pct(i.percFreteFob),
    // Nenhuma verba = 0,00%, como no modelo.
    verba: textoDaVerba(i, { pct, fixa: (n) => `R$\u00a0${num(n, 4)}`, nenhuma: pct(0) }),
    baseVerba: baseDaVerbaEmTexto(i),
    totalBruto: num(totalBrutoDoItem(i), 2),
  };
}

function linhaFiscal(i: ItemDoCarrinho): LinhaFiscal {
  return {
    cod: String(i.codProd),
    ncm: i.ncm || "—",
    cstClass: `${i.cst || "—"} / ${i.cClassTrib || "—"}`,
    regra: i.situacaoRfb || "—",
    ipi: pct(i.percIpi),
    icms: pct(i.percIcmsEnt),
    redBase: pct(i.percBaseRedEnt),
    st: num(i.vlSt, 4),
    // Com o % (Gabriel, 10/12/2026: o comprador vê o percentual mesmo sem ST destacado).
    stEntrada: `${num(i.vlStEntrada ?? 0, 4)} (${pct(percentualStEntrada({ percIva: i.percIva ?? 0, percAliqInt: i.percAliqInt ?? 0, percAliqExt: i.percAliqExt ?? 0 }))})`,
    pisCofins: `${pct(i.perPis)} / ${pct(i.perCofins)}`,
    cbs: pct(i.efetivaCbs, 3),
    ibs: `${pct(i.efetivaIbsUf, 3)} + ${pct(i.efetivaIbsMun, 3)}`,
    custoNet: num(i.custoNet, 4),
  };
}

/**
 * Um termo por grupo do carrinho (fornecedor + filial + região + cenário), na ordem de
 * `agruparEmTermos`. `partes` nulo (API fora): as partes saem `[ ]`. `comprador` vazio: `[ ]`.
 */
export function montarTermos(c: Carrinho, partes: PartesDoTermo | null, comprador: string, agora: Date): TermoMontado[] {
  const semRepetir = numerador();
  return agruparEmTermos(c, agora).map((g) => {
    const i0 = g.itens[0]!;
    return montarTermo(g, {
      filial: partes?.filiais.find((p) => mesmoCodigo(p.codigo, i0.codFilial)),
      fornec: i0.codFornec === null ? undefined : partes?.fornecedores.find((p) => mesmoCodigo(p.codigo, String(i0.codFornec))),
      comprador,
      numero: semRepetir(numeroProvisorio(agora, i0.codFilial, i0.codFornec)),
      data: agora,
    });
  });
}

/**
 * Os termos GRAVADOS com o pré-pedido (spec 2026-12-29, seção 9): o mesmo papel, com as partes, as condições e o nome
 * de quando ele foi gravado. O número é pré-pedido + filial (T7), e a emissão, a data de lançamento do pré-pedido.
 */
export function montarTermosGravados(p: Pick<TermosDoPrePedido, "codPrePedido" | "dtLanc" | "termos">): TermoMontado[] {
  const semRepetir = numerador();
  return p.termos.map((t) => {
    const numero = semRepetir(`${p.codPrePedido}-F${t.codFilial}`);
    return montarTermo(
      { chave: numero, itens: t.itens.map((i) => itemParaOPapel(i, t)), condicoes: t.condicoes },
      {
        filial: t.partes.comprador ?? undefined,
        fornec: t.partes.fornecedor ?? undefined,
        comprador: t.partes.nome ?? "",
        numero,
        data: p.dtLanc ? new Date(p.dtLanc) : null,
      },
    );
  });
}

/** A faixa do termo que não vale como acordo (T14): o pré-pedido está cancelado ou voltou para a digitação na 9815. */
export function faixaDoTermo(posicao: string): string | null {
  return posicao === "C" ? "PRÉ-PEDIDO CANCELADO" : posicao === "D" ? "PRÉ-PEDIDO EM DIGITAÇÃO" : null;
}

/** O número repete com o mesmo fornecedor e filial em outra região ou cenário: o segundo leva "-2". */
function numerador(): (base: string) => string {
  const usados = new Map<string, number>();
  return (base) => {
    const vez = (usados.get(base) ?? 0) + 1;
    usados.set(base, vez);
    return vez === 1 ? base : `${base}-${vez}`;
  };
}

/** Um termo, com as partes e o número já resolvidos. `data` nula = sem data de lançamento: `[ ]`. */
function montarTermo(
  g: TermoAgrupado,
  e: { filial: ParteDoTermo | undefined; fornec: ParteDoTermo | undefined; comprador: string; numero: string; data: Date | null },
): TermoMontado {
  const { filial, fornec, comprador, numero, data } = e;
  const i0 = g.itens[0]!;
  const totais = totaisDoTermo(g.itens);
  const cond = g.condicoes;

  const cidade = filial?.cidade?.trim() ?? "";
  const uf = filial?.uf?.trim() ?? "";
  const cidadeUf = cidade && uf ? `${cidade}/${uf}` : cidade || EM_BRANCO;
  const dataPorExtenso = data ? `${dd(data.getDate())} de ${MESES[data.getMonth()]} de ${data.getFullYear()}` : EM_BRANCO;

  const regiao = [i0.numRegiao !== null ? String(i0.numRegiao) : "", i0.nomeRegiao.trim()].filter(Boolean).join(" - ");

  return {
    chave: g.chave,
    numero,
    dataEmissao: data ? dataCurta(data) : EM_BRANCO,
    filialRegiao: regiao ? `Filial ${i0.codFilial} – ${regiao}` : `Filial ${i0.codFilial}`,
    codFilial: i0.codFilial,
    cenario: i0.cenario.rotulo,
    icmsSobreCbs: i0.cenario.icmsSobreCbs ? TEXTO_ICMS_SOBRE_CBS.com : TEXTO_ICMS_SOBRE_CBS.sem,
    validade: `${dataIsoCurta(cond.validadeInicio)} a ${dataIsoCurta(cond.validadeFim)}`,
    comprador: {
      razaoSocial: ouBranco(filial?.razaoSocial),
      cnpj: formatarDocumento(filial?.cnpj),
      ie: ouBranco(filial?.ie),
      endereco: enderecoCompleto(filial),
      nome: ouBranco(comprador),
    },
    fornecedor: {
      razaoSocial: ouBranco(fornec?.razaoSocial),
      cnpj: formatarDocumento(fornec?.cnpj),
      ie: ouBranco(fornec?.ie),
      endereco: enderecoCompleto(fornec),
      regime: i0.regimeSimples ? "Simples Nacional" : "Regime Regular",
      representante: ouBranco(cond.representante),
    },
    itens: g.itens.map(linhaDoItem),
    linhaTotal: {
      skus: `${totais.skus} ${totais.skus === 1 ? "SKU negociado" : "SKUs negociados"}`,
      qtd: qtd(totais.qtdComprada),
      bonif: qtd(totais.qtdBonificada),
      verba: reais(totais.verbas),
      totalBruto: num(totais.totalBruto, 2),
    },
    fiscal: g.itens.map(linhaFiscal),
    ufDestino: uf || EM_BRANCO,
    resumo: [
      { indicador: "Valor Total Bruto dos Produtos", valor: reais(totais.totalBruto) },
      { indicador: "Total de ST de Saída Estimada no Pedido", valor: reais(totais.totalSt) },
      // O ST de entrada (spec 2026-12-10): detalhado no termo; já está no custo, e não soma na NF-e.
      { indicador: "Total de ST de Entrada Estimada no Pedido", valor: reais(totais.totalStEntrada) },
      { indicador: "Total Geral da NF-e (Produtos + ST + IPI)", valor: reais(totais.totalNfe) },
      {
        indicador: "Total de Bonificação (em unidades / valor equivalente)",
        valor: `${qtd(totais.qtdBonificada)} un / ${reais(totais.bonificacaoValor)}`,
      },
      { indicador: "Total de Verbas Comerciais Acordadas", valor: `${reais(totais.verbas)} (Desconto em boleto / NF de débito)` },
      { indicador: "Total de Créditos Fiscais Previstos (ICMS + PIS/COFINS + CBS/IBS)", valor: reais(totais.creditos) },
      // O que o comprador escreveu; vazio, o do cadastro do fornecedor (04/12/2026).
      { indicador: "Prazo de Pagamento", valor: ouBranco(cond.prazo.trim() || prazoDoCadastro(fornec?.prazoPagamento)) },
      { indicador: "Tipo de Frete e Entrega", valor: ouBranco(cond.freteEntrega) },
    ],
    localData: `${cidadeUf}, ${dataPorExtenso}.`,
    foro: cidadeUf,
  };
}
