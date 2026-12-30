/**
 * Os números do Relatório Pré-Compra no papel. Preços com as casas da 9815 (2); o que a grade mostra
 * com 4 casas (simulado, NET digitado, valores da Reforma) sai com as mesmas 4 — tela e papel iguais.
 * Nulo sai em branco: no papel, o vazio é "não há", e o traço ocuparia a coluna à toa.
 */
const formatadores = new Map<number, Intl.NumberFormat>();
function formatador(casas: number): Intl.NumberFormat {
  let f = formatadores.get(casas);
  if (!f) formatadores.set(casas, (f = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas })));
  return f;
}
const quantidade = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 2 });

export function num(v: number | null | undefined, casas: number): string {
  return v === null || v === undefined || Number.isNaN(v) ? "" : formatador(casas).format(v);
}

/** Quantidade: inteira quando é inteira; até 2 casas quando não. */
export function qtd(v: number | null | undefined): string {
  return v === null || v === undefined || Number.isNaN(v) ? "" : quantidade.format(v);
}

/**
 * O TRAÇO NO ZERO (Gabriel, 21/12/2026): no produto, a célula que sairia zerada ("0", "0,00",
 * "0,0000", "0,00%") sai com "-", para o olho achar logo o que tem número. A vazia continua vazia
 * (nulo é "não há"), e o resto — cobertura, data, texto — fica como está.
 */
export function ouTraco(texto: string): string {
  return /^[-−+]?0(,0+)?%?$/.test(texto) ? "-" : texto;
}

/** "2026-10-08T00:00:00" → "08/10/26". */
export function dataCurta(iso: string | null | undefined): string {
  if (!iso) return "";
  const [ano, mes, dia] = iso.slice(0, 10).split("-");
  return ano && mes && dia ? `${dia}/${mes}/${ano.slice(2)}` : "";
}

const NOMES_DOS_MESES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

/**
 * Os rótulos das 4 colunas de vendas (PCEST.QTVENDMES … QTVENDMES3): "Atual" e o NOME dos três meses
 * anteriores à emissão (Gabriel, 15/12/2026). Os nomes supõem que o Winthor virou o mês da PCEST
 * no dia 1, como em produção; na homologação, cópia parada em outubro, os nomes não batem (sp68).
 */
export function rotulosDosMeses(emissao: Date): string[] {
  return ["Atual", ...[1, 2, 3].map((atras) => NOMES_DOS_MESES[(emissao.getMonth() - atras + 12) % 12] ?? "")];
}

/** A margem dos lados da folha (o `@page`). */
export const MARGEM_LATERAL_MM = 6;

/** Os grupos de colunas, na ordem do papel. */
export type GrupoDoPapel =
  | "fil" | "icms" | "entrada" | "venda" | "estoque" | "preco" | "simulado" | "tributacao" | "compra" | "verba" | "reforma";

/** O nome de cada grupo, no topo do produto. A Fil e o ICMS não têm; o da Reforma leva o cenário, no desenho. */
export const TITULO_DO_GRUPO: Record<GrupoDoPapel, string> = {
  fil: "",
  icms: "",
  entrada: "Última compra e entrada",
  venda: "Qt. fat. mês",
  estoque: "Estoque",
  preco: "Preço de venda",
  simulado: "Simulado",
  tributacao: "Tributação",
  compra: "Compra",
  verba: "Verba",
  reforma: "Reforma",
};

/** Os grupos que começam uma etapa da leitura (hoje → simulado → tributação → negociação → reforma): fio mais grosso. */
export const GRUPOS_QUE_ABREM_ETAPA: ReadonlySet<GrupoDoPapel> = new Set<GrupoDoPapel>(["simulado", "tributacao", "compra", "reforma"]);

interface ColunaDoPapel {
  id: string;
  /** O nome do número de cima e o do número de baixo ("" quando a coluna tem um número só). */
  cima: string;
  baixo: string;
  mm: number;
  grupo: GrupoDoPapel;
  /** Venda de quantos meses atrás: o papel troca o título pelo nome do mês. */
  mes?: number;
  /** Compra e Verba: brancas, e vazias quando nada foi digitado, para escrever à mão. */
  escrever?: true;
}

/**
 * AS COLUNAS DO PAPEL, numa lista só (Gabriel, 30/12/2026): os dois nomes, a largura em mm e o grupo. O desenho
 * (`BlocoDoProduto`), as contas (`celulasDoPapel`) e a conferência da Tabela gabarito (sp78) partem daqui. Onde o nome
 * sai (em cima de cada valor) é do desenho e das alturas, e não desta lista.
 *
 * As larguras são fixas e iguais em todas as tabelas, para as colunas dos produtos alinharem entre si, e cabem o nome
 * (também com o "T." do TOTAL) e o conteúdo comum de cada uma (a sp67 confere). O valor raro, maior que isso, diminui
 * ({@link escalaNoPapel}); o nome, não.
 */
