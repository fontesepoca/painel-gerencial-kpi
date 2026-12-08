/**
 * dd1 — filtros do dashboard na URL, atalhos de período, cor por sentido (07/12/2026) e base livre (08/12/2026).
 *
 *   node --experimental-strip-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/plataforma/validacao/dd1_filtros_do_dashboard.mjs
 *
 * Roda os módulos REAIS do front. Não toca no banco nem no navegador.
 */
import {
  lerFiltros, paraQuery, paraApi, periodoPadrao, atalho, atalhosDoDashboard, atalhosDaBase, baseDe, ajustar,
} from "../../../client-new-kpi/lib/dashboardDre/filtros.ts";
import { sentido } from "../../../client-new-kpi/lib/dashboardDre/sentido.ts";

let falhas = 0;
let n = 0;
function afirmar(ok, oque, detalhe = "") {
  n++;
  console.log(`  ${ok ? "ok   " : "FALHA"} ${oque}${detalhe ? "   " + detalhe : ""}`);
  if (!ok) falhas++;
}
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const hoje = new Date(2026, 11, 7); // 07/12/2026

console.log("\n══ dd1 — dashboard: filtros, base e sentido ══\n");

// Período padrão: o mês fechado mais recente.
afirmar(igual(periodoPadrao(hoje), { inicio: "2026-11-01", fim: "2026-11-30" }), "padrão: novembro/2026 (mês fechado)");
afirmar(igual(periodoPadrao(new Date(2026, 0, 15)), { inicio: "2025-12-01", fim: "2025-12-31" }), "padrão em janeiro: dezembro do ano anterior");

// Atalhos.
afirmar(igual(atalho("ytd", hoje), { inicio: "2026-01-01", fim: "2026-11-30" }), "YTD: de janeiro ao último mês fechado");
afirmar(igual(atalho("12m", hoje), { inicio: "2025-12-01", fim: "2026-11-30" }), "últimos 12 meses fechados");
afirmar(igual(atalho("trimestre", hoje), { inicio: "2026-09-01", fim: "2026-11-30" }), "último trimestre fechado (3 meses)");

// URL ↔ filtros.
const f = lerFiltros(new URLSearchParams("filiais=7,12&inicio=2026-07-01&fim=2026-07-31&regime=caixa&comparacao=ano-anterior&baixas=0"), hoje);
afirmar(igual(f.filiais, ["7", "12"]) && f.regime === "caixa" && f.comparacao === "ano-anterior" && f.ocultarBaixas === false,
  "lê tudo da URL");
afirmar(f.baseInicio === "2025-07-01" && f.baseFim === "2025-07-31", "a base de uma comparação pronta é calculada, não lida", `${f.baseInicio}..${f.baseFim}`);

const vazio = lerFiltros(new URLSearchParams(""), hoje);
afirmar(vazio.filiais.length === 0 && vazio.regime === "competencia" && vazio.comparacao === "anterior" && vazio.ocultarBaixas === true,
  "sem URL: sem filiais, competência, anterior, baixas ocultas");
afirmar(vazio.inicio === "2026-11-01" && vazio.baseInicio === "2026-10-01" && vazio.baseFim === "2026-10-31",
  "e o período padrão, com outubro de base");

const ida = paraQuery(f);
afirmar(igual(lerFiltros(new URLSearchParams(ida), hoje), f), "paraQuery ↔ lerFiltros dão a volta inteira", ida);
afirmar(!ida.includes("baseInicio"), "comparação pronta não grava a base na URL (ela acompanha o principal)", ida);

const ruim = lerFiltros(new URLSearchParams("inicio=lixo&fim=2026-07-31&comparacao=orcado&regime=xyz"), hoje);
afirmar(ruim.inicio === "2026-11-01" && ruim.comparacao === "anterior" && ruim.regime === "competencia",
  "valor inválido na URL cai no padrão, em vez de quebrar a tela");

const invertido = lerFiltros(new URLSearchParams("inicio=2026-08-01&fim=2026-07-01"), hoje);
afirmar(invertido.inicio === "2026-11-01", "período com início depois do fim cai no padrão");

// ── A base escolhida pela pessoa (08/12/2026) ──────────────────────────────────────────────
const livre = lerFiltros(new URLSearchParams("filiais=7&inicio=2026-11-01&fim=2026-11-30&comparacao=personalizado&baseInicio=2026-03-01&baseFim=2026-05-31"), hoje);
afirmar(livre.comparacao === "personalizado" && livre.baseInicio === "2026-03-01" && livre.baseFim === "2026-05-31",
  "base personalizada vem da URL, de qualquer tamanho");
const idaLivre = paraQuery(livre);
afirmar(igual(lerFiltros(new URLSearchParams(idaLivre), hoje), livre), "a base personalizada dá a volta pela URL", idaLivre);

const livreRuim = lerFiltros(new URLSearchParams("inicio=2026-11-01&fim=2026-11-30&comparacao=personalizado&baseInicio=2026-05-31&baseFim=2026-03-01"), hoje);
afirmar(livreRuim.comparacao === "anterior" && livreRuim.baseInicio === "2026-10-01",
  "base personalizada inválida cai em período anterior");

const corpo = paraApi(livre);
afirmar(corpo.baseInicio === "2026-03-01" && corpo.baseFim === "2026-05-31" && corpo.comparacao === "personalizado"
  && corpo.dataInicio === "2026-11-01", "a API recebe a base explícita");
