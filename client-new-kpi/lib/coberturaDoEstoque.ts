/**
 * O GIRO e a COBERTURA DO ESTOQUE (spec 2026-12-17-simulador-giro-e-cobertura; Gabriel, 17/12/2026:
 * "sem nenhuma brecha pra erros"). As mesmas contas na grade e no papel. Teste: sp77.
 *
 * - A venda dos meses vem do data mart da 9815: líquida e pela data da nota. `qtVendMes1..3` são os
 *   três meses fechados, e `qtVendMes` é o mês atual até ontem.
 * - O disponível vem do PCEST: gerencial − reservado − bloqueado (D4).
 * - **A) Cobertura:** Disp ÷ G. Mês, com G. Mês = média dos 3 meses fechados. É a medida estável.
 * - **B) Cobertura no ritmo:** Disp ÷ Ritmo, com Ritmo = venda até ontem ÷ dias úteis passados ×
 *   dias úteis do mês (PCDIASUTEIS). Mostra o "agora". Só a partir do 5º dia útil (D5).
 * - **TOTAL:** soma antes de dividir, nunca a média das coberturas.
 *
 * A explicação para o comprador está no RELATORIO_PRE_COMPRA.md, seção 6.
 */

/** Abaixo de 1 mês: risco de faltar (vermelho). Acima de 3 meses: estoque parado (âmbar). */
export const COBERTURA_MINIMA = 1;
export const COBERTURA_MAXIMA = 3;

/** Dias úteis FECHADOS (até ontem) para haver ritmo: 4, ou seja, hoje é o 5º dia útil (D5). */
export const DIAS_UTEIS_MINIMOS = 4;

const nvl0 = (v: number | null | undefined): number => (v === null || v === undefined || Number.isNaN(v) ? 0 : v);
const duasCasas = (v: number): number => Math.round(v * 100) / 100;

const INTEIRO = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const ATE_DUAS = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
const DUAS = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const UMA = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const qtd = (v: number) => (Number.isInteger(v) ? INTEIRO.format(v) : ATE_DUAS.format(v));

/** G. Mês: a média da venda líquida dos 3 meses fechados, em duas casas. Nulo conta 0. */
export function giroDoMes(m1: number | null | undefined, m2: number | null | undefined, m3: number | null | undefined): number {
  return duasCasas((nvl0(m1) + nvl0(m2) + nvl0(m3)) / 3);
}

/** As vendas e os dias úteis do giro diário de uma linha. */
export interface EntradaDoGiroDiario {
  /** O mês atual até ontem. */
  m0: number | null | undefined;
  m1: number | null | undefined;
  m2: number | null | undefined;
  m3: number | null | undefined;
  /** Dias úteis da filial do 1º dia de 3 meses atrás até hoje (PCDIASUTEIS). */
  dias: number | null | undefined;
}

/** O ROUND(x, 2) do Oracle: metade para longe do zero, também no negativo. */
const roundOracle2 = (v: number): number => Math.sign(v) * Math.round(Math.abs(v) * 100) / 100;

/**
 * G. dia: o giro médio diário, a conta do `GiroDia` da 9815 (spec 2026-12-18-simulador-giro-diario):
 * (mês atual + os 3 meses fechados) ÷ dias úteis do período, em duas casas. Sem dia útil, 0.
 */
export function giroDiario(e: EntradaDoGiroDiario): number {
  const dias = nvl0(e.dias);
  if (dias <= 0) return 0;
  return roundOracle2((nvl0(e.m0) + nvl0(e.m1) + nvl0(e.m2) + nvl0(e.m3)) / dias);
}

/** O hover do G. dia com a conta da linha. */
export function dicaDoGiroDiario(e: EntradaDoGiroDiario): string {
  const dias = nvl0(e.dias);
  if (dias <= 0) return "Filial sem dias úteis cadastrados no período (PCDIASUTEIS): G. dia 0, como na 9815.";
  const partes = [e.m3, e.m2, e.m1, e.m0].map(nvl0);
  const soma = partes.reduce((s, v) => s + v, 0);
  return (
    `${partes.map(qtd).join(" + ")} = ${qtd(soma)} vendidos em ${INTEIRO.format(dias)} dias úteis = ` +
    `${DUAS.format(giroDiario(e))} por dia (3 meses fechados + este mês até ontem; dias úteis até hoje, como a 9815).`
  );
}

