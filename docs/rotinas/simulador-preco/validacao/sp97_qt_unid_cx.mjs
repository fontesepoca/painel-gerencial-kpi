/**
 * sp97: a "Qt unid. cx" na grade (Gabriel, 23/12/2026): as unidades por caixa do cadastro
 * (PCPRODUT.QTUNITCX), no grupo Compra (só leitura; de 28 a 30/12/2026 dava para trocá-la na tela: sp105), antes da Qtd. negociada — que é digitada em
 * unidades. É o mesmo número do "Cx" do Relatório Pré-Compra. Lê o SQL, o C# e a tela como texto. Sem banco.
 *
 *   node --experimental-strip-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/simulador-preco/validacao/sp97_qt_unid_cx.mjs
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

// ── 1. O SQL: só na consulta paginada, pela PCPRODUT que ela já junta ──
const constantes = Object.fromEntries([...queries.matchAll(/const string (\w+) = \$*"""([\s\S]*?)"""/g)].map((m) => [m[1], m[2].replace(/\s+/g, " ")]));
const paginada = constantes.ConsultaPaginada ?? "";
ok(/NVL\(PP\.QTUNITCX, ?1\) AS QTUNITCX/.test(paginada), "NVL(PP.QTUNITCX, 1), do cadastro do produto");
ok(!/QTUNITCX/.test(constantes.Consulta ?? "QTUNITCX"), "a Consulta (a v3 conferida pela sp5) não muda");
eq((paginada.match(/PCPRODUT /g) ?? []).length, 1, "nenhuma junção nova: a PCPRODUT continua uma vez só");
ok(paginada.indexOf("QTUNITCX") < paginada.indexOf("ROW_NUMBER()"), "fora do ROW_NUMBER: a ocorrência das linhas não muda");
ok(/NVL\(P\.QTUNITCX, 1\)/.test(doPapel), "a mesma regra do papel (vazio = 1, como a 9815): grade e papel iguais");

// ── 2. O C# e os tipos ──
ok(/public decimal QtUnitCx \{ get; init; \}/.test(entidade), "a entidade tem QtUnitCx");
ok(/int EntradasCustoMedio,\n[^\n]*\n\s+decimal QtUnitCx,/.test(dtos), "o DTO da linha tem QtUnitCx, depois do custo médio");
ok(/p\.EntradasCustoMedio,\s+p\.QtUnitCx,/.test(servico), "o serviço passa o QtUnitCx, na ordem do DTO");
const daLinha = tipos.slice(tipos.indexOf("export interface ProdutoSimulado {"), tipos.indexOf("\n}", tipos.indexOf("export interface ProdutoSimulado {")));
ok(/qtUnitCx: number \| null;/.test(daLinha), "o tipo da linha tem qtUnitCx");
ok(/qtUnitCx: null,/.test(lib), "produto novo (fora do cadastro): vazio");

// ── 3. A coluna: antes da Qtd. negociada ──
const { COLUNAS_DA_GRADE, GRUPOS_DA_GRADE } = await import("@/lib/colunasDaGrade");
const da = (id) => COLUNAS_DA_GRADE.find((c) => c.id === id);
eq([da("qtUnitCx")?.rotulo, da("qtUnitCx")?.grupo, da("qtUnitCx")?.posicao], ["Qt unid. cx", "compra", 24], "Qt unid. cx, na Compra, posição 24");
eq([da("stEntrada")?.posicao, da("qtdNegociada")?.posicao], [23, 31], "depois do ST entrada; entre ela e a Qtd. negociada, o palete (sp104), as Caixas (sp105), as Camadas e os Paletes negociados (sp109)");
const cabecalho = tabela.slice(tabela.indexOf('<th className="celula-descricao largura-codigo-e-produto'));
const [st, cx, neg] = ["ST entrada\n", "Qt unid.\n", "Qtd.\n              <br />\n              negociada"].map((t) => cabecalho.indexOf(t));
ok(st > 0 && cx > st && neg > cx, "no cabeçalho, na mesma ordem", JSON.stringify([st, cx, neg]));
ok(/title="Unidades por caixa[^"]*PCPRODUT\.QTUNITCX[^"]*"/.test(cabecalho) && !/só nesta tela/.test(cabecalho), "a dica diz de onde vem, e não fala em trocar");
const celula = tabela.indexOf('{novo ? "—" : quantidade(caixa)}');
ok(celula > tabela.indexOf("formatarValor4(compra.stEntrada)") && celula < tabela.indexOf("<CelulaDaQuantidade"),
  "a célula entre o ST entrada e a Qtd. negociada");
ok(!/data-campo="qtUnitCx"/.test(tabela), "fora do Tab e das setas");

// ── 4. As faixas de cor do globals.css andaram junto (Entrada, Custo e Saída) ──
for (const id of ["entrada", "custo", "saida"]) {
  const g = GRUPOS_DA_GRADE.find((x) => x.id === id);
  const regras = css.split(`:nth-child(n + ${g.primeira}):nth-child(-n + ${g.ultima})`).length - 1;
  eq(regras, 4, `${id}: a faixa ${g.primeira}–${g.ultima} no cabeçalho e no corpo, nos dois temas`);
}
eq((css.match(/\.tabela-simulador [^{]*:nth-child\(n \+ \d+\)/g) ?? []).length, 12, "nenhuma faixa velha sobrando");

console.log(`sp97: ${conferencias} conferências, ${falhas} falha(s).`);
if (falhas > 0) process.exit(1);