afirmar(paraApi(f).baseInicio === "2025-07-01", "e também a de uma comparação pronta: a API apura a base que a tela mostra");

// A regra de base (espelho do PeriodosDoDashboard.cs; os casos são os do dc114).
const casos = [
  ["2026-07-01", "2026-07-31", "anterior", "2026-06-01", "2026-06-30"],
  ["2026-07-01", "2026-09-30", "anterior", "2026-04-01", "2026-06-30"],
  ["2026-01-01", "2026-02-28", "anterior", "2025-11-01", "2025-12-31"],
  ["2025-12-01", "2026-11-30", "anterior", "2024-12-01", "2025-11-30"],
  ["2026-01-10", "2026-02-05", "anterior", "2025-12-14", "2026-01-09"],
  ["2026-07-01", "2026-07-31", "ano-anterior", "2025-07-01", "2025-07-31"],
  ["2024-02-01", "2024-02-29", "ano-anterior", "2023-02-01", "2023-02-28"],
  ["2025-02-01", "2025-02-28", "ano-anterior", "2024-02-01", "2024-02-29"],
  ["2026-03-10", "2026-03-20", "ano-anterior", "2025-03-10", "2025-03-20"],
];
for (const [i, fi, c, ei, ef] of casos) {
  const b = baseDe(i, fi, c);
  afirmar(b.inicio === ei && b.fim === ef, `base ${c} de ${i}..${fi}`, `${b.inicio}..${b.fim}`);
}

// O rascunho: a base acompanha o principal até a pessoa mexer nela.
const acompanha = ajustar(vazio, { inicio: "2026-07-01", fim: "2026-09-30" });
afirmar(acompanha.baseInicio === "2026-04-01" && acompanha.baseFim === "2026-06-30",
  "mudar o principal recalcula a base de uma comparação pronta");
const fixa = ajustar(livre, { inicio: "2026-07-01", fim: "2026-07-31" });
afirmar(fixa.baseInicio === "2026-03-01" && fixa.baseFim === "2026-05-31", "base personalizada não muda com o principal");
const editada = ajustar(vazio, { baseInicio: "2026-01-01" });
afirmar(editada.comparacao === "personalizado" && editada.baseInicio === "2026-01-01" && editada.baseFim === "2026-10-31",
  "editar uma data da base torna a base personalizada");
const incompleto = ajustar(vazio, { inicio: "" });
afirmar(incompleto.baseInicio === "2026-10-01" && incompleto.baseFim === "2026-10-31",
  "principal incompleto (data apagada) não recalcula a base com lixo");
const deVolta = ajustar(livre, { comparacao: "ano-anterior" });
afirmar(deVolta.baseInicio === "2025-11-01" && deVolta.baseFim === "2025-11-30",
  "escolher uma comparação pronta recalcula a base a partir do principal");

// Sentido (cor).
afirmar(sentido(500, true) === "favoravel", "receita subiu: favorável");
afirmar(sentido(-500, true) === "desfavoravel", "receita caiu: desfavorável");
afirmar(sentido(500, false) === "desfavoravel", "despesa subiu: desfavorável");
afirmar(sentido(-500, false) === "favoravel", "despesa caiu: favorável");
afirmar(sentido(0, true) === "neutro" && sentido(null, true) === "neutro", "zero ou ausente: neutro");

// Os atalhos no formato do menu de relógio (o mesmo do DRE Gerencial).
const lista = atalhosDoDashboard(new Date(2026, 7, 15)); // 15/08/2026
afirmar(lista.length === 5, "cinco atalhos no menu", String(lista.length));
const relativos = lista.filter((a) => a.id !== "ano-passado");
afirmar(relativos.every((a) => a.dataFim === "2026-07-31"), "os móveis terminam no último mês fechado");
afirmar(lista[0].dataInicio === "2026-07-01" && lista[3].dataInicio === "2025-08-01",
  "do mês fechado aos 12 meses", `${lista[0].dataInicio} · ${lista[3].dataInicio}`);
const anoPassado = lista.find((a) => a.id === "ano-passado");
afirmar(anoPassado?.dataInicio === "2025-01-01" && anoPassado?.dataFim === "2025-12-31", "ano passado: o ano civil inteiro");
afirmar(new Set(lista.map((a) => a.id)).size === lista.length, "ids únicos (são chaves de lista)");

// Os atalhos da BASE: as duas comparações prontas primeiro, depois os períodos fixos.
const daBase = atalhosDaBase({ inicio: "2026-11-01", fim: "2026-11-30" }, hoje);
afirmar(daBase[0].id === "anterior" && daBase[0].dataInicio === "2026-10-01" && daBase[0].dataFim === "2026-10-31",
  "1º atalho da base: período anterior ao principal");
afirmar(daBase[1].id === "ano-anterior" && daBase[1].dataInicio === "2025-11-01", "2º: o mesmo período do ano anterior");
afirmar(daBase.length === 7 && new Set(daBase.map((a) => a.id)).size === 7, "e os cinco períodos fixos, com ids únicos");

console.log(falhas === 0 ? `\n✓ dd1 passou — ${n} conferências\n` : `\n✗ ${falhas} falha(s) de ${n}\n`);
process.exit(falhas === 0 ? 0 : 1);
