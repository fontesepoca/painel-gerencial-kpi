import { INTEIRO, MOEDA, PERCENTUAL_2, num, txt, type Celula, type Planilha } from "@/lib/excel";
import { rotuloDaClassificacao, type FiltroDeClassificacao } from "@/lib/dashboardDre/equilibrio";
import type { Ordem } from "@/lib/ordenacaoDoDetalhe";
import type { ContaDoEquilibrio, LadoDoEquilibrio, PontoDeEquilibrio } from "@/types/dashboard-dre";

/**
 * A lista de contas do Ponto de Equilíbrio para fora da tela (08/12/2026): planilha `.xlsx` e
 * página de impressão. As duas saem com **o que está na tela** — o filtro e a ordem escolhidos
 * — e dizem quais são, no cabeçalho. Junto vai a conta (receita, variáveis, fixas, PE), sem a
 * qual a lista não explica nada.
 */
export interface Exportacao {
  pe: PontoDeEquilibrio;
  /** As contas já filtradas e ordenadas, como a tabela mostra. */
  contas: readonly ContaDoEquilibrio[];
  periodo: { inicio: string; fim: string; baseInicio: string | null; baseFim: string | null };
  filtro: FiltroDeClassificacao;
  ordem: Ordem;
}

const ROTULO_DO_FILTRO: Record<FiltroDeClassificacao, string> = {
  todas: "todas as contas",
  variavel: "só as variáveis",
  fixa: "só as fixas (inclui as sem marcação)",
  "sem-marcacao": "só as sem marcação (contadas como fixas)",
};

const dataBr = (iso: string | null) => (iso ? iso.slice(0, 10).split("-").reverse().join("/") : "—");

export function descricaoDoPeriodo(p: Exportacao["periodo"]): string {
  const principal = `Principal: ${dataBr(p.inicio)} a ${dataBr(p.fim)}`;
  return p.baseInicio ? `${principal} · Base: ${dataBr(p.baseInicio)} a ${dataBr(p.baseFim)}` : principal;
}

export function descricaoDoRecorte(filtro: FiltroDeClassificacao, ordem: Ordem): string {
  const ordemTexto =
    ordem === null
      ? "maior valor no principal primeiro"
      : `${ordem.rotulo}, ${ordem.direcao === "asc" ? "crescente" : "decrescente"}`;
  return `Mostrando ${ROTULO_DO_FILTRO[filtro]} · ordem: ${ordemTexto}`;
}

export const AVISO_DA_CLASSIFICACAO =
  "Fixa ou variável vem do cadastro do Winthor (PCCONTA.FIXAVARIAVEL), usado como está; conta sem marcação conta como fixa.";

/** A diferença só faz sentido onde as fixas aparecem — ela entra nas fixas. */
const mostraDiferenca = (e: Exportacao) =>
  (e.filtro === "todas" || e.filtro === "fixa") &&
  [e.pe.atual?.conciliacao, e.pe.base?.conciliacao].some((v) => v != null && Math.abs(v) >= 0.005);

/** As linhas da conta, na ordem do modal. Percentuais em pontos (52 = 52%). */
export function linhasDaConta(): { rotulo: string; ler: (l: LadoDoEquilibrio) => number | null; percentual?: boolean }[] {
  return [
    { rotulo: "Receita líquida", ler: (l) => l.receitaLiquida },
    { rotulo: "(−) CMV", ler: (l) => l.cmv },
    { rotulo: "(−) Despesas variáveis", ler: (l) => l.variaveis },
    { rotulo: "(=) Margem de contribuição", ler: (l) => l.margemDeContribuicao },
    { rotulo: "Margem de contribuição %", ler: (l) => l.indiceDeContribuicao, percentual: true },
    { rotulo: "Despesas fixas", ler: (l) => l.fixas },
    { rotulo: "(=) Ponto de equilíbrio", ler: (l) => l.pontoDeEquilibrio },
    { rotulo: "Margem de segurança %", ler: (l) => l.margemDeSeguranca, percentual: true },
  ];
}

const soma = (contas: readonly ContaDoEquilibrio[], ler: (c: ContaDoEquilibrio) => number | null) =>
  Math.round(contas.reduce((s, c) => s + (ler(c) ?? 0), 0) * 100) / 100;

