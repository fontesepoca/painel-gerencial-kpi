/**
 * rt23 — a exportação .xlsx da Rentabilidade: gera a planilha com o gravador próprio e a relê com o ExcelJS. Cobre o cabeçalho (base, filiais, período, tipo, agrupamentos, filtros, ordem,
 * %Despesas, estoque, emissão), a linha de títulos, os números como número com as casas da
 * coluna, a ordem da tela, o rodapé em negrito na última linha e o nome do arquivo. Depois, o gravador
 * (ESPECIFICACAO_MUITAS_LINHAS §4.7): a mesma planilha pelo ExcelJS, comparada célula a célula em dois leitores, a divisão em
 * abas, o progresso e o Cancelar. No meio, o R58 real (7.289 linhas) para ver o tamanho e o tempo.
 *
 *   node --experimental-transform-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/9815-rentabilidade/validacao/rt23_exportacao.mjs
 *
 * Nunca chama a API nem o Oracle.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { mock } from "node:test";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";
import { gerarPlanilha as peloExcelJS } from "../../../../client-new-kpi/lib/excel.ts";
import { escreverPlanilha } from "../../../../client-new-kpi/lib/planilha.ts";
import { comColunasCalculadas } from "../../../../client-new-kpi/lib/rentabilidade/colunasCalculadas.ts";
import {
  avisoDePlanilhaGrande,
  colunasDaPlanilha,
  folhasDaRentabilidade,
  gerarPlanilha as planilhaDe,
  nomeDoArquivo,
} from "../../../../client-new-kpi/lib/rentabilidade/exportar.ts";
import { linhasEmExibicao, tabelaDaGrade } from "../../../../client-new-kpi/lib/rentabilidade/tabelaDaGrade.ts";
import { ZipAosPoucos } from "../../../../client-new-kpi/lib/zipAosPoucos.ts";
import { guardado } from "./_linhas.mjs";

const aqui = path.dirname(fileURLToPath(import.meta.url));
const doFront = createRequire(path.join(aqui, "../../../../client-new-kpi/package.json"));
const ExcelJS = doFront("exceljs");
const SheetJS = doFront("xlsx");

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

/** O que a tela passa à planilha: as linhas guardadas por coluna, e as em exibição na ordem da grade (`posicoes` diz outras). */
const daTela = (r, colunasVisiveis, emitidoEm, ctx, posicoes = null) => {
  const g = guardado(r);
  const emExibicao = posicoes ?? linhasEmExibicao(tabelaDaGrade(g, colunasVisiveis), ctx.ordem);
  return [g, colunasVisiveis, emitidoEm, { ...ctx, emExibicao }];
};
const gerarPlanilha = async (...args) => (await planilhaDe(...daTela(...args))).arrayBuffer();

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
// A largura é o maior entre o título e o texto mais comprido, com folga de 3 e piso de 10.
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

// ── a ordem da tela ───────────────────────────────────────────────────────────────────────
const porNome = await abrir(await gerarPlanilha(resultado, null, emitido, { ...contexto, ordem: { chave: "RCA", direcao: "asc" } }));
const t2 = linhaDe(porNome, "Rank");
eq([1, 2, 3].map((i) => porNome.getCell(t2 + i, 3).value), ["=1+1", "ABEL", "WAGNER"], "na ordem escolhida na grade");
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

