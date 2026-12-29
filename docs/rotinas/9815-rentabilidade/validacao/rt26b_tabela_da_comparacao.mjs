/**
 * rt26b — a tabela da comparação de períodos, sem navegador e sem API (ESPECIFICACAO_COMPARATIVO §5.2, §5.3 e §5.6):
 * a variação, as três colunas por métrica, a escolha das colunas e o que o banco guarda dela.
 *
 *   node --experimental-transform-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/9815-rentabilidade/validacao/rt26b_tabela_da_comparacao.mjs
 *
 * Nunca chama a API nem o Oracle.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { criarLojaDasColunas, lerColunas } from "../../../../client-new-kpi/lib/rentabilidade/colunasDoComparativo.ts";
import {
  METRICAS_INICIAIS,
  alternarMetrica,
  linhasEmExibicao,
  metricasForaDoPadrao,
  metricasVisiveis,
  tabelaDaGrade,
  variacao,
} from "../../../../client-new-kpi/lib/rentabilidade/tabelaDaGrade.ts";
import { resolverOrdem } from "../../../../client-new-kpi/lib/rentabilidade/ordenacao.ts";
import { emListas, guardado } from "./_linhas.mjs";

let n = 0;
const eq = (achou, esperado, oque) => {
  n++;
  assert.deepEqual(achou, esperado, oque);
};
const ok = (cond, oque) => {
  n++;
  assert.ok(cond, oque);
};

const pedido = {
  filiais: ["7"], inicio: "2026-11-01", fim: "2026-11-30", tipoAnalise: "faturamento", situacaoVenda: [],
  clienteEspecial: "nao", fCont: false, deduzirDevolucao: true, ckt: false, tiposCliente: ["F", "J"], tiposVenda: [1],
  agrupamentos: ["rca"], filtros: {}, limiteGrafico: 10, fornecedorExclusivo: false, comparacao: null,
};

// ── A variação ───────────────────────────────────────────────────────────────────────────
const quase = (achou, esperado, oque) => ok(typeof achou === "number" && Math.abs(achou - esperado) < 0.05, `${oque}: ${achou}`);
quase(variacao(7414377, 8625695, "valor"), -14.0, "7.414.377 contra 8.625.695");
quase(variacao(23.6, 24.4, "percentual"), -0.8, "23,6 contra 24,4, em pontos");
eq(variacao(5000, -10000, "valor"), 150, "de −10 mil para +5 mil: +150%, e não −150%");
eq(variacao(-10000, 5000, "valor"), -300, "de +5 mil para −10 mil: −300%");
eq(variacao(-5000, -10000, "valor"), 50, "prejuízo que diminuiu: subiu 50%");
eq(variacao(0, 100, "quantidade"), -100, "sumiu: −100%");
eq(variacao(100, 0, "valor"), null, "comparado zero: não há variação");
eq(variacao(0, 0, "dias"), null, "zero contra zero: também não");
eq(variacao(12.5, 0, "percentual"), 12.5, "percentual contra zero: a diferença existe");
eq(variacao(0, 0, "percentual"), 0, "percentual zero contra zero: zero");
eq([variacao(null, 5, "valor"), variacao(5, null, "percentual"), variacao("", 1, "valor")], ["", "", ""], "um lado vazio: a variação é vazia");
eq(variacao("110", "100", "valor"), 10, "números que chegaram como texto");

// ── A tabela: três colunas por métrica ───────────────────────────────────────────────────
const col = (chave, rotulo, tipo, casas = 2) => ({ chave, rotulo, tipo, casas });
const colunas = [
  col("CODRCA", "CODRCA", "texto", 0),
  col("RCA", "RCA", "texto", 0),
  col("RECEITA_BRUTA", "Receita Bruta", "valor"),
  col("Perc_Desc", "% Desc.", "percentual", 3),
  col("RECEITA_LIQUIDA", "Receita Líq.", "valor"),
  col("QDE", "QDE Fat.", "quantidade", 0),
];
const resultado = guardado({
  colunas,
  linhas: [
    [1, "ANA", 200, 10, 100, 5],
    [2, "BIA", 90, 5, 80, 4],
    [3, "CAIO", 0, 0, -20, 1], // só devolução no principal
    [4, "DUDA", 0, 0, 0, 0], // só existe no comparado
  ],
  rodape: [null, null, 290, 8.4, 160, null],
  percentualDespesas: null,
  estoqueApuradoEm: null,
  filtroAplicado: { ...pedido, comparacao: { inicio: "2026-10-01", fim: "2026-10-31" } },
  base: { id: "epoca", rotulo: "Época" },
  comparacao: {
    linhas: [[100, 12, 80, 5], [0, 0, 0, 0], [40, 1, 40, 2], [70, 2, 60, 3]],
    rodape: [210, 6, 180, null],
    percentualDespesas: null,
    estoqueApuradoEm: null,
  },
});
/** As linhas como a grade as mostra: na ordem escolhida ou, sem escolha, na inicial. */
const naTela = (t, ordem = null) => emListas(t.linhas, linhasEmExibicao(t, ordem));
{
  const t = tabelaDaGrade(resultado, ["RECEITA_LIQUIDA", "Perc_Desc"]);
  eq(t.colunas.map((c) => c.chave), [
    "CODRCA", "RCA",
    "Perc_Desc", "Perc_Desc|comparado", "Perc_Desc|variacao",
    "RECEITA_LIQUIDA", "RECEITA_LIQUIDA|comparado", "RECEITA_LIQUIDA|variacao",
  ], "as marcadas, na ordem da API e não na do clique");
  eq(t.colunas.slice(5).map((c) => [c.rotulo, c.curto, c.tipo, c.casas]), [
    ["Receita Líq. nov/2026", "nov/2026", "valor", 2],
    ["Receita Líq. out/2026", "out/2026", "valor", 2],
    ["Receita Líq. var. %", "Var. %", "variacao", 1],
  ], "os títulos de um valor");
  eq(t.colunas[4].curto, "Var. p.p.", "a variação de um percentual é em pontos");
  eq(t.colunas.map((c) => c.abreGrupo === true), [false, false, true, false, false, true, false, false], "só a primeira do grupo leva a divisória forte");
  eq(t.colunas[5].dica, "01/11 a 30/11/2026", "as datas completas, para o title");
  eq(t.grupos, [{ chave: "Perc_Desc", rotulo: "% Desc.", colunas: 3 }, { chave: "RECEITA_LIQUIDA", rotulo: "Receita Líq.", colunas: 3 }], "o andar de cima");
  eq(naTela(t), [
    [1, "ANA", 10, 12, -2, 100, 80, 25],
    [2, "BIA", 5, 0, 5, 80, 0, null],
    [4, "DUDA", 0, 2, -2, 0, 60, -100],
    [3, "CAIO", 0, 1, -1, -20, 40, -150],
  ], "as linhas pela RL do principal: a que só existe no comparado (0) fica acima da negativa");
  eq(t.rodape.slice(0, 2), [null, null], "o rodapé dos agrupamentos continua vazio");
  quase(t.rodape[4], 2.4, "rodapé: a diferença dos dois percentuais");
  quase(t.rodape[7], -11.11, "rodapé: a conta sobre os dois totais, e não a soma das variações");
  eq(t.ordemInicial, "Receita Líq. nov/2026", "a coluna da ordem inicial");
  ok(t.origem === resultado.filtroAplicado, "a tabela sabe de que apuração saiu (a rolagem depende disso)");
  eq(resultado.linhas.colunas[1].valor(2), "CAIO", "o resultado não foi reordenado");
  ok(t.linhas.colunas[5] === resultado.linhas.colunas[4], "as colunas são as do resultado, sem cópia");

  const semRl = tabelaDaGrade(resultado, ["QDE"]);
  eq(naTela(semRl).map((l) => l[1]), ["ANA", "BIA", "DUDA", "CAIO"], "RL desmarcada: a ordem inicial continua a dela");
  eq(semRl.rodape.slice(2), [null, null, ""], "rodapé vazio nos dois períodos: a variação também");
  eq(resolverOrdem(null, semRl.colunas), null, "… e nenhuma coluna aparece como a ordenada");

  const pela = (chave, direcao) => naTela(t, { chave, direcao }).map((l) => l[1]);
  eq(pela("RECEITA_LIQUIDA|variacao", "asc"), ["CAIO", "DUDA", "ANA", "BIA"], "pela variação, crescente: a vazia no fim");
  eq(pela("RECEITA_LIQUIDA|variacao", "desc"), ["ANA", "DUDA", "CAIO", "BIA"], "… e decrescente: também no fim");
  eq(pela("Perc_Desc", "asc"), ["DUDA", "CAIO", "BIA", "ANA"], "no empate (DUDA e CAIO têm 0), a ordem inicial, e não a da API");
}
{
  // Um período sem movimento nenhum: a filial ainda não existia, ou as datas são de antes do sistema.
  const so = guardado({ ...resultado, linhas: emListas(resultado.linhas), comparacao: { ...resultado.comparacao, linhas: Array(4).fill([0, 0, 0, 0]), rodape: [0, 0, 0, 0] } });
  const t = tabelaDaGrade(so, ["RECEITA_LIQUIDA", "Perc_Desc"]);
  eq(naTela(t)[0], [1, "ANA", 10, 0, 10, 100, 0, null], "o comparado inteiro zerado: sem variação nos valores, e a diferença nos percentuais");
  eq(t.rodape.slice(2), [8.4, 0, 8.4, 160, 0, null], "… e o mesmo no total");
  const nada = tabelaDaGrade(guardado({ ...so, linhas: [], comparacao: { ...so.comparacao, linhas: [] } }), null);
  eq([nada.linhas.total, linhasEmExibicao(nada, null).length, nada.colunas.length], [0, 0, 2 + 3 * 3], "nenhuma linha nos dois: as colunas continuam");
}
{
  const linear = { ...resultado, comparacao: null, filtroAplicado: pedido };
  const t = tabelaDaGrade(linear, ["QDE"]);
  ok(t.colunas === linear.colunas && t.linhas === linear.linhas && t.rodape === linear.rodape, "período único: a própria apuração, sem cópia e sem olhar a escolha");
  eq([t.grupos, t.ordemInicial], [null, null], "… com um andar de cabeçalho só");
  eq(naTela(t).map((l) => l[1]), ["ANA", "BIA", "DUDA", "CAIO"], "… pela Receita Líq., da maior para a menor");
  const semNenhuma = tabelaDaGrade(guardado({ ...linear, colunas: colunas.slice(0, 2), linhas: [[1, "ANA"], [2, "BIA"]], rodape: [null, null] }), null);
  eq([...linhasEmExibicao(semNenhuma, null)], [0, 1], "sem a Receita Líq., a ordem da API");
  const { comparacao: _fora, ...antigo } = linear;
  eq(tabelaDaGrade(antigo, null).grupos, null, "resultado sem o campo: período único");
  eq(resolverOrdem({ chave: "RECEITA_LIQUIDA|variacao", direcao: "asc" }, t.colunas), { indice: 4, direcao: "desc" },
    "voltou ao período único com a ordem pela variação: vale a padrão");
}

