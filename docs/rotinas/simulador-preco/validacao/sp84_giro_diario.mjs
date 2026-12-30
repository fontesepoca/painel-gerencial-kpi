/**
 * sp84: o giro médio diário, G. dia (spec 2026-12-18-simulador-giro-diario-design; Gabriel, 18/12/2026).
 * A conta da 9815 (QTGIRODIA, tracer de 15/12/2026): (venda do mês atual + dos 3 meses fechados) ÷ dias
 * úteis da filial do 1º dia de 3 meses atrás até HOJE, em 2 casas; sem dia útil, 0. Sem banco.
 *
 *   node --experimental-strip-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/simulador-preco/validacao/sp84_giro_diario.mjs
 */
import { readFileSync } from "node:fs";

const ler = (c) => readFileSync(c, "utf8");
const queries = ler("api-new-kpi/Infrastructure/Persistence/Queries/SimuladorPrecoQueries.cs");
const entidade = ler("api-new-kpi/Domain/Entities/ProdutoSimulado.cs");
const dtos = ler("api-new-kpi/Application/Features/SimuladorPreco/Dtos/SimuladorPrecoDtos.cs");
const servico = ler("api-new-kpi/Application/Features/SimuladorPreco/SimuladorPrecoService.cs");
const tipos = ler("client-new-kpi/types/simulador-preco.ts");
const tabela = ler("client-new-kpi/components/simulador-preco/TabelaSimulador.tsx");

let conferencias = 0;
let falhas = 0;
function ok(condicao, descricao, detalhe = "") {
  conferencias++;
  if (!condicao) {
    falhas++;
    console.log(`FALHA  ${descricao}${detalhe ? `\n       ${detalhe}` : ""}`);
  }
}
const eq = (a, b, d) => ok(JSON.stringify(a) === JSON.stringify(b), d, `esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`);

// ── 1. O SQL: os dias úteis do período, no OUTER APPLY que já existia ──
const constantes = Object.fromEntries(
  [...queries.matchAll(/const string (\w+) = \$*"""([\s\S]*?)"""/g)].map((m) => [m[1], m[2]]),
);
const p = (constantes.ConsultaPaginada ?? "").replace(/\s+/g, " ");
ok(/COUNT\(CASE WHEN DU\.DATA <= TRUNC\(SYSDATE\) THEN 1 END\) AS DIASUTEISGIRO/.test(p),
  "DIASUTEISGIRO: os dias úteis até HOJE, inclusive (a 9815 usa BETWEEN … AND hoje)");
ok(/DU\.DATA >= ADD_MONTHS\(TRUNC\(SYSDATE,'MM'\), -3\)/.test(p), "o período começa no 1º dia de 3 meses atrás");
ok(/COUNT\(CASE WHEN DU\.DATA >= TRUNC\(SYSDATE,'MM'\) AND DU\.DATA < TRUNC\(SYSDATE\) THEN 1 END\) AS DIASUTEISPASSADOS/.test(p),
  "os dias passados continuam só do mês atual");
ok(/COUNT\(CASE WHEN DU\.DATA >= TRUNC\(SYSDATE,'MM'\) THEN 1 END\) AS DIASUTEISMES/.test(p),
  "os dias do mês continuam só do mês atual");
ok(/D\.DIASUTEISGIRO AS DIASUTEISGIRO/.test(p), "a coluna sai no SELECT de fora");
ok(/NVL\(DU\.DIAVENDAS, DU\.DIAFINANCEIRO\) = 'S'/.test(p), "o mesmo filtro de dia útil da 9815");
ok(/public int DiasUteisGiro \{ get; init; \}/.test(entidade), "a entidade tem DiasUteisGiro");
ok(/int\? DiasUteisGiro,/.test(dtos) && /p\.DiasUteisGiro/.test(servico), "o DTO leva DiasUteisGiro");
ok(/diasUteisGiro: number \| null;/.test(tipos), "o tipo da linha tem diasUteisGiro");

