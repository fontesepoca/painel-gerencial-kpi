/**
 * sp89: o resumo do fornecedor no papel (plano 2026-12-18-simulador-resumo-do-fornecedor, Tasks 3 a 5).
 * Sem banco e sem rede.
 *
 *   A — as contas do papel: Meses Qtd (disponível ÷ G. Mês), Meses R$ sem venda, a linha TOTAL
 *       FORNECEDOR e os subtotais por filial do Resumo Estoque e do Resumo Impostos.
 *   B — as folhas: o resumo depois do último produto, a ordem dos blocos, a quebra entre filiais, um
 *       fornecedor nunca na folha do outro e a contagem de folhas.
 *   C — o desenho: títulos e pé da 9815, "Sem movimento no período", "(continuação)", a aba do gabarito
 *       e o DIVERGENCIAS.
 *
 *   node --experimental-strip-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs \
 *     docs/rotinas/simulador-preco/validacao/sp89_resumo_papel.mjs
 */
import { readFileSync, existsSync } from "node:fs";

let conferencias = 0;
let falhas = 0;
function ok(condicao, descricao, detalhe = "") {
  conferencias++;
  if (!condicao) {
    falhas++;
    console.log(`FALHOU: ${descricao}${detalhe ? ` — ${detalhe}` : ""}`);
  }
}
const eq = (a, b, descricao) => ok(JSON.stringify(a) === JSON.stringify(b), descricao, `${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`);
async function importar(caminho) {
  try {
    return await import(caminho);
  } catch (e) {
    ok(false, `importa ${caminho}`, e.message.split("\n")[0]);
    return null;
  }
}

// ── Fixtures ──
const mes = (vlFat) => ({ vlFat, vlCustoFin: vlFat / 2, pLb: null, st: 1, pSt: null, vlPisCof: 2, pPisCof: null });
const estoque = (codFilial, icms, pisCofins, vlCustoRep, vlPrVenda) => ({ codFilial, icms, pisCofins, vlCustoRep, vlPrVenda });
const imposto = (codFilial, tipoOp, fat) => ({ codFilial, tipoOp, cstPisCof: "D/C", lbIdeal: 20, meses: [mes(fat), mes(fat * 2), mes(0)] });
const total = (parcial) => ({
  qtVendMes: 0, qtVendMes1: 0, qtVendMes2: 0, qtVendMes3: 0, giroMes: 0, pendente: 0, transito: 0, qtReserv: 0,
  qtDisp: 0, qtAvaria: 0, qtFuro: 0, qtVencido: 0, compraQde: 0, compraBonif: 0, cobertura: 3, coberturaRitmo: 2, ...parcial,
});