export const COLUNAS_DO_PAPEL = [
  { id: "fil", cima: "Fil", baixo: "", mm: 6, grupo: "fil" },
  { id: "icms", cima: "ICMS", baixo: "%CKT", mm: 17.1, grupo: "icms" },
  { id: "ultPr", cima: "Ult.Pr", baixo: "Cla", mm: 8.4, grupo: "entrada" },
  { id: "net", cima: "NET", baixo: "ST ult ent", mm: 11.8, grupo: "entrada" },
  { id: "ultEnt", cima: "Valor", baixo: "Data", mm: 11, grupo: "entrada" },
  { id: "qtUltEnt", cima: "Qde", baixo: "C.Méd.F", mm: 10, grupo: "entrada" },
  { id: "mes0", cima: "Atual", baixo: "P.Pend", mm: 9.5, grupo: "venda", mes: 0 },
  { id: "mes1", cima: "(mês −1)", baixo: "Tr:", mm: 8.8, grupo: "venda", mes: 1 },
  { id: "mes2", cima: "(mês −2)", baixo: "G. Mês", mm: 10.8, grupo: "venda", mes: 2 },
  { id: "mes3", cima: "(mês −3)", baixo: "", mm: 8.8, grupo: "venda", mes: 3 },
  { id: "res", cima: "Res", baixo: "Cobe.R", mm: 9.2, grupo: "estoque" },
  { id: "disp", cima: "Disp", baixo: "Avar", mm: 10.1, grupo: "estoque" },
  { id: "cobe", cima: "Cobe", baixo: "Venc", mm: 10.1, grupo: "estoque" },
  { id: "pv", cima: "PV", baixo: "MC", mm: 8.8, grupo: "preco" },
  { id: "revista", cima: "P.Revista", baixo: "P.Oferta", mm: 9.6, grupo: "preco" },
  { id: "fut", cima: "Fut", baixo: "Fin", mm: 11.4, grupo: "simulado" },
  { id: "ipi", cima: "%IPI", baixo: "%ST", mm: 7.4, grupo: "tributacao" },
  { id: "iva", cima: "%IVA", baixo: "", mm: 7.4, grupo: "tributacao" },
  { id: "compraQde", cima: "Qde", baixo: "Bonif", mm: 12.4, grupo: "compra", escrever: true },
  { id: "compraPreco", cima: "Preço", baixo: "", mm: 12.5, grupo: "compra", escrever: true },
  { id: "verba", cima: "%", baixo: "R$", mm: 11, grupo: "verba", escrever: true },
  { id: "aliquota", cima: "Alíquota Efetiva", baixo: "CBS+IBS R$", mm: 15.4, grupo: "reforma" },
  { id: "netDep", cima: "NET dep.", baixo: "GROSS dep.", mm: 13.3, grupo: "reforma" },
  { id: "dif", cima: "Dif %", baixo: "Dif R$", mm: 12.4, grupo: "reforma" },
] as const satisfies readonly ColunaDoPapel[];

export type IdDaColuna = (typeof COLUNAS_DO_PAPEL)[number]["id"];

/** A lista com o tipo largo, para o desenho ler `mes` e `escrever` de qualquer coluna. */
export const COLUNAS: ReadonlyArray<ColunaDoPapel & { id: IdDaColuna }> = COLUNAS_DO_PAPEL;

/**
 * O painel do produto, à esquerda das colunas. Com elas (253,2mm) soma 284,8: a A4 deitada tem 285 entre as margens, e
 * passar disso, mesmo por um fio, faz o Chrome encolher a página inteira.
 */
export const LARGURA_DO_PAINEL_MM = 31.6;

/** Os nomes de cima e de baixo de cada coluna, com os meses pelo nome (`rotulosDosMeses`). */
export function titulosDoPapel(meses: string[]): [cima: string, baixo: string][] {
  return COLUNAS.map((c) => [c.mes === undefined ? c.cima : (meses[c.mes] ?? c.cima), c.baixo]);
}

/**
 * O nome de uma coluna no TOTAL: a soma leva "T." na frente (Gabriel, 23/12/2026: "as células que são somatórias devem ter
 * um "t" antes"). A Cobe e a Cobe.R são divisão, e não soma.
 */
export function tituloDaSoma(titulo: string): string {
  return titulo === "" || titulo.startsWith("Cobe") ? titulo : `T.${titulo}`;
}

/**
 * A letra do papel inteiro, em pt: a mesma do `.relatorio-pre-compra` no `globals.css`. Uma letra só (Gabriel,
 * 30/12/2026: "letras menores e padronizadas"), a Arial do relatório de produção: mais estreita que a Geist da tela, cabe
 * mais em cada coluna.
 */
