/**
 * sp31: encolher e expandir os grupos Entrada, Custo, Saída e Preço da grade (spec 2026-12-02-
 * simulador-grupos-recolhiveis) — `client-new-kpi/lib/gruposRecolhiveis.ts`.
 *
 * Encolhido, o grupo fica só com a coluna-resumo (o Totalizador; no Preço, o Preço final). As
 * células escondidas continuam na página (CSS), e os `colSpan` diminuem junto. Sem banco e sem rede:
 *
 *   node --experimental-strip-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs \
 *     docs/rotinas/simulador-preco/validacao/sp31_grupos_recolhiveis.mjs
 */
import {
  GRUPOS_RECOLHIVEIS,
  alternarGrupo,
  classesDosRecolhidos,
  colunasDoGrupo,
  colunasEscondidas,
  COLUNAS_OPCIONAIS,
  classesDasOcultas,
  colunasAntesDoEstoque,
  foraDoPadrao,
  rotulosDasVendas,
} from "@/lib/gruposRecolhiveis.ts";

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
const todos = new Set(["vendas", "entrada", "custo", "saida", "preco"]);

// ── 1. Os grupos, na ordem da grade, com as posições das faixas do globals.css ──
eq(GRUPOS_RECOLHIVEIS.map((g) => g.id), ["vendas", "entrada", "custo", "saida", "preco"], "os cinco grupos, na ordem");
eq(GRUPOS_RECOLHIVEIS.map((g) => [g.primeira, g.colunas]), [[11, 4], [19, 6], [25, 3], [28, 6], [34, 2]],
  "posições (nth-child) e tamanhos: Vendas 11–14, Entrada 19–24, Custo 25–27, Saída 28–33, Preço 34–35 (Compra 15–18 no meio)");
eq(GRUPOS_RECOLHIVEIS.map((g) => g.fica), ["primeira", "ultima", "ultima", "ultima", "ultima"],
  "Vendas fica com o mês corrente (a primeira); os outros com o Totalizador (a última)");
// De Entrada a Preço os grupos encostam: cada um começa onde o anterior termina.
for (let i = 2; i < GRUPOS_RECOLHIVEIS.length; i++) {
  const a = GRUPOS_RECOLHIVEIS[i - 1];
  eq(GRUPOS_RECOLHIVEIS[i].primeira, a.primeira + a.colunas, `${GRUPOS_RECOLHIVEIS[i].id} começa logo depois de ${a.id}`);
}

// ── 2. Colunas por grupo ─────────────────────────────────────────────────────────
eq(colunasDoGrupo("entrada", nenhum), 6, "Entrada aberta: 6");
eq(colunasDoGrupo("entrada", new Set(["entrada"])), 1, "Entrada encolhida: só o Totalizador");
eq(colunasDoGrupo("custo", new Set(["entrada"])), 3, "encolher a Entrada não mexe no Custo");
eq(colunasDoGrupo("preco", todos), 1, "Preço encolhido: só o Preço final");

// ── 3. Quantas colunas somem (o colSpan das linhas que cruzam a tabela inteira) ───
eq(colunasEscondidas(nenhum), 0, "tudo aberto: nada some");
eq(colunasEscondidas(new Set(["entrada"])), 5, "Entrada: somem 5");
eq(colunasEscondidas(new Set(["custo", "preco"])), 3, "Custo (2) + Preço (1)");
eq(colunasEscondidas(todos), 3 + 5 + 2 + 5 + 1, "todos encolhidos: somem 16");
eq(colunasDoGrupo("vendas", new Set(["vendas"])), 1, "Vendas encolhida: só o mês corrente");

// ── 4. Alternar e as classes da tabela ──────────────────────────────────────────
const um = alternarGrupo(nenhum, "saida");
eq([...um], ["saida"], "alternar encolhe");
eq([...nenhum], [], "alternar não muda o conjunto anterior (estado do React)");
eq([...alternarGrupo(um, "saida")], [], "alternar de novo expande");
eq(classesDosRecolhidos(nenhum), "", "sem grupo encolhido, sem classe");
eq(classesDosRecolhidos(new Set(["preco", "entrada"])), "recolhe-entrada recolhe-preco", "classes na ordem da grade");
eq(classesDosRecolhidos(new Set(["entrada", "vendas"])), "recolhe-vendas recolhe-entrada", "Vendas vem antes da Entrada");

// ── 5. As colunas opcionais: Classe Trib, CST e NCM (menu Filtros, 02/12/2026) ──
eq(COLUNAS_OPCIONAIS.map((c) => [c.id, c.posicao]), [["classeTrib", 4], ["cst", 5], ["ncm", 6]], "posições 4, 5 e 6");
eq(colunasAntesDoEstoque(new Set()), 5, "título vazio sobre as classes: 5 colunas");
eq(colunasAntesDoEstoque(new Set(["cst", "ncm"])), 3, "duas escondidas: 3");
eq(colunasEscondidas(new Set(["entrada"]), new Set(["ncm"])), 6, "Entrada (5) + NCM (1)");
eq(colunasEscondidas(new Set(), new Set(["classeTrib", "cst", "ncm"])), 3, "as três opcionais");
eq(colunasEscondidas(new Set()), 0, "sem o segundo argumento: só os grupos");
eq(classesDasOcultas(new Set(["ncm", "classeTrib"])), "oculta-classeTrib oculta-ncm", "classes na ordem da grade");
eq(classesDasOcultas(new Set()), "", "nada escondido, sem classe");

// ── 6. O aviso do botão: quantas opções fora do padrão ──
eq(foraDoPadrao(["A", "B", "C"], false, new Set()), 0, "padrão: nada");
eq(foraDoPadrao(["A"], false, new Set()), 1, "Giro sem todas: 1");
eq(foraDoPadrao(["A", "B", "C"], true, new Set(["cst"])), 2, "fora de linha + CST escondido");
eq(foraDoPadrao(["B"], true, new Set(["classeTrib", "cst", "ncm"])), 5, "tudo fora do padrão: 5");

// ── 7. Os títulos das vendas: o mês corrente e os três anteriores, pelo calendário ──
eq(rotulosDasVendas(new Date(2026, 11, 2)), ["Dez/26", "Nov/26", "Out/26", "Set/26"], "02/12/2026");
eq(rotulosDasVendas(new Date(2027, 1, 15)), ["Fev/27", "Jan/27", "Dez/26", "Nov/26"], "a virada do ano");
eq(rotulosDasVendas(new Date(2027, 0, 31)), ["Jan/27", "Dez/26", "Nov/26", "Out/26"], "31 de janeiro não pula fevereiro nem dezembro");

console.log(`${conferencias} conferências, ${falhas} falha(s).`);
if (falhas > 0) process.exit(1);
