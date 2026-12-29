/**
 * rt23 — a exportação .xlsx da Rentabilidade (tarefa 23): gera a planilha e a relê com o próprio
 * ExcelJS. Cobre o cabeçalho (base, filiais, período, tipo, agrupamentos, filtros, ordem,
 * %Despesas, estoque, emissão), a linha de títulos, os números como número com as casas da
 * coluna, a ordem da tela, o rodapé em negrito na última linha e o nome do arquivo. No fim, o
 * R58 real (7.289 linhas) para ver o tamanho e o tempo.
 *
 *   node --experimental-transform-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/9815-rentabilidade/validacao/rt23_exportacao.mjs
 *
 * Nunca chama a API nem o Oracle.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gerarPlanilha as planilhaDe, nomeDoArquivo } from "../../../../client-new-kpi/lib/rentabilidade/exportar.ts";
import { linhasEmExibicao, tabelaDaGrade } from "../../../../client-new-kpi/lib/rentabilidade/tabelaDaGrade.ts";
import { guardado } from "./_linhas.mjs";

const aqui = path.dirname(fileURLToPath(import.meta.url));
const ExcelJS = createRequire(path.join(aqui, "../../../../client-new-kpi/package.json"))("exceljs");

let n = 0;
const eq = (achou, esperado, oque) => {
  n++;
  assert.deepEqual(achou, esperado, oque);
};
const ok = (cond, oque) => {
  n++;
  assert.ok(cond, oque);
};

const texto = (chave) => ({ chave, rotulo: chave, tipo: "texto", casas: 0 });
const col = (chave, rotulo, tipo, casas) => ({ chave, rotulo, tipo, casas });
const colunas = [
  texto("CODRCA"),
  texto("RCA"),
  col("RECEITA_LIQUIDA", "Receita Líq.", "valor", 2),
  col("Perc_Part", "% P. RL", "percentual", 3),
  col("QDE", "QDE Fat.", "quantidade", 0),
];
const todas = colunas.map((c) => c.chave);
const filtroAplicado = {
  filiais: ["7"],
  inicio: "2026-11-01",
  fim: "2026-11-30",
  tipoAnalise: "faturamento",
  situacaoVenda: [],
  clienteEspecial: "nao",
  fCont: false,
  deduzirDevolucao: true,
  ckt: false,
  tiposCliente: ["F", "J"],
  tiposVenda: [1],
  agrupamentos: ["rca"],
  filtros: { fornecedor: "5,8", comprador: "12" },
  limiteGrafico: 10,
  fornecedorExclusivo: false,
};
const resultado = {
  colunas,
  linhas: [
    [6890, "WAGNER", 1500.5, 50.0125, 10],
    [6796, "ABEL", -200.25, -6.5, 0],
    [12, "=1+1", 3000, 56.4875, null],
  ],
  rodape: [null, null, 4300.25, 100, 10],
  percentualDespesas: 33.516,
  estoqueApuradoEm: "2026-11-30",
  filtroAplicado,
  base: { id: "epoca", rotulo: "Época Distribuição" },
};
const dimensao = (chave, rotulo, posicao) => ({ chave, rotulo, posicao, codigo: posicao, pai: null, temLupa: false, filtro: "codigos" });
const contexto = {
  opcoes: {
    dimensoes: [dimensao("comprador", "Comprador", 1), dimensao("fornecedor", "Fornecedor", 2), dimensao("rca", "RCA", 3)],
    // O "ga" travado não foi no pedido aplicado (RCA preenchido): não pode aparecer.
    acessos: { veCusto: true, veDespesas: true, veEstoque: true, veCkt: true, filtrosTravados: { comprador: "99", ga: "3" } },
    filiais: [{ codFilial: "7" }],
    padroes: { tipoAnalise: "faturamento", clienteEspecial: "nao", deduzirDevolucao: true, tiposCliente: ["F", "J"], tiposVenda: [1], limiteGrafico: 10 },
  },
  ordem: null,
};
const emitido = new Date(2026, 11, 22, 14, 5);

/** A planilha como a tela a pede: as linhas guardadas por coluna, e as em exibição na ordem da grade (`posicoes` diz outras). */
const gerarPlanilha = (r, colunasVisiveis, emitidoEm, ctx, posicoes = null) => {
  const g = guardado(r);
  const emExibicao = posicoes ?? linhasEmExibicao(tabelaDaGrade(g, colunasVisiveis), ctx.ordem);
  return planilhaDe(g, colunasVisiveis, emitidoEm, { ...ctx, emExibicao });
};

