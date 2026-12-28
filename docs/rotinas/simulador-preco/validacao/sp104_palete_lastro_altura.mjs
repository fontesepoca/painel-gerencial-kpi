/**
 * sp104: o palete na grade (Gabriel, 28/12/2026: "Quero que traga na grade"): caixas por palete, lastro e altura,
 * da PCPRODFILIAL (QTTOTPAL, LASTROPAL, ALTURAPAL), só leitura, na Compra, entre a Qt unid. cx e a Qtd. negociada.
 * São os mesmos "Palet", "Las" e "Alt" do Relatório Pré-Compra e da 9815. Mudam por filial: a linha Total fica vazia.
 * Lê o SQL, o C# e a tela como texto. Sem banco.
 *
 *   node --experimental-strip-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/simulador-preco/validacao/sp104_palete_lastro_altura.mjs
 */
import { readFileSync } from "node:fs";

const ler = (c) => readFileSync(c, "utf8").replace(/\r\n/g, "\n");
const queries = ler("api-new-kpi/Infrastructure/Persistence/Queries/SimuladorPrecoQueries.cs");
const doPapel = ler("api-new-kpi/Infrastructure/Persistence/Queries/RelatorioPreCompraQueries.cs");
const servico = ler("api-new-kpi/Application/Features/SimuladorPreco/SimuladorPrecoService.cs");
const entidade = ler("api-new-kpi/Domain/Entities/ProdutoSimulado.cs");
const dtos = ler("api-new-kpi/Application/Features/SimuladorPreco/Dtos/SimuladorPrecoDtos.cs");
const tipos = ler("client-new-kpi/types/simulador-preco.ts");
const lib = ler("client-new-kpi/lib/simuladorPreco.ts");
const tabela = ler("client-new-kpi/components/simulador-preco/TabelaSimulador.tsx");
const css = ler("client-new-kpi/app/globals.css");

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

const CAMPOS = [["QTTOTPAL", "QtTotPal", "qtTotPal"], ["LASTROPAL", "LastroPal", "lastroPal"], ["ALTURAPAL", "AlturaPal", "alturaPal"]];

// ── 1. O SQL: pela PCPRODFILIAL que a consulta já junta, sem mexer na v3 nem nas ocorrências ──
const constantes = Object.fromEntries([...queries.matchAll(/const string (\w+) = \$*"""([\s\S]*?)"""/g)].map((m) => [m[1], m[2].replace(/\s+/g, " ")]));
const paginada = constantes.ConsultaPaginada ?? "";
for (const [coluna] of CAMPOS) {
  ok(new RegExp(`PF2\\.${coluna} AS ${coluna}`).test(paginada), `${coluna}, da PCPRODFILIAL da filial da linha`);
  ok(paginada.indexOf(coluna) > 0 && paginada.indexOf(coluna) < paginada.indexOf("ROW_NUMBER()"), `${coluna} fora do ROW_NUMBER: a ocorrência das linhas não muda`);
  ok(new RegExp(`PF\\.${coluna}\\s+AS ${coluna}`).test(doPapel), `${coluna}: a mesma fonte do papel, sem NVL nos dois`);
}
eq((paginada.match(/PCPRODFILIAL PF2/g) ?? []).length, 1, "nenhuma junção nova");
ok(!/QTTOTPAL|LASTROPAL|ALTURAPAL/.test(constantes.Consulta ?? "QTTOTPAL"), "a Consulta (a v3 conferida pela sp5) não muda");

