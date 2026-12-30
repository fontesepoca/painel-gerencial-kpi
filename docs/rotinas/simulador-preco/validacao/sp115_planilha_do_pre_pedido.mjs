/**
 * sp115: o pré-pedido em Excel (spec docs/superpowers/specs/2026-12-30-simulador-exportar-excel-design.md). Sem banco:
 *   1. gera o arquivo pelo `lib/excel.ts` do DRE, reabre e confere célula por célula;
 *   2. as contas são as da folha impressa;
 *   3. sem termo, sem caixa, cancelado, várias filiais;
 *   4. a API e a tela (guarda de código).
 *
 *   node --experimental-strip-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs \
 *     docs/rotinas/simulador-preco/validacao/sp115_planilha_do_pre_pedido.mjs
 */
import { existsSync, readFileSync } from "node:fs";
import * as XLSX from "../../../../client-new-kpi/node_modules/xlsx/xlsx.mjs";

const raiz = new URL("../../../../", import.meta.url);
const ler = (caminho) => (existsSync(new URL(caminho, raiz)) ? readFileSync(new URL(caminho, raiz), "utf8").replace(/\r\n/g, "\n") : "");

let conferencias = 0;
let falhas = 0;
function ok(condicao, descricao, detalhe = "") {
  conferencias++;
  if (!condicao) {
    falhas++;
    console.log(`FALHA  ${descricao}${detalhe ? `\n       ${detalhe}` : ""}`);
  }
}
function eq(obtido, esperado, descricao) {
  ok(JSON.stringify(obtido) === JSON.stringify(esperado), descricao, `esperado ${JSON.stringify(esperado)}, veio ${JSON.stringify(obtido)}`);
}
function fim() {
  console.log(falhas === 0 ? `sp115: ${conferencias} conferências, todas passaram.` : `sp115: ${falhas} de ${conferencias} conferências FALHARAM.`);
  process.exit(falhas === 0 ? 0 : 1);
}

// ── os dados: o 44274, com os números lidos do banco em 30/12/2026 ──
const linha = (nroItem, codFilial, codProd, qtPedida, prCompra, extra = {}) => ({
  nroItem, codProd, descricao: `PRODUTO ${codProd}`, codFilial, razaoFilial: `EPOCA ${codFilial.trim()}`, cnpjFilial: "08450457000100", codFornec: 1,
  fornecedor: "COLGATE-PALMOLIVE COMERCIAL LTDA", qtPedida, prNet: prCompra, prCompra, pesoBruto: 0, volume: 0, bnfDin: 0, bnfMerc: 0,
  prFinal: prCompra, qtUnitCx: null, codFab: null, codBarras: null, ...extra,
});
const base = {
  codPrePedido: 44274, posicao: "L", dtLanc: "2026-12-30T10:20:00", comprador: "183 - PEDRO VB",
  fornecedorDoCabecalho: "1-COLGATE-PALMOLIVE COMERCIAL LTDA", prazo: "028 dias", obs: ["TESTE DA NEGOCIACAO 2", "SEGUNDA LINHA"], prazos: [], contatos: [],
};
const negociado = (codProd, qtdComprada, qtdBonificada, custoCompra, verba = {}) => ({
  codProd, descricao: null, regimeSimples: false, qtdComprada, qtdBonificada, bonifGeraCredito: false, custoCompra, custoSemSt: custoCompra,
  vlStEntrada: 0, percFreteFob: 0, verbaPct: 0, baseVerba: null, verbaFixa: 0, verbaUnit: 0, ncm: null, cst: null, cClassTrib: null, situacaoRfb: null,
  percIpi: 0, vlIpi: 0, percIcmsEnt: 0, percBaseRedEnt: 0, vlSt: 0, perPis: 0, perCofins: 0, percIva: 0, percAliqInt: 0, percAliqExt: 0,
  efetivaCbs: 0, efetivaIbsUf: 0, efetivaIbsMun: 0, custoNet: 0, creditoUnit: 0, icmsUnit: null, pisUnit: null, cofinsUnit: null, baseCreditoUnit: null, ...verba,
});
const termo = (codFilial, itens) => ({ codFilial, cenario: { id: "2027", rotulo: "2027 Ref. TCU", icmsSobreCbs: true }, regiao: { numero: 1, nome: "MINAS GERAIS" }, itens });
const verba5 = { verbaPct: 5, baseVerba: "GROSS", verbaFixa: 0.05, verbaUnit: 0.3595238095 };