// ── A escolha das colunas ────────────────────────────────────────────────────────────────
const metricas = [
  ...["RECEITA_BRUTA", "Perc_Desc", "Perc_Dev", "RECEITA_LIQUIDA", "LB", "PERC_LB", "QDE"].map((c) => col(c, c, "valor")),
];
const comEstoque = [...metricas, col("ESTOQUE", "Estoque", "quantidade")];
eq(metricasVisiveis(metricas, null), [...METRICAS_INICIAIS], "sem escolha: as seis");
const semCusto = metricas.filter((c) => !["LB", "PERC_LB"].includes(c.chave));
eq(metricasVisiveis(semCusto, null), ["RECEITA_BRUTA", "Perc_Desc", "Perc_Dev", "RECEITA_LIQUIDA"], "sem o acesso 15: quatro");
eq(metricasVisiveis(semCusto, ["LB", "QDE", "NAO_EXISTE"]), ["QDE"], "chave proibida ou desconhecida é ignorada");
eq(metricasVisiveis(semCusto, ["LB"]), metricasVisiveis(semCusto, null), "não sobrou nenhuma: o padrão");
eq(metricasVisiveis([col("QDE", "QDE", "quantidade")], null), ["QDE"], "nem o padrão existe: todas");
eq(alternarMetrica(metricas, null, "QDE", true), [...METRICAS_INICIAIS, "QDE"], "marcar parte do padrão");
eq(alternarMetrica(metricas, ["QDE", "LB"], "LB", false), ["QDE"], "desmarcar");
eq(alternarMetrica(metricas, ["QDE"], "QDE", false), ["QDE"], "a última não se desmarca");
{
  // O estoque só existe em alguns agrupamentos: escolhido por Produto, tem de sobreviver ao RCA.
  const porProduto = alternarMetrica(comEstoque, null, "ESTOQUE", true);
  const porRca = alternarMetrica(metricas, porProduto, "QDE", true);
  ok(porRca.includes("ESTOQUE"), "mexer noutra coluna por RCA guarda o estoque escolhido por Produto");
  ok(metricasVisiveis(comEstoque, porRca).includes("ESTOQUE") && metricasVisiveis(comEstoque, porRca).includes("QDE"), "… e ele volta por Produto");
  const soEstoque = alternarMetrica(metricas, ["ESTOQUE"], "QDE", true);
  eq(metricasVisiveis(metricas, soEstoque), [...METRICAS_INICIAIS, "QDE"], "só o estoque marcado, por RCA: parte do que está à vista");
}
eq(metricasForaDoPadrao(metricas, null), 0, "no padrão: nada no balão");
eq(metricasForaDoPadrao(metricas, ["RECEITA_BRUTA", "Perc_Desc", "Perc_Dev", "RECEITA_LIQUIDA", "LB", "QDE"]), 2, "uma a menos e uma a mais: 2");
eq(metricasForaDoPadrao(semCusto, ["LB"]), 0, "o que não se vê não conta");