async function abrir(bytes) {
  const livro = new ExcelJS.Workbook();
  await livro.xlsx.load(Buffer.from(bytes));
  return livro.worksheets[0];
}
const valores = (folha, r, quantas) => Array.from({ length: quantas }, (_, c) => folha.getCell(r, c + 1).value);
const linhaDe = (folha, primeira) => {
  for (let r = 1; r <= folha.rowCount; r++) if (folha.getCell(r, 1).value === primeira) return r;
  throw new Error(`sem linha "${primeira}"`);
};
const cabecalhoDe = (folha) => Array.from({ length: linhaDe(folha, "Rank") - 1 }, (_, i) => folha.getCell(i + 1, 1).value ?? "");

// ── nome do arquivo ───────────────────────────────────────────────────────────────────────
eq(nomeDoArquivo(resultado), "rentabilidade_rca_20261101-20261130.xlsx", "nome do R01");
eq(
  nomeDoArquivo({ ...resultado, filtroAplicado: { ...filtroAplicado, agrupamentos: ["filial", "rca"], inicio: "2026-12-01", fim: "2026-12-01" } }),
  "rentabilidade_filial-rca_20261201-20261201.xlsx",
  "dois agrupamentos",
);

// ── a planilha, na ordem padrão (RL decrescente) ──────────────────────────────────────────
const bytes = await gerarPlanilha(resultado, todas, emitido, contexto);
ok(bytes instanceof ArrayBuffer, "devolve ArrayBuffer");
const folha = await abrir(bytes);

eq(
  cabecalhoDe(folha),
  [
    "Rentabilidade (rotina 9815)",
    "Base: Época Distribuição",
    "Filiais: 7",
    "Período: 01/11 a 30/11/2026",
    "Tipo de análise: Faturamento",
    "Agrupado por: RCA",
    "Filtros: Comprador 12 (travado) · Fornecedor 5,8",
    "Opções: no padrão",
    "%Despesas: 33,516",
    "Estoque de: 30/11/2026",
    "Ordem: Receita Líq., do maior para o menor",
    "Emitido em 22/12/2026 às 14:05",
    "",
  ],
  "o cabeçalho descreve o pedido",
);

const titulos = linhaDe(folha, "Rank");
eq(valores(folha, titulos, 6), ["Rank", "CODRCA", "RCA", "Receita Líq.", "% P. RL", "QDE Fat."], "títulos");
ok(folha.getCell(titulos, 2).font.bold, "títulos em negrito");
eq(valores(folha, titulos + 1, 6), [1, 12, "=1+1", 3000, 56.4875, null], "1ª: a maior RL; o nome não vira fórmula");
eq(valores(folha, titulos + 2, 6), [2, 6890, "WAGNER", 1500.5, 50.0125, 10], "2ª");
eq(valores(folha, titulos + 3, 6), [3, 6796, "ABEL", -200.25, -6.5, 0], "3ª: negativo cru, como número");
eq(typeof folha.getCell(titulos + 3, 4).value, "number", "número é número");
eq(folha.getCell(titulos + 1, 2).numFmt, "0", "código sem separador de milhar");
eq(folha.getCell(titulos + 1, 4).numFmt, "#,##0.00;(#,##0.00)", "2 casas, negativo entre parênteses");
eq(folha.getCell(titulos + 1, 5).numFmt, "#,##0.000;(#,##0.000)", "3 casas");
eq(folha.getCell(titulos + 2, 6).numFmt, "#,##0;(#,##0)", "0 casas");

const fim = folha.rowCount;
eq(fim, titulos + 4, "o rodapé é a última linha");
eq(valores(folha, fim, 6), ["Total", null, null, 4300.25, 100, 10], "rodapé");
for (const c of [1, 4, 5, 6]) ok(folha.getCell(fim, c).font?.bold, `rodapé em negrito (coluna ${c})`);
eq(folha.getCell(fim, 4).numFmt, "#,##0.00;(#,##0.00)", "rodapé com as casas");
ok(!folha.getCell(titulos + 1, 4).font?.bold, "as linhas não são negrito");
eq(folha.views[0].ySplit, titulos, "congela até os títulos");
eq(folha.views[0].xSplit, 3, "congela Rank e agrupamentos");
// A largura é o maior entre o título e o texto mais comprido, com folga de 3 e piso de 10
// (o ExcelJS não grava a largura 9).
eq(
  [1, 2, 3, 4, 5, 6].map((c) => folha.getColumn(c).width),
  [7, 10, 10, 15, 10, 11],
  "larguras",
);