const lib = await import("@/lib/exportarPrePedido.ts").catch((e) => ({ erro: e }));
ok(!lib.erro, "lib/exportarPrePedido.ts existe", String(lib.erro ?? "").slice(0, 200));
if (lib.erro) fim();
const { planilhasDoPrePedido, nomeDaPlanilha } = lib;
const { gerarPlanilha } = await import("@/lib/excel.ts");

/** Gera, reabre e devolve as abas. */
async function abrir(dados, leitura) {
  const blob = await gerarPlanilha(planilhasDoPrePedido(dados, leitura));
  return XLSX.read(await blob.arrayBuffer(), { type: "array", cellNF: true });
}
const titulosDe = (aba) => XLSX.utils.sheet_to_json(aba, { header: 1, defval: null })[0];
/** A célula de uma coluna pelo título, na linha `n` do corpo (1 = a primeira). */
const celula = (aba, titulo, n) => aba[XLSX.utils.encode_cell({ r: n, c: titulosDe(aba).indexOf(titulo) })];
const perto = (a, b) => typeof a === "number" && Math.abs(a - b) < 1e-6;

const COLUNAS = [
  "Filial", "Item", "Código interno", "Código de fábrica", "Código de barras", "Produto", "Qt unid. cx", "Caixas", "Qtde comprada", "NET (sem ST)", "Preço unit.", "Vl. total",
  "Un. bonificadas", "Bonificação (R$)", "Bonificação (%)", "Verba (R$)", "Verba (%)", "Sell in (%)", "Sell out (%)", "Verba total (%)", "Verba (R$/un)", "Peso (kg)", "Volume",
];

