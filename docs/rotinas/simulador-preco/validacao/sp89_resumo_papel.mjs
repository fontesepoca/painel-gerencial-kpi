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
 *   D — as larguras: nenhum número do Faturamento e do Impostos sai cortado. Até 23/12/2026 as colunas
 *       eram todas iguais, e o total de 1.494.306 saía "1.494.30" (medido com o fornecedor 234).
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
  const { montarFolhas, ALTURA_UTIL_DA_FOLHA_MM } = rel;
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
  // Desde 30/12/2026 o resumo entra no espaço das anotações, e cada produto fica com pelo menos 7mm delas.
  const [folha1] = um;
  ok(folha1.linha === 12.4 && (folha1.alturas ?? []).every((h) => h >= rel.ALTURA_FIXA_DO_PRODUTO_MM + 4 * 12.4 + 7 - 1e-9), "na folha com resumo a filial não encolhe, e ainda sobra espaço para anotar", JSON.stringify([folha1.linha, folha1.alturas]));
  ok(um.every((f) => f.alturaUsada <= ALTURA_UTIL_DA_FOLHA_MM + 1e-9), "e a folha não passa da altura útil");
  // Também com UM produto só na última folha (fornecedor de quantidade ímpar), que recebe metade da sobra: a metade de uma
  // sobra pequena não pode descer do mínimo. Medido em 30/12/2026 no fornecedor 234: saíam 6mm.
  for (const filiais of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const [ultima] = montarFolhas([produto(1, 10, filiais)], [fornecedor(1)], [resumo(1, 4)]);
    const anotar = (ultima.alturas?.[0] ?? 0) - rel.ALTURA_FIXA_DO_PRODUTO_MM - filiais * ultima.linha;
    ok(anotar >= 7 - 0.02, `um produto de ${filiais} filiais com o resumo: 7mm para anotar, no mínimo`, String(anotar));
    ok(ultima.alturaUsada <= ALTURA_UTIL_DA_FOLHA_MM + 1e-9, `e a folha dele não passa da altura útil (${filiais})`, String(ultima.alturaUsada));
  }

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

// ── D. As larguras ──
const papel = (await importar("@/components/simulador-preco/relatorio/formatoDoPapel.ts")) ?? {};
const { LARGURAS_DO_FATURAMENTO_MM: LF, LARGURAS_DO_IMPOSTO_MM: LI, LETRA_DO_RESUMO_PT, escalaNoResumo, larguraNoPapel } = papel;
ok(Array.isArray(LF) && Array.isArray(LI) && typeof escalaNoResumo === "function", "o resumo tem larguras próprias e a escala dele");
if (Array.isArray(LF) && Array.isArray(LI) && typeof escalaNoResumo === "function") {
  eq([LF.length, LI.length], [25, 25], "FIL + 4 meses de 6 colunas; FIL, ICMS, PIS/COF, %LB Min + 3 meses de 7");
  for (const [nome, l] of [["Faturamento", LF], ["Impostos", LI]]) {
    const soma = Math.round(l.reduce((s, mm) => s + mm, 0) * 10) / 10;
    ok(soma <= 284.8 && soma > 284, `${nome}: as colunas enchem a folha sem passar dela`, String(soma));
  }
  const meses = (l, primeira, quantas) => Array.from({ length: (l.length - primeira) / quantas }, (_, i) => l.slice(primeira + i * quantas, primeira + (i + 1) * quantas));
  ok(meses(LF, 1, 6).every((m) => m.join() === LF.slice(1, 7).join()), "Faturamento: os 4 meses com as mesmas larguras");
  ok(meses(LI, 4, 7).every((m) => m.join() === LI.slice(4, 11).join()), "Impostos: os 3 meses com as mesmas larguras");

  // Os que saíam cortados no 234, medidos no navegador (mm a 7pt): agora em tamanho normal.
  const [rl, cmv, lb, peso] = LF.slice(1);
  eq([["1.494.306", rl], ["1.106.248", cmv], ["1.201.989", rl], ["-12,345", lb], ["120.083", peso]].map(([t, mm]) => escalaNoResumo(t, mm, true)),
    [1, 1, 1, 1, 1], "Faturamento: os totais do 234 no tamanho normal");
  eq([["1.439.130", LI[4]], ["1.049.265", LI[5]], ["123.456", LI[7]], ["123.456", LI[9]]].map(([t, mm]) => escalaNoResumo(t, mm, true)),
    [1, 1, 1, 1], "Impostos: os totais do 234 no tamanho normal");
  eq(["TRIB-E18%/S18%", "TRIB-E12%/S18%", "ST-E12%/S12%", "ST-IMPORTADO", "TRIB-ME/PR"].map((t) => escalaNoResumo(t, LI[1], false)),
    [1, 1, 1, 1, 1], "Impostos: o ICMS comprido inteiro, no tamanho normal");

  // O fornecedor grande: diminui, mas cabe inteiro (o recuo e os fios da célula somam 1,4mm).
  const mmNoResumo = (t, mm, n) => (larguraNoPapel(t, n) * LETRA_DO_RESUMO_PT * escalaNoResumo(t, mm, n)) / papel.LETRA_DO_PAPEL_PT;
  // Em Arial (30/12/2026), mais estreita que a Geist, "99.999.999" já cabe inteiro; o maior ainda diminui.
  eq(escalaNoResumo("99.999.999", rl, true), 1, "Faturamento: até 99.999.999 no tamanho normal");
  for (const [t, mm] of [["999.999.999", rl], ["-999.999.999", cmv], ["99.999.999", peso], ["-12.345,678", lb], ["12.345.678", LI[7]], ["12.345.678", LI[9]]]) {
    ok(escalaNoResumo(t, mm, true) < 1 && mmNoResumo(t, mm, true) <= mm - 1.4 + 1e-9, `${t} diminui e cabe em ${mm}mm`, String(mmNoResumo(t, mm, true)));
  }

  // O componente usa as duas: as larguras no colgroup, e toda célula de número pela Celula.
  ok(/<Colunas larguras=\{LARGURAS_DO_FATURAMENTO_MM\} \/>/.test(componente) && /<Colunas larguras=\{LARGURAS_DO_IMPOSTO_MM\} \/>/.test(componente),
    "os dois blocos levam o colgroup com as suas larguras");
  const corpo = (de, ate) => componente.slice(componente.indexOf(de), ate ? componente.indexOf(ate) : undefined);
  ok(!/<td className="rpc-num/.test(corpo("function CelulasDoMesDoFaturamento", "// ── Resumo de Verbas")), "nenhum número do Faturamento fora da Celula");
  ok(!/<td className="rpc-num/.test(corpo("function CelulasDoMesDoImposto")), "nenhum número do Impostos fora da Celula");
}

console.log(`sp89: ${conferencias} conferências, ${falhas} falhas`);
process.exit(falhas > 0 ? 1 : 0);