export const LETRA_DO_PAPEL_PT = 7;
/** O menor tamanho a que um texto comprido chega. */
const ESCALA_MINIMA = 0.55;
/** O recuo de 0,5mm dos dois lados da célula. */
const RECUO_DA_CELULA_MM = 1;
/** O texto pode entrar no recuo por este tanto antes de diminuir: o comum não encolhe por um fio. */
const TOLERANCIA_MM = 0.3;
const MM_POR_PT = 25.4 / 72;

/**
 * A largura de cada caractere da Arial, em milésimos da altura da letra: [normal, negrito, caracteres]. É a tabela da
 * própria fonte, só com o que o papel escreve nas colunas (a sp67 confere com o medido no navegador). O que não está aqui
 * conta como uma letra larga: erra para o lado seguro.
 */
const LARGURAS_DA_ARIAL: readonly (readonly [number, number, string])[] = [
  [556, 556, "0123456789"],
  [278, 278, " .,/"],
  [889, 889, "%"],
  [333, 333, "-()"],
  [584, 584, "+−"],
  [1000, 1000, "—"],
  [278, 278, "Ií"],
  [667, 667, "PSEVXY"],
  [667, 722, "ABK"],
  [722, 722, "CDHNRU"],
  [611, 611, "FTZ"],
  [833, 833, "M"],
  [778, 778, "GOQ"],
  [833, 889, "m"],
  [222, 278, "il"],
  [333, 389, "r"],
  [278, 333, "ft"],
  [500, 556, "cksvxy"],
  [556, 611, "bdghnopqu"],
  [556, 556, "aeéê"],
];
const LARGURA_DE_CADA = new Map(LARGURAS_DA_ARIAL.flatMap(([normal, negrito, letras]) => [...letras].map((ch) => [ch, [normal, negrito] as const] as const)));

/** A largura de um texto na letra do papel (7pt), em mm. Uma conta, e não uma medida: as folhas são milhares de células. */
export function larguraNoPapel(texto: string, negrito: boolean): number {
  const milesimos = [...texto].reduce((soma, ch) => soma + (LARGURA_DE_CADA.get(ch)?.[negrito ? 1 : 0] ?? 833), 0);
  return (milesimos / 1000) * LETRA_DO_PAPEL_PT * MM_POR_PT;
}

/**
 * Quanto da letra normal o texto usa para caber numa coluna de `mm`: 1 quando cabe; menor que 1 quando não. É a regra da
 * grade (`escalaParaCaber`, Gabriel, 02/12/2026) com a largura em mm. Sem ela, o que não cabe sai cortado no papel, e um
 * número cortado é um número errado.
 */
export function escalaNoPapel(texto: string, mm: number, negrito: boolean): number {
  return escalaParaALargura(larguraNoPapel(texto, negrito), mm - RECUO_DA_CELULA_MM, TOLERANCIA_MM);
}

function escalaParaALargura(largura: number, cabe: number, tolerancia: number): number {
  return largura <= cabe + tolerancia ? 1 : Math.max(ESCALA_MINIMA, cabe / largura);
}

/** A letra do resumo do fornecedor, em pt: a mesma dos produtos (Gabriel, 30/12/2026). */
export const LETRA_DO_RESUMO_PT = LETRA_DO_PAPEL_PT;
/** O recuo de 0,6mm dos dois lados da célula do resumo, mais os fios. */
const RECUO_E_FIOS_DO_RESUMO_MM = 1.4;

const repetir = (vezes: number, larguras: number[]): number[] => Array.from({ length: vezes }, () => larguras).flat();

/**
 * As colunas do Resumo Faturamento e do Resumo Impostos, em milímetros (284,8, como as do produto).
 * Até 23/12/2026 as 24 eram iguais (11,5mm): sobrava no %CKT e faltava no faturado, e o total de
 * 1.494.306 saía "1.494.30". Agora cada uma tem o espaço do seu número: milhões no faturado e no
 * CMV, o ICMS mais comprido inteiro. Ver a sp89.
 */
export const LARGURAS_DO_FATURAMENTO_MM = [
  8, // FIL
  ...repetir(4, [14.1, 14.1, 11, 11.6, 9, 9.4]), // RL(Fat) · CMV · %LB · Peso · RL/Kg · %CKT
];
export const LARGURAS_DO_IMPOSTO_MM = [
  8, 21.8, 11.2, 11.9, // FIL · ICMS · PIS/COF · %LB Min
  ...repetir(3, [14.1, 14.1, 9.2, 11.8, 8.5, 11.6, 8]), // Faturado · CMV · %LB · ST · %ST · PIS/COF · %P/C
];

/** O mesmo que {@link escalaNoPapel} para o resumo, onde a célula tem um recuo maior e fios dos dois lados. */
export function escalaNoResumo(texto: string, mm: number, negrito: boolean): number {
  return escalaParaALargura(larguraNoPapel(texto, negrito), mm - RECUO_E_FIOS_DO_RESUMO_MM, 0.1);
}