// ── 1. o 44274 ──
{
  const dados = { ...base, itens: [linha(1, "7 ", 65118, 1440, 6.5, { descricao: "CD COLGATE ANTI-CARIES 1X180GR", pesoBruto: 286.8, volume: 0.5285, qtUnitCx: 72, codFab: "FBR13461B", codBarras: 7891024134610 })] };
  const livro = await abrir(dados, { motivo: null, termos: [termo("7", [negociado(65118, 1440, 72, 6.5, verba5)])] });
  eq(livro.SheetNames, ["Itens", "Pré-pedido"], "duas abas: Itens e Pré-pedido");
  const itens = livro.Sheets["Itens"];
  eq(titulosDe(itens), COLUNAS, "as colunas, na ordem aprovada");
  const v = (t) => celula(itens, t, 1)?.v;
  eq([celula(itens, "Código interno", 1)?.t, v("Código interno"), celula(itens, "Código interno", 1)?.z], ["n", 65118, "0"], "Código interno é número, sem ponto de milhar");
  eq([v("Código de fábrica"), celula(itens, "Código de fábrica", 1)?.t], ["FBR13461B", "s"], "o código de fábrica, em texto");
  eq([v("Código de barras"), celula(itens, "Código de barras", 1)?.t, celula(itens, "Código de barras", 1)?.z], [7891024134610, "n", "0"], "o código de barras inteiro, sem 7,89E+12");
  eq([v("Filial"), v("Item"), v("Produto")], ["7", 1, "CD COLGATE ANTI-CARIES 1X180GR"], "filial sem espaços, item e produto");
  eq([v("Qt unid. cx"), v("Caixas"), v("Qtde comprada")], [72, 20, 1440], "1.440 unidades = 20 caixas de 72");
  eq([v("NET (sem ST)"), v("Preço unit."), v("Vl. total")], [6.5, 6.5, 9360], "os preços e o total");
  eq([v("Un. bonificadas"), v("Bonificação (R$)"), v("Bonificação (%)")], [72, 468, 5], "a bonificação do termo");
  ok(perto(v("Verba (R$)"), 543.6) || Math.abs(v("Verba (R$)") - 543.6) < 0.005, "a verba em R$", String(v("Verba (R$)")));
  eq([v("Verba (%)"), v("Sell in (%)"), v("Sell out (%)"), v("Verba total (%)"), v("Verba (R$/un)")], [5, 0, 0, 5, 0.05], "a verba digitada, em colunas de número; sem sell in e sell out, a total é a verba");
  const partes = await abrir(dados, { motivo: null, termos: [termo("7", [negociado(65118, 1440, 72, 6.5, { ...verba5, verbaPct: 3, sellInPct: 2, sellOutPct: 1.5 })])] });
  const p = (t) => celula(partes.Sheets["Itens"], t, 1);
  eq(["Verba (%)", "Sell in (%)", "Sell out (%)", "Verba total (%)"].map((t) => p(t).v), [3, 2, 1.5, 6.5], "sell in, sell out e a verba total, cada um na sua coluna");
  eq(["Sell in (%)", "Sell out (%)", "Verba total (%)"].map((t) => p(t).z), [p("Verba (%)").z, p("Verba (%)").z, p("Verba (%)").z], "no formato da Verba (%)");
  eq([v("Peso (kg)"), v("Volume")], [286.8, 0.5285], "peso e volume com o valor cru, sem arredondar");
  for (const t of COLUNAS.filter((c) => !["Filial", "Produto", "Código de fábrica"].includes(c))) eq(celula(itens, t, 1)?.t, "n", `${t} é número`);
  eq([celula(itens, "NET (sem ST)", 1).z, celula(itens, "Verba (R$/un)", 1).z], ["#,##0.000000", "#,##0.0000"], "preço com 6 casas, verba por unidade com 4");
  eq(XLSX.utils.sheet_to_json(itens, { header: 1 }).length, 2, "sem linha de total na aba Itens: o filtro somaria em dobro");

  // A aparência, vista no LibreOffice em 30/12/2026.
  const [abaItens, abaCapa] = planilhasDoPrePedido(dados, { motivo: null, termos: [] });
  const estilo = (t) => abaItens.matriz[1][COLUNAS.indexOf(t)].s;
  eq(["Item", "Código interno", "Código de fábrica", "Código de barras", "Produto", "Vl. total"].map((t) => estilo(t).alinhar), ["esquerda", "esquerda", "esquerda", "esquerda", "esquerda", "direita"], "item e código à esquerda, senão um gruda no outro");
  eq(abaCapa.matriz[0].map((c) => c.s.alinhar), ["esquerda", "esquerda"], "rótulo e valor da capa na mesma altura");
  ok([abaItens, abaCapa].every((p) => !p.larguras.includes(9)), "nenhuma largura 9: é o padrão do ExcelJS, que não a grava");
  ok(abaItens.larguras[COLUNAS.indexOf("Produto")] >= 50, "50 letras de produto cabem");
  eq(abaItens.congelar, { colunas: 6, linhas: 1 }, "título e colunas até o Produto presos");

  const capa = XLSX.utils.sheet_to_json(livro.Sheets["Pré-pedido"], { header: 1, defval: null });
  const campo = (rotulo) => capa.find((l) => l[0] === rotulo)?.[1];
  eq([campo("Pré-pedido"), campo("Posição"), campo("Fornecedor"), campo("Comprador"), campo("Emissão"), campo("Prazo")],
    [44274, "Liberado", "1-COLGATE-PALMOLIVE COMERCIAL LTDA", "183 - PEDRO VB", "30/12/2026", "028 dias"], "a capa");
  const iObs = capa.findIndex((l) => l[0] === "Observações");
  eq([capa[iObs][1], capa[iObs + 1][1]], ["TESTE DA NEGOCIACAO 2", "SEGUNDA LINHA"], "as observações, uma por linha");
  const iTab = capa.findIndex((l) => l[0] === "Filial");
  eq(capa[iTab], ["Filial", "Razão social", "CNPJ", "Prazo", "Qtde comprada", "Vl. total", "Un. bonificadas", "Bonificação (R$)", "Bonificação (%)", "Verba (R$)", "Peso (kg)", "Volume"], "o quadro por filial");
  eq(capa[iTab + 1].slice(0, 9), ["7", "EPOCA 7", "08450457000100", "028 dias", 1440, 9360, 72, 468, 5], "a filial 7, com o CNPJ em texto");
  eq([capa[iTab + 2][0], ...capa[iTab + 2].slice(4, 9)], ["TOTAL", 1440, 9360, 72, 468, 5], "o TOTAL");
  ok(!capa.some((l) => l[0] === "Bonificação e verba"), "com termo, sem aviso");
  eq(nomeDaPlanilha(dados, "epoca"), "Pre-pedido_epoca_44274_COLGATE-PALMOLIVE COMERCIAL LTDA.xlsx", "o nome do arquivo, com a base");
  eq(nomeDaPlanilha({ ...dados, fornecedorDoCabecalho: "9-ZETA S/A" }, "epoca"), "Pre-pedido_epoca_44274_ZETA S-A.xlsx", "a barra vira hífen");
}

