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

/** A margem dos lados da folha (o `@page`). 6mm, e não 8: a letra de 8pt pede ~284mm de colunas. */
export const MARGEM_LATERAL_MM = 6;

/**
 * As 26 colunas da folha, em milímetros (A4 deitada: 297 − 2 × 6 de margem = 285). Larguras fixas
 * e iguais em todas as tabelas da folha: o cabeçalho das colunas sai uma vez, e as colunas de cada
 * produto alinham com ele. Cada uma cabe o seu maior conteúdo a 8pt (medido na Geist, 16/12/2026) mais
 * 1,4mm de recuo e fio: o número que não cabe é cortado pela esquerda. Ver a sp67.
 */
export const LARGURAS_MM = [
  8.6, 8.5, 5, // Fil · ICMS/%CKT · Cla
  12.7, 14.3, 12.7, // Ult.Pr · Valor/Data · Qde/C.Méd.F
  10.5, 10.5, 11, 10.5, // os 4 meses (com P.Pend, Tr:, G. Mês)
  10.5, 11.7, 9.8, // Res/Furo · Disp/Avar · Cob./Venc
  12.7, 13.5, // PV/MC · Fut/Fin
  9, 10.5, // %IPI/%ST · %IVA
  11.1, 13.5, 9.4, 10, // Qde/Bonif · Preço · Verba % · Verba R$
  10.5, 10.5, 12.7, 12.7, 12.2, // CBS · IBS · NET dep. · GROSS dep. · Dif
];

/** A etapa da leitura de cada linha, da esquerda para a direita: hoje → simulado → negociação → reforma. */
export type EtapaDoPapel = "hoje" | "simulado" | "tributacao" | "negociacao" | "reforma";

/**
 * A etapa de cada coluna, para a cor do fundo (Gabriel, 15/12/2026): Hoje sem cor; Simulado verde e
 * Negociação azul, como os grupos Preço e Compra da grade; Tributação cinza; Reforma lilás.
 */
export const ETAPAS_DAS_COLUNAS: EtapaDoPapel[] = [
  ...Array<EtapaDoPapel>(14).fill("hoje"),
  "simulado",
  "tributacao", "tributacao",
  "negociacao", "negociacao", "negociacao", "negociacao",
  "reforma", "reforma", "reforma", "reforma", "reforma",
];