// ── as colunas que a pessoa desmarcou ─────────────────────────────────────────────────────
const RANK = colunasDaPlanilha([])[0].coluna.chave;
/** A planilha sem as colunas `fora`: os títulos, as linhas até o total, e a aba. */
const semAs = async (fora, r = resultado, metricas = null) => {
  const f = await abrir(await gerarPlanilha(r, metricas, emitido, { ...contexto, fora: new Set(fora) }));
  const topo = f.views[0].ySplit;
  const quantas = f.getRow(topo).cellCount;
  return { f, titulos: valores(f, topo, quantas), linhas: Array.from({ length: f.rowCount - topo }, (_, i) => valores(f, topo + 1 + i, quantas)) };
};
{
  // A lista do modal é o cabeçalho da planilha: as mesmas colunas, na mesma ordem.
  const daGrade = [
    { ...texto("CODFORNEC"), rotulo: "Cód." }, { ...texto("FORNECEDOR"), rotulo: "Fornecedor" },
    { ...texto("CODPROD"), rotulo: "Cód." }, { ...texto("PRODUTO"), rotulo: "Produto" }, colunas[2], colunas[3],
  ];
  const lista = (fora) => colunasDaPlanilha(daGrade, new Set(fora)).map((c) => [c.nome, c.marcada]);
  eq(lista([]), ["Rank", "Cód. Fornecedor", "Fornecedor", "Cód. Produto", "Produto", "Receita Líq.", "% P. RL"].map((nome) => [nome, true]),
    "todas marcadas, na ordem da grade, e cada código diz de quem é");
  eq(lista(["CODFORNEC", "RECEITA_LIQUIDA", "NAO_EXISTE"]).filter(([, marcada]) => !marcada), [["Cód. Fornecedor", false], ["Receita Líq.", false]], "a desmarcada continua na lista");
  const titulos = (fora) => colunasDaPlanilha(daGrade, new Set(fora)).filter((c) => c.marcada).map((c) => c.titulo);
  eq(titulos([]), ["Rank", "Cód.", "Fornecedor", "Cód.", "Produto", "Receita Líq.", "% P. RL"], "na planilha, os títulos da grade");
  eq(titulos(["PRODUTO"]), ["Rank", "Cód.", "Fornecedor", "Cód. Produto", "Receita Líq.", "% P. RL"], "o código sem o nome ao lado diz de quem é");
}
{
  const { f, titulos, linhas } = await semAs(["Perc_Part", "CODRCA"]);
  eq(titulos, ["Rank", "RCA", "Receita Líq.", "QDE Fat."], "as desmarcadas não vão");
  eq(linhas, [[1, "=1+1", 3000, null], [2, "WAGNER", 1500.5, 10], [3, "ABEL", -200.25, 0], ["Total", null, 4300.25, 10]], "cada valor continua embaixo do seu título, até o total");
  eq([1, 2, 3, 4].map((c) => f.getColumn(c).width), [7, 10, 15, 11], "e com a sua largura");
  eq([f.getCell(f.rowCount, 3).numFmt, f.views[0].xSplit], ["#,##0.00;(#,##0.00)", 2], "o formato, e o que fica congelado");
}
{
  const { f, titulos, linhas } = await semAs([RANK]);
  eq([titulos, linhas[0], linhas.at(-1)], [["CODRCA", "RCA", "Receita Líq.", "% P. RL", "QDE Fat."], [12, "=1+1", 3000, 56.4875, null], ["Total", null, 4300.25, 100, 10]],
    "sem o Rank, a palavra Total vai para a primeira coluna de texto");
  eq(f.views[0].xSplit, 2, "… e congelam só os agrupamentos");
}
{
  const { f, titulos, linhas } = await semAs([RANK, "CODRCA", "RCA", "RECEITA_LIQUIDA"]);
  eq([titulos, linhas], [["% P. RL", "QDE Fat."], [[56.4875, null], [50.0125, 10], [-6.5, 0], [100, 10]]], "só números: a linha do total vai sem a palavra, e a ordem ainda é a da grade");
  eq([f.views[0].state, f.views[0].xSplit ?? 0], ["frozen", 0], "nada congelado à esquerda");
  eq(f.getCell(1, 1).value, "Rentabilidade (rotina 9815)", "o cabeçalho do pedido continua");
  const cab = Array.from({ length: f.views[0].ySplit - 1 }, (_, i) => f.getCell(i + 1, 1).value);
  ok(cab.includes("Ordem: Receita Líq., do maior para o menor"), "… e diz a ordem, mesmo sem a coluna dela");
}