// ── 2. A conta ──
const c = await import("@/lib/coberturaDoEstoque");
// O exemplo do tracer: em 15/12, filial 7, 74 dias úteis.
eq(c.giroDiario({ m0: 1524, m1: 2988, m2: 1392, m3: 876, dias: 74 }), 91.62, "(1.524 + 2.988 + 1.392 + 876) ÷ 74 = 91,62");
eq(c.giroDiario({ m0: 0, m1: 10, m2: 0, m3: 0, dias: 3 }), 3.33, "duas casas");
eq(c.giroDiario({ m0: 1, m1: 0, m2: 0, m3: 0, dias: 8 }), 0.13, "0,125 arredonda para cima, como o ROUND do Oracle");
eq(c.giroDiario({ m0: -1, m1: 0, m2: 0, m3: 0, dias: 8 }), -0.13, "negativo (devolução) arredonda para longe do zero, como o Oracle");
eq(c.giroDiario({ m0: 100, m1: 100, m2: 100, m3: 100, dias: 0 }), 0, "sem dia útil no período: 0, sem dividir por zero");
eq(c.giroDiario({ m0: null, m1: 30, m2: null, m3: null, dias: 10 }), 3, "venda nula conta 0");
ok(/876 \+ 1\.392 \+ 2\.988 \+ 1\.524 = 6\.780 vendidos em 74 dias úteis = 91,62 por dia/.test(
  c.dicaDoGiroDiario({ m0: 1524, m1: 2988, m2: 1392, m3: 876, dias: 74 })), "o hover mostra a conta da linha, do mês mais antigo ao atual (a ordem das colunas)",
  c.dicaDoGiroDiario({ m0: 1524, m1: 2988, m2: 1392, m3: 876, dias: 74 }));
ok(/sem dias úteis/i.test(c.dicaDoGiroDiario({ m0: 1, m1: 1, m2: 1, m3: 1, dias: 0 })), "o hover explica o 0 sem calendário");

// ── 3. O TOTAL: a soma das filiais, cada uma uma vez ──
const t = await import("@/lib/totalDoProduto");
const filial = (cod, m0, dias) => ({ codFilial: cod, disp: 0, m1: 0, m2: 0, m3: 0, vendaAteOntem: m0, diasPassados: 10, diasDoMes: 20, diasGiro: dias });
eq(t.coberturaDoProduto([filial("7", 74, 74), filial("27", 148, 74)]).giroDiario, 3, "TOTAL: 1 + 2 = 3 por dia");
eq(t.coberturaDoProduto([filial("7", 74, 74), filial("7", 74, 74)]).giroDiario, 1, "TOTAL: a #2 (mesma filial) não soma de novo");

// ── 4. A grade ──
const { COLUNAS_DA_GRADE, GRUPOS_DA_GRADE } = await import("@/lib/colunasDaGrade");
eq(COLUNAS_DA_GRADE.find((x) => x.posicao === 17)?.id, "giroDia", "G. dia logo depois do G. Mês (17)");
eq(COLUNAS_DA_GRADE.find((x) => x.id === "giroDia")?.rotulo, "G. dia", "o rótulo do giro diário é G. dia");
eq(GRUPOS_DA_GRADE.find((g) => g.id === "vendas"), { id: "vendas", titulo: "Vendas (un.)", primeira: 12, ultima: 19 }, "Vendas com 8 colunas");
ok(/giroDiario\(/.test(tabela) && /dicaDoGiroDiario\(/.test(tabela) && /coberturas\.giroDiario/.test(tabela),
  "a grade usa a conta na linha, o hover e o total");
ok(/>\s*G. dia\s*</.test(tabela), "o título G. dia na grade");

// ── 5. Os nomes (Gabriel, 18/12/2026): "G. dia" e "G. Mês", na grade, no papel e no gabarito ──
const velhos = new RegExp(["G" + "Mês", "G" + "Dia"].join("|"));
const papel = ler("client-new-kpi/components/simulador-preco/relatorio/formatoDoPapel.ts");
const gabarito = ler("client-new-kpi/lib/gabaritoDoRelatorio.ts");
for (const [nome, texto] of [["grade", tabela], ["papel", papel], ["gabarito", gabarito], ["colunas", ler("client-new-kpi/lib/colunasDaGrade.ts")]]) {
  ok(!velhos.test(texto), `${nome}: sem o nome antigo`);
}
eq(COLUNAS_DA_GRADE.find((x) => x.id === "giroMes")?.rotulo, "G. Mês", "o rótulo do giro do mês é G. Mês");
const { COLUNAS_DO_PAPEL } = await import("@/components/simulador-preco/relatorio/formatoDoPapel");
ok(COLUNAS_DO_PAPEL.some((c) => c.baixo === "G. Mês"), "o papel mostra G. Mês");

console.log(falhas === 0
  ? `sp84: ${conferencias} conferências, todas passaram.`
  : `sp84: ${falhas} de ${conferencias} conferências FALHARAM.`);
process.exit(falhas === 0 ? 0 : 1);