// ── Excel ──────────────────────────────────────────────────────────────────────────

const CINZA = "#64748B";
const FUNDO_CABECALHO = "#E2E8F0";
const BORDA = { peso: "fina" as const, cor: "#94A3B8" };

const cabecalho = (texto: string, alinhar: "esquerda" | "direita" = "esquerda"): Celula => ({
  v: texto,
  s: { negrito: true, fundo: FUNDO_CABECALHO, alinhar, borda: { baixo: BORDA } },
});

const comEstilo = (c: Celula, s: NonNullable<Celula["s"]>): Celula => ({ ...c, s: { ...c.s, ...s } });

export function planilhasDoEquilibrio(e: Exportacao): Planilha[] {
  const temBase = e.pe.base !== null;
  const titulo: Celula[][] = [
    [{ v: "Ponto de Equilíbrio — contas do cálculo", s: { negrito: true, tamanho: 14 } }],
    [{ v: descricaoDoPeriodo(e.periodo), s: { cor: CINZA } }],
    [{ v: descricaoDoRecorte(e.filtro, e.ordem), s: { cor: CINZA } }],
    [{ v: AVISO_DA_CLASSIFICACAO, s: { cor: CINZA } }],
    [],
  ];

  const contas: Celula[][] = [
    ...titulo,
    [
      cabecalho("Código"),
      cabecalho("Conta"),
      cabecalho("Considerada"),
      cabecalho("Principal", "direita"),
      ...(temBase ? [cabecalho("Base", "direita")] : []),
    ],
    ...e.contas.map((c) => [
      num(c.codConta, INTEIRO),
      txt(c.conta),
      txt(rotuloDaClassificacao(c)),
      num(c.atual),
      ...(temBase ? [num(c.base ?? 0)] : []),
    ]),
  ];

  const negritoEmCima = { negrito: true, borda: { cima: BORDA } };
  contas.push([
    comEstilo(txt(null), negritoEmCima),
    comEstilo(txt(`Total das ${e.contas.length} contas listadas`), negritoEmCima),
    comEstilo(txt(null), negritoEmCima),
    comEstilo(num(soma(e.contas, (c) => c.atual)), negritoEmCima),
    ...(temBase ? [comEstilo(num(soma(e.contas, (c) => c.base)), negritoEmCima)] : []),
  ]);
  if (mostraDiferenca(e)) {
    contas.push([
      txt(null),
      txt("Diferença para as Despesas Operacionais do DRE (entra nas fixas)"),
      txt(null),
      num(e.pe.atual?.conciliacao ?? null),
      ...(temBase ? [num(e.pe.base?.conciliacao ?? null)] : []),
    ]);
  }

  const calculo: Celula[][] = [
    ...titulo.slice(0, 2),
    [],
    [cabecalho("A conta"), cabecalho("Principal", "direita"), ...(temBase ? [cabecalho("Base", "direita")] : [])],
    ...linhasDaConta().map((linha) => {
      const destaque = linha.rotulo === "(=) Ponto de equilíbrio";
      const celula = (l: LadoDoEquilibrio | null) => {
        const v = l === null ? null : linha.ler(l);
        const c = num(v, linha.percentual ? PERCENTUAL_2 : MOEDA);
        return destaque ? comEstilo(c, { negrito: true, fundo: "#DBEAFE" }) : c;
      };
      return [
        destaque ? { v: linha.rotulo, s: { negrito: true, fundo: "#DBEAFE" } } : txt(linha.rotulo),
        celula(e.pe.atual),
        ...(temBase ? [celula(e.pe.base)] : []),
      ];
    }),
  ];

  return [
    { aba: "Contas", matriz: contas, larguras: [11, 48, 22, 18, ...(temBase ? [18] : [])], congelar: { colunas: 0, linhas: 6 } },
    { aba: "Cálculo", matriz: calculo, larguras: [32, 18, ...(temBase ? [18] : [])] },
  ];
}

// ── Impressão ──────────────────────────────────────────────────────────────────────

