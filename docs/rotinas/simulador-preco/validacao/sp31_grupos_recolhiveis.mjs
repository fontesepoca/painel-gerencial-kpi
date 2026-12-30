/**
 * sp31: os grupos que encolhem, o aviso do menu Filtros e os títulos das vendas (specs 2026-12-02-
 * simulador-grupos-recolhiveis, -menu-de-filtros e -vendas-por-mes) — `client-new-kpi/lib/
 * gruposRecolhiveis.ts`.
 *
 * O que esconder (setinha + painel de colunas), os colSpan e o CSS são testados no sp32 desde
 * 03/12/2026. Sem banco e sem rede:
 *
 *   node --experimental-strip-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs \
 *     docs/rotinas/simulador-preco/validacao/sp31_grupos_recolhiveis.mjs
 */
import { readFileSync } from "node:fs";
import * as grupos from "@/lib/gruposRecolhiveis.ts";
import { COLUNAS_DA_GRADE, GRUPOS_DA_GRADE, posicoesEscondidas } from "@/lib/colunasDaGrade.ts";

const { GRUPOS_RECOLHIVEIS, alternarGrupo, alternarTodos, foraDoPadrao, rotulosDasVendas } = grupos;

let conferencias = 0;
let falhas = 0;
function eq(obtido, esperado, descricao) {
  conferencias++;
  const a = JSON.stringify(obtido);
  const b = JSON.stringify(esperado);
  if (a !== b) {
    falhas++;
    console.log(`FALHA  ${descricao}\n       esperado ${b}, veio ${a}`);
  }
}

const nenhum = new Set();

// ── 1. Os grupos que encolhem, na ordem da grade, com as posições das faixas do globals.css ──
// Identificação e Estoque desde 03/12/2026 (Gabriel: o grupo da Curva ABC "não tem a setinha… nem nome").
// A Compra também (Gabriel, 03/12/2026: "O de compra não tem também"): fica o custo de compra.
// E a Reforma (03/12/2026): ficava o GROSS depois reforma. Desde 29/12/2026 ele está na aba Preço, como Preço
// sugerido sistema, e na Reforma fica a Alíquota efetiva, no meio do grupo (sp110).
eq(GRUPOS_RECOLHIVEIS.map((g) => g.id), ["identificacao", "estoque", "vendas", "compra", "entrada", "custo", "saida", "reforma", "preco"],
  "os nove grupos, na ordem (a Reforma antes do Preço desde 29/12/2026): todos menos o Produto");
// O 🛒 da linha entrou no fim da Compra (03/12/2026): tudo depois dela andou 1 posição. O NET (sem ST)
// e o ST entrada entraram depois do custo (10/12/2026, spec 2026-12-10): tudo depois andou mais 2.
eq(GRUPOS_RECOLHIVEIS.map((g) => [g.primeira, g.colunas]), [[2, 5], [7, 5], [12, 8], [20, 20], [40, 6], [46, 4], [50, 6], [56, 9], [65, 5]],
  "posições (nth-child) e tamanhos: Identificação 2–6, Estoque 7–11, Vendas 12–19, Compra 20–39 (20 desde 30/12/2026: sell in, sell out e verba total), Entrada 40–45, Custo 46–49 (4 desde 28/12/2026: IBS e verba no lugar da Base CBS), Saída 50–55, Reforma 56–64, Preço 65–69 (29/12/2026)");
eq(GRUPOS_RECOLHIVEIS.map((g) => g.fica), ["primeira", 10, 15, 21, "ultima", "ultima", "ultima", 61, "ultima"],
  "Identificação (Curva ABC) fica com a primeira; a Compra com o custo de compra (21, depois do custo médio desde 30/12/2026); o Estoque com o disponível (10, desde o Próx. venc. de 28/12/2026); Vendas com o mês corrente (15); a Reforma com a Alíquota efetiva (61) desde 29/12/2026; os outros com a última (o Preço, com o Preço sugerido sistema)");
// O "+/−" de todos, ao lado do botão de colunas (Gabriel, 03/12/2026): tudo aberto → encolhe todos;
// qualquer um encolhido → abre todos.
eq([...alternarTodos(new Set())].sort(), GRUPOS_RECOLHIVEIS.map((g) => g.id).sort(), "tudo aberto: encolhe os nove");
eq([...alternarTodos(new Set(["custo"]))], [], "um encolhido: abre todos");
eq([...alternarTodos(alternarTodos(new Set()))], [], "duas vezes: volta tudo aberto");
// As mesmas posições do catálogo das colunas (sp32): um não pode andar sem o outro.
for (const g of GRUPOS_RECOLHIVEIS) {
  const daGrade = GRUPOS_DA_GRADE.find((x) => x.id === g.id);
  eq([daGrade?.primeira, daGrade?.ultima], [g.primeira, g.primeira + g.colunas - 1], `${g.id}: as mesmas posições de GRUPOS_DA_GRADE`);
}

