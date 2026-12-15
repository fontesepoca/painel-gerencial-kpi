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

/**
 * As 26 colunas da folha, em milímetros (A4 deitada: 297 − 2 × 8 de margem = 281). Larguras fixas
 * e iguais em todas as tabelas da folha: o cabeçalho das colunas sai uma vez, e as colunas de cada
 * produto alinham com ele.
 */
export const LARGURAS_MM = [9, 9, 5, 12, 13, 13, 11, 11, 11, 11, 10, 11, 8, 12, 13, 10, 10, 11, 12, 8, 10, 11, 11, 13, 13, 12];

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