// ── as Opções que mudam os números (a mesma regra do balão do campo Opções) ────────────────
const opcoesDe = async (mudancas) =>
  cabecalhoDe(await abrir(await gerarPlanilha({ ...resultado, filtroAplicado: { ...filtroAplicado, ...mudancas } }, todas, emitido, contexto))).find(
    (l) => l.startsWith("Opções:"),
  );
eq(await opcoesDe({}), "Opções: no padrão", "padrão");
// A API devolve [] quando CPF e CNPJ valem os dois: é o mesmo filtro, não é mudança.
eq(await opcoesDe({ tiposCliente: [] }), "Opções: no padrão", "nenhum tipo de cliente = os dois");
eq(await opcoesDe({ clienteEspecial: "apenas" }), "Opções: Cliente especial: Apenas", "cliente especial");
eq(await opcoesDe({ tiposVenda: [5, 1, 8] }), "Opções: Tipos de venda: 1, 5, 8", "tipos de venda trocados");
eq(await opcoesDe({ tiposVenda: [] }), "Opções: Tipos de venda: todos", "todos os tipos de venda");
eq(await opcoesDe({ tiposCliente: ["J"] }), "Opções: Tipo cliente: CNPJ", "só CNPJ");
eq(
  // Com o FCont a API ignora o cliente especial e os tipos de venda: a planilha não diz que valeram.
  await opcoesDe({ clienteEspecial: "apenas", tiposVenda: [], fCont: true, ckt: true }),
  "Opções: FCont: Sim · CKT: Sim",
  "FCont ligado: o que não valeu não aparece",
);
eq(
  await opcoesDe({ tipoAnalise: "venda", situacaoVenda: ["nao-faturado"], fCont: true, deduzirDevolucao: false, ckt: true, limiteGrafico: 30 }),
  "Opções: Situação da venda: Não faturado · FCont: Sim · Deduzir devolução: Não · CKT: Sim · Colunas no gráfico: 30",
  "as demais",
);

// ── o Exclusivo e a trava com muitos fornecedores ─────────────────────────────────────────
{
  const dimensoes = [...contexto.opcoes.dimensoes, dimensao("fornecprinc", "Fornec. princ.", 4)];
  const cabecalhoCom = async (mudancas, filtrosTravados = {}) =>
    cabecalhoDe(await abrir(await gerarPlanilha({ ...resultado, filtroAplicado: { ...filtroAplicado, ...mudancas } }, todas, emitido,
      { ...contexto, opcoes: { ...contexto.opcoes, dimensoes, acessos: { ...contexto.opcoes.acessos, filtrosTravados } } })));
  const exclusivo = { agrupamentos: ["fornecprinc"], fornecedorExclusivo: true };

  const achou = await cabecalhoCom({ ...exclusivo, filtros: { fornecprinc: "12,34" } });
  ok(achou.includes("Agrupado por: Fornec. princ. (exclusivo)") && achou.includes("Filtros: Fornec. princ. 12,34"),
    "Exclusivo com fornecedores: a planilha lista os que a API usou");
  ok(!achou.some((l) => /exclusivo est/i.test(l)), "… sem aviso");

  const porVenda = { ...resultado, colunas: [...colunas, col("VLCBS_LIQ", "CBS Líq.", "valor", 2), col("VLIBS_LIQ", "IBS Líq.", "valor", 2)],
    linhas: resultado.linhas.map((l) => [...l, 0, 0]), rodape: [...resultado.rodape, 0, 0], filtroAplicado: { ...filtroAplicado, tipoAnalise: "venda" } };
  const semImposto = cabecalhoDe(await abrir(await gerarPlanilha(porVenda, [...todas, "VLCBS_LIQ", "VLIBS_LIQ"], emitido, contexto)));
  eq(semImposto[semImposto.indexOf("Os pedidos ainda não têm CBS nem IBS: só as notas os descontam.") - 1], "Tipo de análise: Venda", "por Venda sem o imposto nos pedidos: a planilha avisa, abaixo do tipo de análise");

  const vazio = await cabecalhoCom({ ...exclusivo, filtros: {} });
  const aviso = vazio.find((l) => /nenhum fornecedor exclusivo/i.test(l));
  ok(aviso !== undefined && /todos/.test(aviso), "Exclusivo sem cadastro: a planilha avisa que saíram todos");
  eq(vazio[vazio.indexOf(aviso) - 1], "Filtros: nenhum", "… logo abaixo dos filtros");

  const grande = Array.from({ length: 1234 }, (_, i) => i + 1).join(",");
  ok((await cabecalhoCom({ filtros: { rca: "5" } }, { fornecedor: grande })).includes("Filtros: Fornecedor 1.234 liberados (travado) · RCA 5"),
    "trava com mais de 1.000 códigos: não foi no pedido, e a planilha diz quantos a API impôs");
  ok((await cabecalhoCom({ filtros: { rca: "5" } }, { ga: "3" })).includes("Filtros: RCA 5"), "trava que não valeu (GA com RCA) continua fora");
}