// ── o gravador: a mesma planilha pelo ExcelJS, célula a célula ──────────────────────────────
/** Tudo o que um leitor vê de uma aba: valor, formato, fonte, alinhamento, borda, larguras e painel. */
function noExcelJS(folha) {
  const celulas = {};
  folha.eachRow((linha, r) => linha.eachCell((c, i) => {
    const fonte = c.font ?? {};
    const borda = c.border ?? {};
    celulas[`${r}:${i}`] = [
      c.value, c.numFmt ?? "General", fonte.name, fonte.size, fonte.bold === true,
      c.alignment?.horizontal ?? null, c.alignment?.vertical ?? null,
      ["top", "bottom", "left", "right"].map((l) => (borda[l]?.style ? [borda[l].style, borda[l].color?.argb] : null)),
    ];
  }));
  const larguras = Array.from({ length: folha.columnCount }, (_, i) => folha.getColumn(i + 1).width);
  const { state, xSplit, ySplit } = folha.views[0];
  return { nome: folha.name, linhas: folha.rowCount, celulas, larguras, painel: [state, xSplit, ySplit] };
}
const noSheetJS = (bytes) => {
  const livro = SheetJS.read(Buffer.from(bytes), { cellNF: true, cellText: true });
  return livro.SheetNames.map((nome) => {
    const celulas = Object.entries(livro.Sheets[nome]).filter(([k]) => k[0] !== "!");
    return [nome, Object.fromEntries(celulas.map(([k, c]) => [k, [c.t, c.v, c.z, c.w]]))];
  });
};
/** O congelamento como está escrito no arquivo: os leitores não dizem qual painel fica ativo, e o Excel exige que ele exista. */
const painelNoXml = (bytes) => {
  const aba = SheetJS.read(Buffer.from(bytes), { bookFiles: true }).files["xl/worksheets/sheet1.xml"].content;
  const pane = Buffer.from(aba).toString("utf8").match(/<pane ([^>]*)\/>/)[1];
  return Object.fromEntries([...pane.matchAll(/(\w+)="([^"]*)"/g)].map(([, nome, valor]) => [nome, valor]));
};
const comoMatriz = (folhas) => folhas.map((f) => ({ ...f, matriz: [...f.linhas].map((l) => [...l]) }));
async function iguais(args, oque) {
  const antiga = await (await peloExcelJS(comoMatriz(folhasDaRentabilidade(...args)))).arrayBuffer();
  const nova = await (await planilhaDe(...args)).arrayBuffer();
  const [a, b] = [noExcelJS(await abrir(antiga)), noExcelJS(await abrir(nova))];
  ok(Object.keys(a.celulas).length > 15, `${oque}: há o que comparar`);
  eq(b, a, `${oque}: igual à do ExcelJS, lida por ele`);
  eq(noSheetJS(nova), noSheetJS(antiga), `${oque}: igual, lida pelo SheetJS`);
  eq(painelNoXml(nova), painelNoXml(antiga), `${oque}: o mesmo congelamento`);
}
const dificeis = {
  ...resultado,
  linhas: [
    [1, "A & B <LTDA> \"X\" d'Água", 1e-7, 0.1 + 0.2, 1e15],
    [2, "  espaços  nas pontas ", -0.005, 1 / 3, -1],
    [3, "ação ç 日本 🚚", 1234567.891, 12.3456789, 7],
    [4, "=SOMA(A1)", null, null, null],
  ],
};
const comparada = {
  ...resultado,
  filtroAplicado: { ...filtroAplicado, comparacao: { inicio: "2026-10-01", fim: "2026-10-31" } },
  comparacao: { linhas: [[1000, 40, 0], [0, 0, 4], [2000, 60, null]], rodape: [3000, 100, null], percentualDespesas: 31.2, estoqueApuradoEm: null },
};
await iguais(daTela(resultado, null, emitido, contexto), "um período");
await iguais(daTela(dificeis, null, emitido, contexto), "nomes e números difíceis");
await iguais(daTela(comparada, ["RECEITA_LIQUIDA", "Perc_Part"], emitido, contexto), "a comparação");
await iguais(daTela(outro, null, emitido, contexto), "data e %ICMS");
await iguais(daTela({ ...resultado, linhas: [] }, null, emitido, contexto), "sem linhas");
await iguais(daTela(resultado, null, emitido, { ...contexto, fora: new Set([RANK, "CODRCA", "RCA"]) }), "sem o Rank e sem os agrupamentos");
{
  // Na comparação, cada uma das três colunas de uma métrica se tira sozinha.
  const { titulos, linhas } = await semAs(["RECEITA_LIQUIDA|variacao", "Perc_Part"], comparada, ["RECEITA_LIQUIDA", "Perc_Part"]);
  eq(titulos, ["Rank", "CODRCA", "RCA", "Receita Líq. nov/2026", "Receita Líq. out/2026", "% P. RL out/2026", "% P. RL var. p.p."], "na comparação, só a coluna desmarcada sai");
  eq(linhas[0], [1, 12, "=1+1", 3000, 2000, 60, 56.4875 - 60], "… e a variação ainda é contra o período que saiu");
}
{
  const colunasDaConta = ["RECEITA_LIQUIDA", "QDE"].map((chave) => ({ chave, rotulo: chave, precisaDeCusto: false }));
  const porCaixa = {
    codigo: 41, nome: "Por caixa", ativa: true, soNaWeb: false, textoOriginal: null,
    itens: [{ tipo: "coluna", valor: "RECEITA_LIQUIDA" }, { tipo: "operador", valor: "/" }, { tipo: "coluna", valor: "QDE" }],
  };
  const comConta = comColunasCalculadas(guardado(resultado), { disponivel: true, calculadas: [porCaixa], colunas: colunasDaConta, contagens: [] });
  eq(comConta.colunas.at(-1).rotulo, "Por caixa", "a conta está na grade");
  const emExibicao = linhasEmExibicao(tabelaDaGrade(comConta, null), null);
  await iguais([comConta, null, emitido, { ...contexto, emExibicao }], "com uma coluna calculada");
  eq(colunasDaPlanilha(comConta.colunas, new Set(["CALC_41"])).slice(-2).map((c) => [c.nome, c.marcada]), [["QDE Fat.", true], ["Por caixa", false]], "a conta também se tira");
}
{
  // O que o XML não aceita faria o Excel acusar arquivo corrompido: sai do texto.
  const f = await abrir(await gerarPlanilha({ ...resultado, linhas: [[1, "A\u0000B\u000bC\uffffD\ud800E", 1, 1, 1]] }, todas, emitido, contexto));
  eq(f.getCell(linhaDe(f, "Rank") + 1, 3).value, "ABCD\ufffdE", "caractere que o XML proíbe não vai para o arquivo");
}

// ── o arquivo em si: o zip que o Excel lê ─────────────────────────────────────────────────
{
  const zip = Buffer.from(await (await planilhaDe(...daTela(r58, null, emitido, contexto))).arrayBuffer());
  const fim = zip.length - 22;
  eq(zip.readUInt32LE(fim), 0x06054b50, "termina com o índice do zip");
  let p = zip.readUInt32LE(fim + 16);
  const nomes = [];
  for (let i = zip.readUInt16LE(fim + 10); i > 0; i--) {
    eq(zip.readUInt32LE(p), 0x02014b50, "uma entrada do índice");
    const [crc, comprimido, bruto] = [16, 20, 24].map((d) => zip.readUInt32LE(p + d));
    const nome = zip.toString("utf8", p + 46, p + 46 + zip.readUInt16LE(p + 28));
    const inicio = zip.readUInt32LE(p + 42) + 30 + Buffer.byteLength(nome);
    const conteudo = zlib.inflateRawSync(zip.subarray(inicio, inicio + comprimido));
    eq([conteudo.length, zlib.crc32(conteudo)], [bruto, crc], `${nome}: o tamanho e a soma de verificação conferem`);
    nomes.push(nome);
    p += 46 + Buffer.byteLength(nome);
  }
  eq(nomes[0], "[Content_Types].xml", "o primeiro arquivo é o que diz o que são os outros");

  // Os tamanhos do formato têm 4 bytes. Acima disso eles dariam a volta, e o arquivo sairia corrompido sem ninguém avisar.
  const grandeDemais = { message: "o arquivo passou de 4 GB. Exporte menos colunas ou um período menor." };
  let pedidos = 0;
  const pedacos = function* () { for (let i = 0; i < 10; i++) { pedidos++; yield "a".repeat(400); } };
  await assert.rejects(new ZipAosPoucos(1_000).arquivo("x", pedacos()), grandeDemais, "o conteúdo passa do máximo: erro, e não um arquivo corrompido");
  eq(pedidos, 3, "… assim que passa, sem escrever o resto");
  const aosPoucos = new ZipAosPoucos(1_000);
  // Um texto que quase não comprime: cinco arquivos de 300 bytes, cada um abaixo do máximo.
  let semente = 1;
  const semRepeticao = () => Array.from({ length: 300 }, () => String.fromCharCode(33 + ((semente = (semente * 16807) % 2147483647) % 90))).join("");
  await assert.rejects((async () => { for (let n = 0; n < 5; n++) await aosPoucos.arquivo("x" + n, [semRepeticao()]); })(), grandeDemais, "a soma dos arquivos passa: também");
  await new ZipAosPoucos(1_000).arquivo("x", ["a".repeat(1_000)]);
}

// ── mais linhas do que cabem numa aba ─────────────────────────────────────────────────────
{
  const muitas = { ...resultado, linhas: Array.from({ length: 50 }, (_, i) => [100 + i, `RCA ${i}`, 1000 - i, 1, i]) };
  const abrirAbas = async (limite) => {
    const folhas = folhasDaRentabilidade(...daTela(muitas, null, emitido, contexto), limite);
    const livro = new ExcelJS.Workbook();
    await livro.xlsx.load(await (await escreverPlanilha(folhas)).arrayBuffer());
    return livro.worksheets;
  };
  eq((await abrirAbas(undefined)).map((f) => f.name), ["Rentabilidade"], "cabendo, uma aba só");
  const topo = linhaDe((await abrirAbas(undefined))[0], "Rank");

  const abas = await abrirAbas(30);
  eq(abas.map((f) => f.name), ["Rentabilidade", "Rentabilidade 2", "Rentabilidade 3"], "não cabendo, o resto continua em outras");
  ok(abas.every((f) => f.rowCount <= 30), "nenhuma passa do limite");
  eq(abas.slice(1).map((f) => valores(f, 1, 3)), [["Rank", "CODRCA", "RCA"], ["Rank", "CODRCA", "RCA"]], "os títulos se repetem, sem o cabeçalho do pedido");
  eq(abas.slice(1).map((f) => [f.views[0].ySplit, f.views[0].xSplit]), [[1, 3], [1, 3]], "… e ficam congelados");
  eq(abas[1].getColumn(4).width, abas[0].getColumn(4).width, "com as mesmas larguras");
  const ranks = abas.flatMap((f, i) => {
    const de = i === 0 ? topo + 1 : 2;
    return Array.from({ length: f.rowCount - de + 1 }, (_, k) => f.getCell(de + k, 1).value);
  });
  eq(ranks, [...Array.from({ length: 50 }, (_, i) => i + 1), "Total"], "o Rank segue de uma aba para a outra, e o total fica no fim da última");

  const justas = await abrirAbas(topo + 50);
  eq([justas.length, valores(justas[1], 2, 1)], [2, ["Total"]], "as linhas enchem a aba: o total vai para a seguinte");
}

// ── o progresso e o Cancelar ──────────────────────────────────────────────────────────────
{
  const partes = [];
  // Sem temporizador nenhum: numa aba em segundo plano o navegador os atende uma vez por segundo.
  mock.timers.enable({ apis: ["setTimeout", "setInterval", "setImmediate"] });
  await planilhaDe(...daTela(r58, null, emitido, contexto), { aoAvancar: (parte) => partes.push(parte) });
  mock.timers.reset();
  eq(partes.length, 8, "7.289 linhas: um aviso a cada mil");
  ok(partes.every((p, i) => p > (partes[i - 1] ?? 0) && p <= 1), "o progresso só sobe");
  eq(partes.at(-1), 1, "… até o fim");

  const controle = new AbortController();
  let pedidas = 0;
  const folha = {
    aba: "X", larguras: [10], congelar: { colunas: 1, linhas: 1 },
    linhas: (function* () { for (;;) { pedidas++; yield [{ v: pedidas }]; } })(),
  };
  const gerando = escreverPlanilha([folha], { signal: controle.signal, aoEscrever: (linhas) => linhas >= 3000 && controle.abort() });
  await assert.rejects(gerando, { name: "AbortError" }, "cancelar interrompe a geração");
  eq(pedidas, 3000, "… e nenhuma linha a mais é montada");
}
eq(avisoDePlanilhaGrande(100_000), null, "até 100 mil linhas, sem aviso");
eq(avisoDePlanilhaGrande(480_000), "São 480.000 linhas: pode demorar, e o arquivo será grande.", "acima, o aviso");

console.log(`✓ rt23 passou — ${n} conferências`);
