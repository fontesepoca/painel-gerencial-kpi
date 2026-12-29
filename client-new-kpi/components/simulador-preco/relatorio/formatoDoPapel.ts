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

/** A margem dos lados da folha (o `@page`). 6mm, e não 8: a letra de 9pt pede ~285mm de colunas. */
export const MARGEM_LATERAL_MM = 6;

/**
 * As 23 colunas da folha, em milímetros (A4 deitada: 297 − 2 × 6 de margem = 285; somam 284,8, porque
 * passar da folha, mesmo por um fio, faz o Chrome encolher a página inteira). Larguras fixas
 * e iguais em todas as tabelas da folha, para as colunas dos produtos alinharem entre si. Cada uma
 * cabe o seu maior conteúdo comum a 9pt (medido na Geist com o fornecedor 234, 23/12/2026) entre os
 * fios; o raro, maior que isso, diminui ({@link escalaNoPapel}). Ver a sp67.
 *
 * Eram 26 até 23/12/2026. A largura é o limite da letra, então Cla, Verba R$ e GROSS dep. desceram
 * para a linha 2 da coluna vizinha, que estava vazia: nada saiu do papel e a letra foi de 8 a 9pt. A 24ª (os
 * preços revista e oferta, 23/12/2026) usa a folga das outras: o Ult.Pr de 1.000 para cima, o Fut, o Fin e o Preço
 * negociado de 100 para cima e a Verba R$ de 10 para cima, que são raros, saem um pouco menores.
 *
 * 23 desde 29/12/2026 (Gabriel): a CBS e o IBS viraram uma coluna, a Alíquota Efetiva. Ela ficou com a largura das
 * duas (11,1 + 11,1), que é o que o título pede para sair numa linha só; as outras colunas não mudaram.
 */
export const LARGURAS_MM = [
  7.6, 15.3, 10.4, // Fil · ICMS/%CKT · Ult.Pr/Cla
  14.7, 12.3, // Valor/Data · Qde/C.Méd.F
  11.1, 11.1, 13, 11.1, // os 4 meses (com P.Pend, Tr: e, no terceiro, G. Mês, que tem centavos)
  11.1, 13.1, 10.6, // Res/Cobe.R · Disp/Avar · Cobe/Venc
  10.9, 11.1, 14.1, // PV/MC · P.Revista/P.Oferta (o rótulo tem 10,7mm) · Fut/Fin
  8.5, 11.7, // %IPI/%ST · %IVA/ST ult ent (o rótulo tem 11mm)
  11.1, 13.1, 11.1, // Qde/Bonif · Preço · Verba %/R$
  22.2, 14.2, 15.4, // Alíquota Efetiva/CBS+IBS R$ · NET dep./GROSS dep. · Dif
];

/** A letra dos números do produto, em pt: a mesma do `.relatorio-pre-compra` no `globals.css`. */
export const LETRA_DO_PAPEL_PT = 9;
/** O menor tamanho a que um texto comprido chega (5pt). Só os ICMS longos ("TRIB-E18%/S18%") chegam perto. */
const ESCALA_MINIMA = 0.55;
/** Os fios dos dois lados da célula: 0,4mm na coluna entre duas etapas; nas outras, menos. */
const FIOS_MM = 0.4;

/** Quanto cada caractere ocupa a 9pt, em mm: normal e negrito (Geist, medido no navegador em 23/12/2026). */
function larguraDoCaractere(ch: string, negrito: boolean): number {
  if (ch >= "0" && ch <= "9") return negrito ? 2.02 : 1.91;
  if (ch === "," || ch === ".") return negrito ? 0.75 : 0.67;
  if (ch === " ") return 0.8;
  if (ch === "%") return 2.6;
  if (ch === "m" || ch === "M") return 2.8;
  if (ch === "+" || ch === "−") return 1.8;
  if (ch === "-" || ch === "/" || ch === "(" || ch === ")") return 1.3;
  if (ch === "I") return 0.9;
  if (ch >= "a" && ch <= "z") return 1.6;
  return negrito ? 2.1 : 2;
}

/** A largura de um texto a 9pt, em mm. Uma conta, e não uma medida: as folhas são centenas de células. */
export function larguraNoPapel(texto: string, negrito: boolean): number {
  return [...texto].reduce((soma, ch) => soma + larguraDoCaractere(ch, negrito), 0);
}

/**
 * Quanto da letra normal o texto usa para caber na coluna: 1 quando cabe; menor que 1 quando não. É a
 * regra da grade (`escalaParaCaber`, Gabriel, 02/12/2026) com a largura em mm. Sem ela, o que não cabe
 * sai cortado no papel, e um número cortado é um número errado.
 */
export function escalaNoPapel(texto: string, coluna: number, negrito: boolean): number {
  // A tolerância: a conta erra um pouco para mais, e o comum não pode diminuir à toa.
  return escalaParaALargura(larguraNoPapel(texto, negrito), (LARGURAS_MM[coluna] ?? 0) - FIOS_MM, 0.25);
}

function escalaParaALargura(largura: number, cabe: number, tolerancia: number): number {
  return largura <= cabe + tolerancia ? 1 : Math.max(ESCALA_MINIMA, cabe / largura);
}

/** A letra do resumo do fornecedor, em pt: a mesma do `.rpc-resumo` no `globals.css`. */
export const LETRA_DO_RESUMO_PT = 7;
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

/** O mesmo que {@link escalaNoPapel} para o resumo: quanto da letra de 7pt o texto usa numa coluna de `mm`. */
export function escalaNoResumo(texto: string, mm: number, negrito: boolean): number {
  const largura = (larguraNoPapel(texto, negrito) * LETRA_DO_RESUMO_PT) / LETRA_DO_PAPEL_PT;
  return escalaParaALargura(largura, mm - RECUO_E_FIOS_DO_RESUMO_MM, 0.1);
}

/** A etapa da leitura de cada linha, da esquerda para a direita: hoje → simulado → negociação → reforma. */
export type EtapaDoPapel = "hoje" | "simulado" | "tributacao" | "negociacao" | "reforma";

/**
 * A etapa de cada coluna, para o fio mais grosso entre uma etapa e outra. Até 23/12/2026 ela também
 * dava a cor do fundo; a cor agora é da filial (`corDaFilial`).
 */
export const ETAPAS_DAS_COLUNAS: EtapaDoPapel[] = [
  ...Array<EtapaDoPapel>(14).fill("hoje"),
  "simulado",
  "tributacao", "tributacao",
  "negociacao", "negociacao", "negociacao",
  "reforma", "reforma", "reforma",
];