// ── a ordem da tela e as colunas visíveis ─────────────────────────────────────────────────
const porNome = await abrir(
  await gerarPlanilha(resultado, ["RCA", "QDE"], emitido, { ...contexto, ordem: { chave: "RCA", direcao: "asc" } }),
);
const t2 = linhaDe(porNome, "Rank");
eq(valores(porNome, t2, 4), ["Rank", "RCA", "QDE Fat.", null], "só as visíveis, na ordem da tela");
eq([1, 2, 3].map((i) => porNome.getCell(t2 + i, 2).value), ["=1+1", "ABEL", "WAGNER"], "na ordem escolhida na grade");
ok(cabecalhoDe(porNome).includes("Ordem: RCA, crescente"), "diz a ordem");
{
  // Só as linhas em exibição: é o que o filtro pelo título da coluna vai mudar.
  const so = await abrir(await gerarPlanilha(resultado, todas, emitido, contexto, Uint32Array.of(1, 0)));
  const topo = linhaDe(so, "Rank");
  eq([1, 2, 3].map((i) => valores(so, topo + i, 3)), [[1, 6796, "ABEL"], [2, 6890, "WAGNER"], ["Total", null, null]], "duas das três linhas, na ordem pedida, com o Rank refeito");
}

// ── sem acesso 17, sem estoque, sem filtro; %ICMS e data; zero linhas ─────────────────────
const outro = {
  ...resultado,
  colunas: [col("DATA", "DATA", "texto", 0), col("ICMS", "ICMS", "texto", 0), colunas[2]],
  linhas: [["2026-11-05T00:00:00", 4.5, 10]],
  rodape: [null, null, 10],
  percentualDespesas: null,
  estoqueApuradoEm: null,
  filtroAplicado: { ...filtroAplicado, filiais: ["1", "7"], filtros: {}, tipoAnalise: "so-devolucao" },
};
const f3 = await abrir(await gerarPlanilha(outro, ["DATA", "ICMS", "RECEITA_LIQUIDA"], emitido, contexto));
const cab3 = cabecalhoDe(f3);
ok(cab3.includes("Filiais: 1, 7") && cab3.includes("Filtros: nenhum") && cab3.includes("Tipo de análise: Só devolução"), "filiais e filtros");
ok(!cab3.some((l) => l.startsWith("%Despesas") || l.startsWith("Estoque")), "sem %Desp e sem estoque, as linhas somem");
const t3 = linhaDe(f3, "Rank");
eq(valores(f3, t3 + 1, 4), [1, "05/11/2026 00:00:00", 4.5, 10], "data como na grade; %ICMS é número");

const vazia = await abrir(await gerarPlanilha({ ...resultado, linhas: [] }, todas, emitido, contexto));
eq(vazia.rowCount, linhaDe(vazia, "Rank") + 1, "sem linhas: títulos e rodapé");