// ── A. As contas ──
const rs = await importar("@/lib/resumoDoFornecedor.ts");
if (rs) {
  const { mesesEmQuantidade, mesesQtdDoTotal, mesesEmReais, totalDoFornecedor, linhasDoResumoEstoque, linhasDoResumoImpostos, filiaisDoResumo } = rs;

  eq(mesesEmQuantidade(11355, 5256), 6.5, "Meses Qtd: 11.355 ÷ (5.256 ÷ 3) = 6,5 (o 65118/7 da sp75)");
  eq(mesesEmQuantidade(10, 0), "s/venda", "Meses Qtd sem venda: s/venda");
  eq(mesesEmQuantidade(10, -3), "s/venda", "Meses Qtd com devolução maior que a venda: s/venda");
  eq(mesesQtdDoTotal([{ codFilial: "7", disp: 100, venda3m: 30 }, { codFilial: "27", disp: 50, venda3m: 0 }]), 15,
    "Meses Qtd do total: Σ disp ÷ (Σ venda ÷ 3)");
  eq(mesesQtdDoTotal([]), "s/venda", "Meses Qtd do total sem filial: s/venda");

  const fat = (mesesEst, vendas) => ({ mesesEst, meses: vendas.map((vlVend) => ({ vlVend })) });
  eq(mesesEmReais(fat(2.3456, [0, 10, 10, 10])), 2.3, "Meses R$: o número do Oracle com 1 casa");
  eq(mesesEmReais(fat(0, [5, 0, 0, 0])), "s/venda", "Meses R$ sem venda nos 3 meses fechados: s/venda (o atual não conta)");

  const t = totalDoFornecedor([
    { total: total({ qtDisp: 10, qtVendMes1: 4, qtReserv: 1 }) },
    { total: total({ qtDisp: 5, qtVendMes1: 6, qtReserv: 2 }) },
  ]);
  eq([t.qtDisp, t.qtVendMes1, t.qtReserv], [15, 10, 3], "TOTAL FORNECEDOR soma os totais dos produtos impressos");
  eq([t.cobertura, t.coberturaRitmo], [null, null], "TOTAL FORNECEDOR não leva cobertura");

  // A filial 7 do PDF da 9815 (folha 46): três combinações e o subtotal.
  const linhasEst = linhasDoResumoEstoque([
    estoque("7", "D/C", "D/C", 92, 63), estoque("7", "D/C", "RETIDO", 171, 263), estoque("7", "ST", "D/C", 619472, 1026852),
    estoque("27", "ST", "D/C", 571332, 749028),
  ]);
  eq(linhasEst.map((l) => l.tipo), ["linha", "linha", "linha", "subtotal", "linha", "subtotal", "total"],
    "Resumo Estoque: linhas, subtotal por filial e o total no fim");
  eq([linhasEst[3].somas.vlCustoRep, linhasEst[3].somas.vlPrVenda], [619735, 1027178], "subtotal da filial 7 = soma exata das linhas");
  eq(linhasEst[3].codFilial, "7", "o subtotal diz de que filial é");
  eq(linhasEst[6].somas.vlCustoRep, 619735 + 571332, "o total do fornecedor soma todas as filiais");

  const linhasImp = linhasDoResumoImpostos([imposto("24", "ST", 10), imposto("7", "ST", 100), imposto("7", "TRI", 50)]);
  eq(linhasImp.filter((l) => l.tipo === "linha").map((l) => l.dado.codFilial), ["7", "7", "24"], "Resumo Impostos em ordem de filial (número)");
  const sub7 = linhasImp.find((l) => l.tipo === "subtotal" && l.codFilial === "7");
  eq(sub7.somas.map((m) => m.vlFat), [150, 300, 0], "subtotal do Impostos soma o faturado de cada mês");
  eq(linhasImp.at(-1).somas.map((m) => m.vlPisCof), [6, 6, 6], "total do Impostos soma o PIS/COF dos 3 meses");

  eq(filiaisDoResumo({ faturamento: [{ codFilial: "27" }], estoque: [{ codFilial: "7" }], impostos: [], giro: [{ codFilial: "12" }] }),
    ["7", "12", "27"], "as filiais do resumo em ordem numérica");
}