// ── 1b. Como a grade abre (Gabriel, 29/12/2026): seis grupos já encolhidos ──
const inicio = grupos.RECOLHIDOS_NO_INICIO ?? [];
eq([...inicio].sort(), ["custo", "entrada", "estoque", "identificacao", "reforma", "saida"], "abre com Identificação, Estoque, Entrada, Custo, Saída e Reforma encolhidos");
const some = posicoesEscondidas(new Set(), new Set(inicio));
const aVista = (grupo) => COLUNAS_DA_GRADE.filter((c) => c.grupo === grupo && !some.has(c.posicao)).map((c) => c.id);
eq(["identificacao", "estoque", "entrada", "custo", "saida", "reforma"].map(aVista), [["curvaAbc"], ["estoqueDisp"], ["totalEntrada"], ["totalCusto"], ["cmv"], ["aliquotaEfetiva"]], "de cada um sobra só a coluna-resumo");
eq(["vendas", "compra", "preco"].map((g) => aVista(g).length), [8, 20, 5], "Vendas, Compra e Preço abrem inteiros");
eq([...alternarTodos(new Set(inicio))], [], "o + de todos, na abertura, abre tudo num clique");
const tabela = readFileSync("client-new-kpi/components/simulador-preco/TabelaSimulador.tsx", "utf8");
const pagina = readFileSync("client-new-kpi/app/simulador-preco/page.tsx", "utf8");
let hook = "";
try { hook = readFileSync("client-new-kpi/hooks/useColunasDaGrade.ts", "utf8"); } catch { /* ainda não existe */ }
eq(/\[recolhidos, setRecolhidos\] = useState<ReadonlySet<GrupoRecolhivel>>\(\(\) => new Set\(RECOLHIDOS_NO_INICIO\)\)/.test(hook), true, "a tela começa por essa lista");
// A grade nasce de novo a cada página, busca e consulta (a `key`): o que a pessoa abriu ou escondeu mora na PÁGINA
// (Gabriel, 29/12/2026: "manter aberto"; e, no mesmo dia, também as colunas do painel).
for (const estado of ["recolhidos", "produtoRecolhido", "ocultas", "filialOculta"]) {
  eq(new RegExp(`\\[${estado}, `).test(hook), true, `${estado} mora no hook`);
  eq(new RegExp(`\\[${estado}, \\w+\\] = useState`).test(tabela), false, `e a grade não guarda ${estado}: perderia na troca de página`);
}
eq(/= useColunasDaGrade\(\)/.test(pagina) && !/useColunasDaGrade\(/.test(tabela), true, "quem chama o hook é a página");
eq(/<TabelaSimulador[\s\S]*?\n\s+colunas=\{colunasDaGrade\}/.test(pagina), true, "e ela passa para a grade");
eq(/(local|session)Storage/.test(hook + tabela), false, "nada vai para o navegador");

// ── 2. Alternar ──
const um = alternarGrupo(nenhum, "saida");
eq([...um], ["saida"], "alternar encolhe");
eq([...nenhum], [], "alternar não muda o conjunto anterior (estado do React)");
eq([...alternarGrupo(um, "saida")], [], "alternar de novo expande");

// ── 3. O aviso do botão Filtros: Curva ABC e fora de linha (03/12/2026) ──
eq(foraDoPadrao(["A", "B", "C"], false), 0, "padrão: nada");
eq(foraDoPadrao(["A"], false), 1, "Curva ABC sem todas: 1");
eq(foraDoPadrao(["A", "B", "C"], true), 1, "fora de linha ligado: 1");
eq(foraDoPadrao(["B"], true), 2, "os dois: 2");

// ── 4. Os títulos das vendas: o mês corrente e os três anteriores, pelo calendário ──
eq(rotulosDasVendas(new Date(2026, 11, 2)), ["Dez/26", "Nov/26", "Out/26", "Set/26"], "02/12/2026");
eq(rotulosDasVendas(new Date(2027, 1, 15)), ["Fev/27", "Jan/27", "Dez/26", "Nov/26"], "a virada do ano");
eq(rotulosDasVendas(new Date(2027, 0, 31)), ["Jan/27", "Dez/26", "Nov/26", "Out/26"], "31 de janeiro não pula fevereiro nem dezembro");

console.log(`sp31: ${conferencias} conferências, ${falhas} falha(s).`);
if (falhas > 0) process.exit(1);