// ── 2. O C# e os tipos: podem faltar no cadastro ──
const daLinha = tipos.slice(tipos.indexOf("export interface ProdutoSimulado {"), tipos.indexOf("\n}", tipos.indexOf("export interface ProdutoSimulado {")));
for (const [, csharp, json] of CAMPOS) {
  ok(new RegExp(`public decimal\\? ${csharp} \\{ get; init; \\}`).test(entidade), `a entidade tem ${csharp}, que pode faltar`);
  ok(daLinha.includes(`${json}: number | null;`), `o tipo da linha tem ${json}`);
  ok(lib.includes(`${json}: null,`), `produto novo: ${json} vazio`);
}
ok(/decimal QtUnitCx,\n(?:\s+\/\/[^\n]*\n)+\s+decimal\? QtTotPal,\n\s+decimal\? LastroPal,\n\s+decimal\? AlturaPal,/.test(dtos), "o DTO da linha, depois do QtUnitCx");
ok(/p\.QtUnitCx, p\.QtTotPal, p\.LastroPal, p\.AlturaPal,/.test(servico), "o serviço passa na ordem do DTO");

// ── 3. As colunas: na Compra, entre a Qt unid. cx e a Qtd. negociada ──
const { COLUNAS_DA_GRADE, GRUPOS_DA_GRADE } = await import("@/lib/colunasDaGrade");
const { GRUPOS_RECOLHIVEIS } = await import("@/lib/gruposRecolhiveis");
eq(COLUNAS_DA_GRADE.filter((c) => c.posicao >= 24 && c.posicao <= 28).map((c) => [c.id, c.rotulo, c.grupo]),
  [["qtUnitCx", "Qt unid. cx", "compra"], ["qtTotPal", "Cx por palete", "compra"], ["lastroPal", "Lastro", "compra"], ["alturaPal", "Altura", "compra"], ["qtdNegociada", "Qtd. negociada", "compra"]],
  "posições 24 a 28");
eq(GRUPOS_RECOLHIVEIS.find((g) => g.id === "compra"), { id: "compra", primeira: 20, colunas: 14, fica: "primeira" }, "encolhida, a Compra continua só com o custo de compra");
const cabecalho = tabela.slice(tabela.indexOf('<th className="celula-descricao largura-codigo-e-produto'), tabela.indexOf("<CabecalhoReforma />"));
const ordem = ["Qt unid.\n", "Cx por\n", "Lastro\n", "Altura\n", "Qtd.\n              <br />\n              negociada"].map((t) => cabecalho.indexOf(t));
ok(ordem.every((p, i) => p > (ordem[i - 1] ?? 0)), "no cabeçalho, na mesma ordem", JSON.stringify(ordem));
for (const [coluna] of CAMPOS) ok(new RegExp(`title="[^"]*filial \\(PCPRODFILIAL\\.${coluna}\\)`).test(cabecalho), `a dica diz de onde vem o ${coluna}, e que é da filial`);
ok(/\(\["qtTotPal", "lastroPal", "alturaPal"\] as const\)\.map\([\s\S]{0,260}quantidade\(p\[campo\] \?\? null\) \|\| "—"/.test(tabela), 'as três células, na ordem do cabeçalho; sem cadastro, "—"');
const celulas = tabela.indexOf('(["qtTotPal", "lastroPal", "alturaPal"] as const)');
ok(celulas > tabela.indexOf("quantidade(p.qtUnitCx ?? null)") && celulas < tabela.indexOf('"qtdComprada", "qtdBonificada", "verbaPct", "baseVerba", "verbaFixa"'), "as células entre a Qt unid. cx e a Qtd. negociada");
ok(!/data-campo="(qtTotPal|lastroPal|alturaPal)"/.test(tabela), "só leitura: fora do Tab e das setas");

// ── 4. As faixas de cor do globals.css andaram junto ──
for (const id of ["entrada", "custo", "saida"]) {
  const g = GRUPOS_DA_GRADE.find((x) => x.id === id);
  eq(css.split(`:nth-child(n + ${g.primeira}):nth-child(-n + ${g.ultima})`).length - 1, 4, `${id}: a faixa ${g.primeira}–${g.ultima}, no cabeçalho e no corpo, nos dois temas`);
}

console.log(`sp104: ${conferencias} conferências, ${falhas} falha(s).`);
if (falhas > 0) process.exit(1);