/**
 * A) Quantos meses o disponível dura no giro (Disp ÷ G. Mês). Com estoque e sem giro, `Infinity`
 * ("s/giro", parado). Sem estoque e sem giro, ou sem o disponível, `null`. Disponível negativo conta 0.
 */
export function coberturaEmMeses(disponivel: number | null | undefined, giroMes: number | null | undefined): number | null {
  if (disponivel === null || disponivel === undefined || Number.isNaN(disponivel)) return null;
  const giro = giroMes ?? 0;
  if (giro <= 0) return disponivel > 0 ? Infinity : null;
  return Math.max(0, disponivel) / giro;
}

export type SinalDaCobertura = "falta" | "parado";
export function sinalDaCobertura(meses: number | null): SinalDaCobertura | null {
  if (meses === null) return null;
  if (meses < COBERTURA_MINIMA) return "falta";
  if (meses > COBERTURA_MAXIMA) return "parado";
  return null;
}

/** O ritmo do mês atual, ou o motivo de não haver um. */
export type RitmoDoMes =
  | { tipo: "ritmo"; porMes: number; vendaAteOntem: number; diasPassados: number; diasDoMes: number }
  | { tipo: "cedo"; diasPassados: number }
  | { tipo: "semCalendario" }
  | { tipo: "semVenda" };

/**
 * B) Quanto o mês deve fechar no ritmo de agora: venda até ontem ÷ dias úteis passados × dias úteis
 * do mês. A ordem dos motivos importa:
 * 1. sem calendário na filial;
 * 2. cedo demais (antes do 5º dia útil; o dia 1º cai aqui, nunca em "s/venda");
 * 3. nada vendido.
 */
export function ritmoDoMes(vendaAteOntem: number | null | undefined, diasPassados: number, diasDoMes: number): RitmoDoMes {
  if (!(diasDoMes > 0)) return { tipo: "semCalendario" };
  if (!(diasPassados >= DIAS_UTEIS_MINIMOS)) return { tipo: "cedo", diasPassados: nvl0(diasPassados) };
  const venda = nvl0(vendaAteOntem);
  if (venda <= 0) return { tipo: "semVenda" };
  return { tipo: "ritmo", porMes: (venda / diasPassados) * diasDoMes, vendaAteOntem: venda, diasPassados, diasDoMes };
}

/** B) Disp ÷ Ritmo. Só há número com ritmo; sem disponível, `null`. Disponível negativo conta 0. */
export function coberturaNoRitmo(disponivel: number | null | undefined, ritmo: RitmoDoMes): number | null {
  if (ritmo.tipo !== "ritmo") return null;
  if (disponivel === null || disponivel === undefined || Number.isNaN(disponivel)) return null;
  return Math.max(0, disponivel) / ritmo.porMes;
}

/** TOTAL da cobertura A: Σ Disp ÷ Σ G. Mês das filiais (cada filial UMA vez). */
export function coberturaDoTotal(filiais: ReadonlyArray<{ disp: number; giro: number }>): number | null {
  if (filiais.length === 0) return null;
  const disp = filiais.reduce((s, f) => s + Math.max(0, nvl0(f.disp)), 0);
  const giro = filiais.reduce((s, f) => s + nvl0(f.giro), 0);
  return coberturaEmMeses(disp, giro);
}

/** TOTAL da cobertura B: Σ Disp ÷ Σ Ritmo, só das filiais com ritmo. Nenhuma com ritmo: `null`. */
export function coberturaNoRitmoDoTotal(filiais: ReadonlyArray<{ disp: number; ritmo: RitmoDoMes }>): number | null {
  let disp = 0;
  let porMes = 0;
  for (const f of filiais) {
    if (f.ritmo.tipo !== "ritmo") continue;
    disp += Math.max(0, nvl0(f.disp));
    porMes += f.ritmo.porMes;
  }
  return porMes > 0 ? disp / porMes : null;
}

/** "6,5 m"; parado, "s/giro"; sem nada, vazio. */
export function textoDaCobertura(meses: number | null): string {
  if (meses === null) return "";
  return meses === Infinity ? "s/giro" : `${UMA.format(meses)} m`;
}