// ── B. As folhas ──
const rel = await importar("@/lib/relatorioPreCompra.ts");
if (rel && rs) {
  const { montarFolhas, estimarFolhas, ALTURA_UTIL_DA_FOLHA_MM } = rel;
  ok(typeof rel.ALTURA_DA_LINHA_DO_RESUMO_MM === "number", "as alturas do resumo existem (Task 4)");

  const fornecedor = (codFornec) => ({ codFornec, fornecedor: "F" + codFornec, contato: null, telRep: null, telFab: null, prazoPagamento: null });
  const produto = (codFornec, codProd, filiais) => ({
    codProd, descricao: "P" + codProd, codFornec, linhas: Array.from({ length: filiais }, () => ({})), total: total({ qtDisp: 1 }),
  });
  const resumo = (codFornec, filiais, combinacoes = 3) => {
    const fs = Array.from({ length: filiais }, (_, i) => String(i + 1));
    return {
      codFornec, prazoEstoqueMaximo: "90",
      faturamento: fs.map((codFilial) => ({ codFilial, vlRecebVenc: 0, vlRecebAberto: 0, vlCustoRep: 0, vlPrVenda: 0, mesesEst: 0, mesesEstGer: 0, meses: [] })),
      estoque: fs.flatMap((c) => Array.from({ length: combinacoes }, (_, k) => estoque(c, k ? "ST" : "D/C", "D/C", 1, 1))),
      impostos: fs.flatMap((c) => Array.from({ length: combinacoes }, (_, k) => imposto(c, "T" + k, 1))),
      giro: fs.map((codFilial) => ({ codFilial, disp: 1, venda3m: 3 })),
    };
  };
  const blocos = (folhas) => folhas.flatMap((f) => f.pedacosDoResumo.map((p) => p.bloco));

  // Sem resumos: as folhas de antes, sem pedaços (o sp67 confere o resto).
  const semResumo = montarFolhas([produto(1, 10, 4), produto(1, 11, 4)], [fornecedor(1)]);
  eq(semResumo.map((f) => f.pedacosDoResumo.length), [0], "sem resumos, nenhuma folha leva pedaço do resumo");

  // Um fornecedor, 2 produtos de 4 filiais: o resumo começa na folha dos produtos e segue na ordem da 9815.
  const um = montarFolhas([produto(1, 10, 4), produto(1, 11, 4)], [fornecedor(1)], [resumo(1, 4)]);
  ok(um[0].produtos.length === 2 && um[0].pedacosDoResumo.length > 0, "o resumo começa na folha do último produto, quando cabe");
  eq([...new Set(blocos(um))], ["total", "faturamento", "verbas", "estoque", "impostos"], "os blocos na ordem da 9815");
  eq(um[0].pedacosDoResumo[0].bloco, "total", "a linha TOTAL FORNECEDOR fica junto do último produto");
  ok(um.every((f) => f.total === um.length) && um.map((f) => f.numero).join() === um.map((_, i) => i + 1).join(),
    "Página X de Y conta as folhas do resumo");
  ok(um.filter((f) => f.pedacosDoResumo.length > 0).every((f) => f.respiro === 0 && f.vao === 0),
    "a folha com resumo não estica os produtos (respiro e vão 0)");

  // Muitas filiais: o Estoque se parte, só entre filiais, e a parte seguinte é continuação.
  const grande = montarFolhas([produto(1, 10, 12)], [fornecedor(1)], [resumo(1, 12)]);
  const pedacosEstoque = grande.flatMap((f) => f.pedacosDoResumo.filter((p) => p.bloco === "estoque"));
  ok(pedacosEstoque.length >= 2, "o Resumo Estoque de 12 filiais passa de uma folha", String(pedacosEstoque.length));
  const linhasEst = rs.linhasDoResumoEstoque(resumo(1, 12).estoque);
  for (const p of pedacosEstoque.slice(0, -1)) {
    ok(linhasEst[p.fim - 1]?.tipo === "subtotal", "a quebra cai depois do subtotal de uma filial", JSON.stringify(p));
  }
  eq(pedacosEstoque.map((p) => p.continuacao), pedacosEstoque.map((_, i) => i > 0), "só as partes seguintes são continuação");
  eq(pedacosEstoque.at(-1).fim, linhasEst.length, "o Estoque sai inteiro, até o total");
  eq(pedacosEstoque.slice(1).map((p) => p.inicio), pedacosEstoque.slice(0, -1).map((p) => p.fim), "as partes não pulam nem repetem linhas");
  ok(grande.every((f) => (f.alturaUsada ?? 0) <= ALTURA_UTIL_DA_FOLHA_MM + 1e-9), "nenhuma folha passa da altura útil");

  // Dois fornecedores: cada um com o seu resumo, e o segundo começa numa folha nova.
  const dois = montarFolhas([produto(1, 10, 4), produto(2, 20, 4)], [fornecedor(1), fornecedor(2)], [resumo(1, 4), resumo(2, 4)]);
  ok(dois.every((f) => f.pedacosDoResumo.every((p) => p.codFornec === f.fornecedor.codFornec)), "um resumo nunca fica na folha de outro fornecedor");
  const primeiraDo2 = dois.findIndex((f) => f.fornecedor.codFornec === 2);
  ok(primeiraDo2 > 0 && dois[primeiraDo2].produtos[0]?.codFornec === 2, "o fornecedor seguinte começa numa folha nova, pelos produtos");
  ok(dois.slice(0, primeiraDo2).some((f) => f.pedacosDoResumo.some((p) => p.bloco === "impostos")), "o resumo do primeiro termina antes do segundo");

  // A estimativa do quadro antes de imprimir.
  ok(estimarFolhas(132, 4, 1) > estimarFolhas(132, 4), "a estimativa conta as folhas do resumo");
  ok(estimarFolhas(132, 4, 2) > estimarFolhas(132, 4, 1), "cada fornecedor soma as folhas do seu resumo");
}