const escapar = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const moeda = (v: number | null) =>
  v === null ? "—" : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const pct = (v: number | null) =>
  v === null ? "—" : `${v.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;

/**
 * A página de impressão, inteira e sem depender do CSS do app: abre numa aba própria porque o
 * `<dialog>` vive na top layer, e conteúdo da top layer não se divide entre folhas. Papel
 * claro sempre; o cabeçalho da tabela se repete em cada folha (`thead`).
 */
export function htmlDaImpressao(e: Exportacao): string {
  const temBase = e.pe.base !== null;
  const conta = linhasDaConta()
    .map((linha) => {
      const v = (l: LadoDoEquilibrio | null) => {
        const x = l === null ? null : linha.ler(l);
        return linha.percentual ? pct(x) : moeda(x);
      };
      const destaque = linha.rotulo === "(=) Ponto de equilíbrio" ? ' class="destaque"' : "";
      return `<tr${destaque}><th>${escapar(linha.rotulo)}</th><td>${v(e.pe.atual)}</td>${temBase ? `<td>${v(e.pe.base)}</td>` : ""}</tr>`;
    })
    .join("");

  const linhas = e.contas
    .map(
      (c) =>
        `<tr><td class="cod">${c.codConta}</td><td>${escapar(c.conta)}</td><td>${escapar(rotuloDaClassificacao(c))}</td>` +
        `<td class="n">${moeda(c.atual)}</td>${temBase ? `<td class="n">${moeda(c.base ?? 0)}</td>` : ""}</tr>`,
    )
    .join("");

  const diferenca = mostraDiferenca(e)
    ? `<tr><td></td><td colspan="2">Diferença para as Despesas Operacionais do DRE (entra nas fixas)</td>` +
      `<td class="n">${moeda(e.pe.atual?.conciliacao ?? null)}</td>${temBase ? `<td class="n">${moeda(e.pe.base?.conciliacao ?? null)}</td>` : ""}</tr>`
    : "";

  return `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8">
<title>Ponto de Equilíbrio — contas do cálculo</title>
<style>
  @page { size: A4 portrait; margin: 18mm 12mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font: 10pt/1.35 system-ui, "Segoe UI", Arial, sans-serif; color: #0f172a; background: #fff; }
  h1 { font-size: 15pt; margin: 0 0 4pt; }
  h2 { font-size: 9pt; letter-spacing: .08em; text-transform: uppercase; color: #475569; margin: 14pt 0 4pt; }
  p { margin: 0 0 2pt; color: #475569; }
  table { width: 100%; border-collapse: collapse; }
  thead { display: table-header-group; }
  tr { break-inside: avoid; }
  th, td { padding: 3pt 6pt; border-bottom: .5pt solid #cbd5e1; text-align: left; }
  thead th { background: #e2e8f0; font-size: 8.5pt; text-transform: uppercase; letter-spacing: .05em; }
  td.n, .conta td, thead th.n { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  td.cod { color: #64748b; font-variant-numeric: tabular-nums; }
  .conta { width: auto; min-width: 60%; }
  .conta th { font-weight: normal; }
  .destaque th, .destaque td { font-weight: 700; background: #dbeafe; }
  /* O Chrome repete o tfoot em toda folha; o total vale uma vez, no fim. */
  tfoot { display: table-row-group; }
  tfoot td { font-weight: 700; border-top: 1pt solid #64748b; }
  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
</style></head>
<body>
  <h1>Ponto de Equilíbrio — contas do cálculo</h1>
  <p>${escapar(descricaoDoPeriodo(e.periodo))}</p>
  <p>${escapar(AVISO_DA_CLASSIFICACAO)}</p>

  <h2>A conta</h2>
  <table class="conta"><thead><tr><th></th><th class="n">Principal</th>${temBase ? '<th class="n">Base</th>' : ""}</tr></thead>
  <tbody>${conta}</tbody></table>

  <h2>Contas do cálculo</h2>
  <p>${escapar(descricaoDoRecorte(e.filtro, e.ordem))}</p>
  <table><thead><tr><th>Código</th><th>Conta</th><th>Considerada</th><th class="n">Principal</th>${temBase ? '<th class="n">Base</th>' : ""}</tr></thead>
  <tbody>${linhas}</tbody>
  <tfoot><tr><td></td><td colspan="2">Total das ${e.contas.length} contas listadas</td><td class="n">${moeda(soma(e.contas, (c) => c.atual))}</td>${temBase ? `<td class="n">${moeda(soma(e.contas, (c) => c.base))}</td>` : ""}</tr>${diferenca}</tfoot>
  </table>
</body></html>`;
}