/** "4,3 m"; antes do 5º dia útil ou sem calendário, "—"; nada vendido no mês, "s/venda no mês". */
export function textoDoRitmo(ritmo: RitmoDoMes, meses: number | null, onde: "grade" | "papel" = "grade"): string {
  if (ritmo.tipo === "cedo" || ritmo.tipo === "semCalendario") return "—";
  // No papel a coluna tem 10,5mm: "s/venda no mês" não cabe (Gabriel, 17/12/2026).
  if (ritmo.tipo === "semVenda") return onde === "papel" ? "s/vnd" : "s/venda no mês";
  return meses === null ? "" : `${UMA.format(meses)} m`;
}

/**
 * O hover da Cobe com a conta da linha. `m1` é o mês passado e `m3` o mais antigo. `rotulos` vem do
 * mais antigo ao mais novo, como os títulos da grade: [m3, m2, m1].
 */
export function dicaDaCobertura(a: {
  disp: number | null | undefined;
  m1: number | null | undefined;
  m2: number | null | undefined;
  m3: number | null | undefined;
  rotulos: readonly [string, string, string];
}): string {
  const disp = Math.max(0, nvl0(a.disp));
  const giro = giroDoMes(a.m1, a.m2, a.m3);
  const meses = coberturaEmMeses(a.disp, giro);
  if (meses === null) return "Sem estoque disponível e sem venda nos 3 meses fechados.";
  if (meses === Infinity) return `Sem venda nos 3 meses fechados: estoque parado (${qtd(disp)} disponível).`;
  const [r3, r2, r1] = a.rotulos;
  return (
    `${qtd(disp)} disponível ÷ ${qtd(giro)} por mês ` +
    `(${r3} ${qtd(nvl0(a.m3))} + ${r2} ${qtd(nvl0(a.m2))} + ${r1} ${qtd(nvl0(a.m1))}, ÷ 3) = ${UMA.format(meses)} meses`
  );
}

/** O hover da Cobe ritmo com a conta da linha, ou o motivo de não haver número. */
export function dicaDoRitmo(a: { disp: number | null | undefined; ritmo: RitmoDoMes }): string {
  const r = a.ritmo;
  if (r.tipo === "semCalendario") return "Filial sem calendário de dias úteis neste mês (PCDIASUTEIS): sem ritmo para projetar.";
  if (r.tipo === "cedo") return `Só a partir do 5º dia útil (hoje é o ${r.diasPassados + 1}º): poucos dias dariam uma projeção enganosa.`;
  if (r.tipo === "semVenda") return "Nada vendido neste mês até ontem: sem ritmo para projetar.";
  const meses = coberturaNoRitmo(a.disp, r) ?? 0;
  const ritmo = INTEIRO.format(r.porMes);
  return (
    `${qtd(r.vendaAteOntem)} vendidos em ${r.diasPassados} de ${r.diasDoMes} dias úteis → ${ritmo} no mês. ` +
    `${qtd(Math.max(0, nvl0(a.disp)))} ÷ ${ritmo} = ${UMA.format(meses)} meses`
  );
}

/**
 * Os textos dos títulos da grade, em linguagem de comprador (sem nome de tabela). A grade usa nos
 * hovers e a Tabela gabarito repete, para os dois nunca contarem histórias diferentes (spec
 * 2026-12-17-simulador-tabela-gabarito; teste: sp78).
 */
export const TEXTO_DO_MES =
  "Venda líquida da filial no mês (venda − devolução), pela data da nota. O mês atual vai até ontem.";
export const TEXTO_DO_GDIA =
  "Giro médio diário, a conta da 9815: a venda líquida dos 3 meses fechados e deste mês até ontem ÷ os dias úteis da filial no período, até hoje.";
export const TEXTO_DO_GMES = "Giro do mês: média da venda líquida dos 3 meses fechados (sem o mês atual).";
export const TEXTO_DA_COBERTURA =
  "Meses de estoque pela média de 3 meses: quanto tempo o disponível dura no giro dos 3 meses fechados. Disponível ÷ G. Mês. Vermelho abaixo de 1 mês; âmbar acima de 3 ou parado.";
export const TEXTO_DA_COBERTURA_NO_RITMO =
  "Meses de estoque pela venda deste mês: a venda até ontem projetada pelos dias úteis da filial até o fim do mês (o ritmo). Disponível ÷ ritmo. Aparece a partir do 5º dia útil.";