// ── O que o banco guarda ─────────────────────────────────────────────────────────────────
eq(lerColunas({ comparativo: { colunas: ["QDE", "LB", "QDE"] } }), ["QDE", "LB"], "a lista guardada, sem repetição");
for (const doc of [null, undefined, "x", [], {}, { comparativo: null }, { comparativo: [] }, { comparativo: { colunas: "QDE" } }, { comparativo: { colunas: [] } }, { comparativo: { colunas: [1, null, ""] } }]) {
  eq(lerColunas(doc), null, `documento sem escolha válida: ${JSON.stringify(doc)}`);
}
{
  const gravados = [];
  const loja = criarLojaDasColunas((t) => gravados.push(t));
  let avisos = 0;
  const sair = loja.inscrever(() => avisos++);
  eq(loja.ler(), null, "abre no padrão");
  loja.carregar("Epoca:1", { comparativo: { colunas: ["QDE"] } });
  eq([loja.ler(), avisos, gravados.length], [["QDE"], 1, 0], "a carga aplica o que o banco tem e não grava nada");
  ok(loja.jaCarregou("Epoca:1") && !loja.jaCarregou("MinasRural:1"), "uma carga por base e matrícula");
  const antes = loja.ler();
  loja.mudar(["QDE"]);
  ok(loja.ler() === antes && gravados.length === 0, "a mesma escolha: nem desenho, nem gravação");
  loja.mudar(["QDE", "LB"]);
  loja.mudar(null);
  eq(gravados, [{ comparativo: { colunas: ["QDE", "LB"] } }, { comparativo: { colunas: null } }], "cada mudança grava; restaurar o padrão apaga a chave no banco");
  loja.carregar("MinasRural:1", {});
  eq(loja.ler(), null, "outra base: o que ela tem, e não o da anterior");
  sair();
  loja.mudar(["LB"]);
  eq(avisos, 3, "quem saiu não é mais avisado");
}
{
  const gravados = [];
  const loja = criarLojaDasColunas((t) => gravados.push(t));
  loja.mudar(["LB"]);
  eq(gravados.length, 0, "antes de o banco responder, nada é gravado");
  loja.carregar("Epoca:1", { comparativo: { colunas: ["QDE"] } });
  eq([loja.ler(), gravados], [["LB"], [{ comparativo: { colunas: ["LB"] } }]], "o clique dado antes da carga vence, e é gravado nela");
}

// ── O que a tela repete da API ───────────────────────────────────────────────────────────
{
  const aqui = path.dirname(fileURLToPath(import.meta.url));
  const catalogo = readFileSync(path.resolve(aqui, "../../../../api-new-kpi/Application/Features/Rentabilidade/CatalogoDeColunas.cs"), "utf8");
  for (const chave of METRICAS_INICIAIS) ok(catalogo.includes(`"${chave}"`), `a métrica inicial ${chave} existe na API`);
}

console.log(`✓ rt26b passou — ${n} conferências`);