// ── 2. duas filiais, prazos diferentes, as contas da folha ──
{
  const { folhaDoPrePedido } = await import("@/lib/impressaoDoPrePedido.ts");
  const dados = {
    ...base,
    prazos: [{ codFilial: "7", codPlPag: 156, descricao: "028 dias" }, { codFilial: "12", codPlPag: 91, descricao: "028/035 dias" }],
    itens: [linha(1, "7", 1, 100, 7.219839, { qtUnitCx: 24 }), linha(2, "7", 2, 300, 2, { qtUnitCx: null }), linha(3, "12", 1, 48, 11, { qtUnitCx: 24, prFinal: 11.01 })],
  };
  const termos = [termo("7", [negociado(1, 100, 10, 7.219839), negociado(2, 300, 0, 2)]), termo("12", [negociado(1, 48, 12, 10, { vlIpi: 1 })])];
  const livro = await abrir(dados, { motivo: null, termos });
  const itens = livro.Sheets["Itens"];
  const col = (t) => [1, 2, 3].map((n) => celula(itens, t, n)?.v ?? null);
  eq(col("Filial"), ["7", "7", "12"], "a ordem da folha");
  eq(col("Qt unid. cx"), [24, null, 24], "sem caixa no cadastro: vazio, e não 1");
  eq(col("Caixas"), [4.17, null, 2], "caixa que não fecha sai com 2 casas; sem caixa, vazio");
  const f = folhaDoPrePedido(dados, termos);
  const daFolha = f.fornecedores.flatMap((x) => x.filiais.flatMap((b) => b.itens));
  eq(col("Vl. total"), daFolha.map((l) => l.vlTotal), "o Vl. total é o da folha");
  eq(col("Bonificação (R$)"), daFolha.map((l) => l.bonifValor), "a bonificação é a da folha");
  eq(col("Bonificação (%)"), [10, 0, 25], "o % é bonificadas ÷ compradas, mesmo com IPI no preço");
  const capa = XLSX.utils.sheet_to_json(livro.Sheets["Pré-pedido"], { header: 1, defval: null });
  const iTab = capa.findIndex((l) => l[0] === "Filial");
  eq(capa.slice(iTab + 1).map((l) => [l[0], l[3], l[4]]), [["7", "028 dias", 400], ["12", "028/035 dias", 48], ["TOTAL", null, 448]], "uma linha por filial, com o prazo dela");
  ok(perto(capa.at(-1)[5], f.totalFinal.vlTotal), "o TOTAL é a soma do Vl.Total da folha", `${capa.at(-1)[5]} × ${f.totalFinal.vlTotal}`);
  ok(perto(capa.at(-1)[5], col("Vl. total").reduce((a, b) => a + b, 0)), "e fecha com a soma da coluna da aba Itens");
}

// ── 2b. os códigos como estão no cadastro (sp114, 30/12/2026) ──
{
  const itensDe = (casos) => casos.map(([codFab, codBarras], i) => linha(i + 1, "7", i + 1, 10, 1, { codFab, codBarras }));
  const casos = [["04050", 7891035040504], [null, null], ["  ", 0], ["A1", 65118], ["A2", 78910350], ["A3", 17891035040501], ["A4", 178910350405012]];
  const livro = await abrir({ ...base, itens: itensDe(casos) }, { motivo: null, termos: [] });
  const col = (t) => casos.map((_, i) => celula(livro.Sheets["Itens"], t, i + 1)?.v ?? null);
  eq(col("Código de fábrica"), ["04050", null, null, "A1", "A2", "A3", "A4"], "o zero da frente fica; vazio e só espaços saem vazios");
  eq(col("Código de barras"), [7891035040504, null, null, null, 78910350, 17891035040501, null], "só de 8 a 14 dígitos é código de barras; o resto sai vazio");
}