// ── R58 real: 7.289 linhas ────────────────────────────────────────────────────────────────
const tsv = readFileSync(path.join(aqui, "../referencia-oficial/R58/export.tsv"), "utf8").split(/\r?\n/).filter((l) => l !== "");
const cabR58 = tsv[0].split("\t").slice(1);
const corpo = tsv.slice(1).map((l) => l.split("\t").slice(1));
const total = corpo.pop();
const nTexto = cabR58.indexOf("Receita Bruta");
const colR58 = cabR58.map((c, i) => col(i === cabR58.indexOf("Receita Líq.") ? "RECEITA_LIQUIDA" : c, c, i < nTexto ? "texto" : "valor", i < nTexto ? 0 : 2));
const conv = (v, i) => (v === "" ? null : i === nTexto - 1 ? v : Number(v));
const r58 = { ...resultado, colunas: colR58, linhas: corpo.map((l) => l.map(conv)), rodape: total.map((v, i) => (i < nTexto ? null : conv(v, i))) };
const t0 = Date.now();
const grande = await gerarPlanilha(r58, colR58.map((c) => c.chave), emitido, contexto);
console.log(`  (R58: ${corpo.length} linhas × ${colR58.length} colunas, ${(grande.byteLength / 1e6).toFixed(1)} MB em ${Date.now() - t0} ms)`);
const f58 = await abrir(grande);
eq(f58.rowCount, linhaDe(f58, "Rank") + corpo.length + 1, "todas as linhas e o rodapé");

// ── a comparação de períodos ──────────────────────────────────────────────────────────────
{
  const comparado = {
    ...resultado,
    filtroAplicado: { ...filtroAplicado, comparacao: { inicio: "2026-10-01", fim: "2026-10-31" } },
    comparacao: {
      linhas: [[1000, 40, 0], [0, 0, 4], [2000, 60, null]],
      rodape: [3000, 100, null],
      percentualDespesas: 31.2,
      estoqueApuradoEm: "2026-10-31",
    },
  };
  eq(nomeDoArquivo(comparado), "rentabilidade_rca_20261101-20261130_vs_20261001-20261031.xlsx", "o nome leva os dois períodos");

  const f = await abrir(await gerarPlanilha(comparado, ["RECEITA_LIQUIDA", "Perc_Part"], emitido, contexto));
  const cab = cabecalhoDe(f);
  eq(cab.slice(3, 5), ["Período: 01/11 a 30/11/2026", "Comparado com: 01/10 a 31/10/2026"], "os dois períodos no cabeçalho");
  ok(cab.includes("%Despesas: 33,516 em nov/2026 e 31,200 em out/2026"), "o %Despesas dos dois");
  ok(cab.includes("Estoque de: 30/11/2026 em nov/2026 e 31/10/2026 em out/2026"), "o estoque dos dois");
  ok(cab.includes("Ordem: Receita Líq. nov/2026, do maior para o menor"), "a ordem diz o período");
  const r = linhaDe(f, "Rank");
  eq(valores(f, r, 9), ["Rank", "CODRCA", "RCA", "Receita Líq. nov/2026", "Receita Líq. out/2026", "Receita Líq. var. %",
    "% P. RL nov/2026", "% P. RL out/2026", "% P. RL var. p.p."], "um andar só de títulos, com as marcadas");
  eq(valores(f, r + 1, 9), [1, 12, "=1+1", 3000, 2000, 50, 56.4875, 60, 56.4875 - 60], "a variação crua, com a precisão inteira");
  eq(valores(f, r + 3, 6), [3, 6796, "ABEL", -200.25, 0, null], "comparado zero: a variação vai vazia, e não como traço");
  eq(f.getCell(r + 1, 6).numFmt, "+#,##0.0;-#,##0.0;0.0", "a variação com o sinal e uma casa, como na tela");
  eq(f.getCell(r + 4, 1).value, "Total", "o rodapé na última linha");
  eq(f.getCell(r + 4, 6).value, ((4300.25 - 3000) / 3000) * 100, "a variação do total, sobre os dois totais");
  eq(f.actualColumnCount, 9, "nenhuma coluna a mais");

  const semRl = await abrir(await gerarPlanilha(comparado, ["QDE"], emitido, contexto));
  ok(cabecalhoDe(semRl).includes("Ordem: Receita Líq. nov/2026, do maior para o menor"), "RL desmarcada: a ordem continua a dela, e o cabeçalho diz");
  eq(valores(semRl, linhaDe(semRl, "Rank") + 1, 6), [1, 12, "=1+1", null, null, null], "sem número nos dois períodos: vazias");
}

console.log(`✓ rt23 passou — ${n} conferências`);