// ── C. O desenho ──
const ler = (c) => (existsSync(c) ? readFileSync(c, "utf8").replace(/\r\n/g, "\n") : "");
const componente = ler("client-new-kpi/components/simulador-preco/relatorio/ResumoDoFornecedor.tsx");
ok(componente.length > 0, "o componente do resumo existe (Task 5)");
for (const titulo of ["TOTAL FORNECEDOR:", "RESUMO FATURAMENTO", "RESUMO DE VERBAS / ESTOQUE", "RESUMO ESTOQUE", "RESUMO IMPOSTOS", "TOTAL FORNECEDOR =>"]) {
  ok(componente.includes(titulo), `o papel tem "${titulo}", como a 9815`);
}
ok(componente.includes("(*) São consideradas as verbas do grupo, conforme fornecedor principal"), "o pé das verbas, exato");
ok(componente.includes("Sem movimento no período"), "bloco sem linha do data mart: Sem movimento no período");
ok(componente.includes("(continuação)"), "a parte seguinte de um bloco diz (continuação)");
for (const coluna of ["VENCIDO", "A Vencer", "Custo Rep", "Pr.Venda", "Meses R$", "Meses Qtd", "RL(Fat)", "CMV", "%LB", "Peso", "RL/Kg", "%CKT", "%LB Min", "%ST", "PIS/COF", "%P/C"]) {
  ok(componente.includes(`>${coluna}<`), `a coluna ${coluna} no papel`);
}
ok(/mesesEmQuantidade|mesesQtdDoTotal/.test(componente) && /mesesEmReais/.test(componente), "Meses Qtd e Meses R$ pelas funções da lib");
const folhaDoPapel = ler("client-new-kpi/components/simulador-preco/relatorio/RelatorioPreCompra.tsx");
ok(/pedacosDoResumo\.map\(/.test(folhaDoPapel) && folhaDoPapel.indexOf("pedacosDoResumo.map(") > folhaDoPapel.indexOf("folha.produtos.map("),
  "a folha desenha os pedaços do resumo depois dos produtos");

const gab = await importar("@/lib/gabaritoDoRelatorio.ts");
if (gab) {
  ok(gab.ABAS_DO_GABARITO.some((a) => a.id === "resumo" && a.rotulo === "Resumo do fornecedor"), "a Tabela gabarito tem a aba Resumo do fornecedor");
  const doResumo = gab.CAMPOS_DO_GABARITO.filter((c) => c.aba === "resumo").map((c) => c.campo);
  for (const campo of ["VENCIDO", "A Vencer", "Custo Rep", "Pr.Venda", "Meses R$", "Meses Qtd", "RL(Fat)", "CMV", "%LB", "Peso", "RL/Kg", "%CKT", "ICMS", "PIS/COFINS", "%LB Min", "ST", "%ST", "PIS/COF", "%P/C"]) {
    ok(doResumo.includes(campo), `o gabarito explica ${campo}`, JSON.stringify(doResumo));
  }
}
const div = ler("docs/rotinas/simulador-preco/DIVERGENCIAS.md");
ok(/^## 21\. /m.test(div) && /^## 22\. /m.test(div), "DIVERGENCIAS tem os nº 21 e 22");
const indice = div.slice(0, div.indexOf("\n## 1."));
for (const n of [18, 21, 22]) ok(new RegExp(`\\b${n}\\b`).test(indice), `o índice do DIVERGENCIAS lista o nº ${n}`);
ok(/## 7\. O resumo do fornecedor/.test(ler("docs/rotinas/simulador-preco/RELATORIO_PRE_COMPRA.md")), "RELATORIO_PRE_COMPRA.md explica o resumo");

console.log(`sp89: ${conferencias} conferências, ${falhas} falhas`);
process.exit(falhas > 0 ? 1 : 0);