// ── 3. sem termo, cancelado, vários fornecedores, texto que parece fórmula ──
{
  const motivo = "Sem termo gravado: pré-pedido da 9815 ou de antes desta função.";
  const dados = { ...base, posicao: "C", fornecedorDoCabecalho: "<VARIOS>", obs: [],
    itens: [linha(1, "7", 1, 100, 10, { descricao: "=1+1" }), linha(2, "7", 2, 50, 10, { codFornec: 9, fornecedor: "ZETA", descricao: null })] };
  const livro = await abrir(dados, { motivo, termos: [] });
  const itens = livro.Sheets["Itens"];
  for (const t of ["Un. bonificadas", "Bonificação (R$)", "Bonificação (%)", "Verba (R$)", "Verba (%)", "Sell in (%)", "Sell out (%)", "Verba total (%)", "Verba (R$/un)"]) {
    eq(celula(itens, t, 1)?.v ?? null, null, `sem termo, ${t} sai vazia, e não zero nem "—"`);
  }
  eq([celula(itens, "Produto", 1).v, celula(itens, "Produto", 1).f ?? null], ["=1+1", null], "descrição começando com = é texto, não fórmula");
  const capa = XLSX.utils.sheet_to_json(livro.Sheets["Pré-pedido"], { header: 1, defval: null });
  eq(capa.find((l) => l[0] === "Bonificação e verba")?.[1], motivo, "a capa diz por que não há bonificação");
  eq(capa.find((l) => l[0] === "Posição")?.[1], "CANCELADO", "cancelado, em maiúsculas");
  const iTab = capa.findIndex((l) => l[0] === "Filial");
  eq(capa.slice(iTab + 1).map((l) => [l[0], l[4]]), [["7", 150], ["TOTAL", 150]], "dois fornecedores na mesma filial: uma linha só");
  eq(nomeDaPlanilha(dados, "epoca"), "Pre-pedido_epoca_44274_CANCELADO_VARIOS.xlsx", "o nome avisa que está cancelado, sem os sinais proibidos");
}

// ── 4. a API e a tela ──
{
  // API de antes desta coluna (não reiniciada): vazio, e não erro.
  const antiga = linha(1, "7", 1, 10, 1);
  for (const c of ["qtUnitCx", "codFab", "codBarras"]) delete antiga[c];
  const livro = await abrir({ ...base, itens: [antiga] }, { motivo: null, termos: [] });
  eq(["Caixas", "Código de fábrica", "Código de barras"].map((t) => celula(livro.Sheets["Itens"], t, 1)?.v ?? null), [null, null, null], "API sem as colunas novas: vazias");

  const queries = ler("api-new-kpi/Infrastructure/Persistence/Queries/PrePedidoQueries.cs");
  const itens = queries.match(/public const string ImpressaoItens = """([\s\S]*?)"""/)?.[1] ?? "";
  ok(/\bpr\.qtunitcx\s+AS QtUnitCx/i.test(itens) && !/NVL\(\s*pr\.qtunitcx/i.test(itens), "a consulta traz a Qt unid. cx, sem trocar vazio por 1");
  ok(/pr\.codfab\s+AS CodFab/i.test(itens) && /pr\.codauxiliar\s+AS CodBarras/i.test(itens), "a consulta traz os dois códigos do fornecedor");
  ok(/public decimal\? QtUnitCx/.test(ler("api-new-kpi/Domain/Entities/ImpressaoDoPrePedido.cs")), "a entidade tem QtUnitCx, que pode ser nula");
  ok(/decimal PrFinal,\s*decimal\? QtUnitCx,\s*string\? CodFab,\s*decimal\? CodBarras\)/.test(ler("api-new-kpi/Application/Features/SimuladorPreco/Dtos/PrePedidoDtos.cs")), "o DTO também");
  ok(/i\.PrFinal,\s*i\.QtUnitCx,\s*i\.CodFab\?\.Trim\(\),\s*i\.CodBarras\)/.test(ler("api-new-kpi/Application/Features/SimuladorPreco/PrePedidoService.cs")), "o serviço passa o campo");

  const fonte = ler("client-new-kpi/lib/exportarPrePedido.ts");
  ok(/from "@\/lib\/excel"/.test(fonte) && !/exceljs|"xlsx"/.test(fonte), "usa o excel.ts do DRE, sem chamar a biblioteca direto");
  ok(!/margem|prVenda|precoVenda/i.test(fonte.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, "")), "nada de margem nem preço de venda: o arquivo pode ir ao fornecedor");
  const hook = ler("client-new-kpi/hooks/useExportarPlanilhaDoPrePedido.ts");
  ok(/gcTime: 0/.test(hook) && !/useQuery\b/.test(hook), "os dados não ficam em cache");
  ok(!/localStorage|sessionStorage|indexedDB/.test(hook + fonte), "nada guardado no navegador");
  ok(/Não foi possível ler a bonificação e a verba/.test(hook), "falha no termo: avisa, e não gera o arquivo");
  const menu = ler("client-new-kpi/components/simulador-preco/MenuImprimirPrePedido.tsx");
  ok(/Planilha Excel/.test(menu) && /Gerando o arquivo…/.test(menu) && /role="alert"/.test(menu), "o menu tem o item, o andamento e o erro");
}
fim();
