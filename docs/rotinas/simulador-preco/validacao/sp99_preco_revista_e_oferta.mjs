/**
 * sp99: o "Preço revista" (PCTABPR.PRECOREVISTA) e o "Preço oferta" (PCPRECOPROM.PRECOFIXO) na grade e
 * no papel (Gabriel, 23/12/2026). Só leitura, por filial e região; sem valor, zero.
 *
 * A regra da oferta é a do analista: o MAIOR preço entre as ofertas com TRUNC(SYSDATE) entre o início e
 * o fim, na mesma região e filial. Lê o SQL, o C# e a tela como texto. Sem banco (ver a sp98).
 *
 *   node --experimental-strip-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/simulador-preco/validacao/sp99_preco_revista_e_oferta.mjs
 */
import { readFileSync } from "node:fs";

const ler = (c) => readFileSync(c, "utf8").replace(/\r\n/g, "\n");
const queries = ler("api-new-kpi/Infrastructure/Persistence/Queries/SimuladorPrecoQueries.cs");
const repositorio = ler("api-new-kpi/Infrastructure/Persistence/Repositories/SimuladorPrecoRepository.cs");
const servico = ler("api-new-kpi/Application/Features/SimuladorPreco/SimuladorPrecoService.cs");
const entidade = ler("api-new-kpi/Domain/Entities/ProdutoSimulado.cs");
const dtos = ler("api-new-kpi/Application/Features/SimuladorPreco/Dtos/SimuladorPrecoDtos.cs");
const tipos = ler("client-new-kpi/types/simulador-preco.ts");
const lib = ler("client-new-kpi/lib/simuladorPreco.ts");
const tabela = ler("client-new-kpi/components/simulador-preco/TabelaSimulador.tsx");
const fonteDasCelulas = ler("client-new-kpi/components/simulador-preco/relatorio/celulasDoPapel.ts");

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

// ── 1. O SQL: por fora da Consulta, só nas linhas da página ──
const constantes = Object.fromEntries([...queries.matchAll(/const string (\w+) = \$*"""([\s\S]*?)"""/g)].map((m) => [m[1], m[2].replace(/\s+/g, " ")]));
const paginada = constantes.ConsultaPaginada ?? "";
ok(!/PRECOREVISTA|PCPRECOPROM/.test(constantes.Consulta ?? "PCPRECOPROM"), "a Consulta (a v3 conferida pela sp5) não muda");
ok(/NVL\(TP2\.PRECOREVISTA, ?0\) AS PRECOREVISTA/.test(paginada), "sem preço revista: zero (NVL)");
ok(/NVL\(OFE\.PRECOOFERTA, ?0\) AS PRECOOFERTA/.test(paginada), "sem oferta: zero (NVL)");
const revista = paginada.match(/OUTER APPLY \(SELECT MAX\(TP\.NUMREGIAO\)[\s\S]*?\) TP2/)?.[0] ?? "";
ok(/ROUND\(MAX\(TP\.PRECOREVISTA\), 6\) AS PRECOREVISTA FROM PCTABPR TP WHERE TP\.CODPROD = G\.CODPROD/.test(revista), "o PRECOREVISTA da PCTABPR do produto");
ok(/INSTR\(:paresPreco, ',' \|\| G\.CODFILIAL \|\| ':' \|\| TO_CHAR\(TP\.NUMREGIAO\) \|\| ','\) > 0/.test(revista), "na região escolhida para a filial da linha");
const oferta = paginada.match(/OUTER APPLY \(SELECT ROUND\(MAX\(O\.PRECOFIXO\)[\s\S]*?\) OFE/)?.[0] ?? "";
ok(/ROUND\(MAX\(O\.PRECOFIXO\), 6\) AS PRECOOFERTA FROM PCPRECOPROM O/.test(oferta), "o MAIOR PRECOFIXO, com ROUND (dízima estoura o decimal do .NET)");
ok(/O\.CODPROD = G\.CODPROD AND O\.NUMREGIAO = TP2\.NUMREGIAO AND O\.CODFILIAL = G\.CODFILIAL/.test(oferta), "do produto, da região e da filial da linha (usa o índice CODPROD + NUMREGIAO)");
ok(/TRUNC\(SYSDATE\) BETWEEN O\.DTINICIOVIGENCIA AND O\.DTFIMVIGENCIA/.test(oferta), "valendo hoje, com TRUNC: o último dia da oferta conta");
ok(!/GROUP BY/.test(revista + oferta), "sem GROUP BY: sempre UMA linha, a grade nunca repete o produto");
ok(paginada.indexOf(") G ") > 0 && paginada.indexOf("PCPRECOPROM") > paginada.indexOf(") G "), "por fora do G: só as linhas da página leem a PCPRECOPROM");
ok(/parametros\.Add\("tresEntradas"[\s\S]*?parametros\.Add\("paresPreco", ParesFilialRegiao\.Pares\(pares\), DbType\.String\);[\s\S]*?parametros\.Add\("primeiro"/.test(repositorio),
  "o bind :paresPreco entre :tresEntradas e :primeiro");

// ── 2. O C# e os tipos ──
for (const campo of ["PrecoRevista", "PrecoOferta"]) ok(new RegExp(`public decimal ${campo} \\{ get; init; \\}`).test(entidade), `a entidade tem ${campo}`);
ok(/decimal PrecoRevista,[\s\S]{0,200}decimal PrecoOferta,/.test(dtos), "o DTO da linha tem os dois, seguidos");
ok(/p\.QtUnitCx,[^\n]*\s+p\.PrecoRevista, p\.PrecoOferta[,)]/.test(servico), "o serviço passa os dois, na ordem do DTO");
const daLinha = tipos.slice(tipos.indexOf("export interface ProdutoSimulado {"), tipos.indexOf("\n}", tipos.indexOf("export interface ProdutoSimulado {")));
for (const campo of ["precoRevista", "precoOferta"]) {
  ok(daLinha.includes(`${campo}: number | null;`), `o tipo da linha tem ${campo}`);
  ok(lib.includes(`${campo}: null,`), `produto novo (fora do cadastro): ${campo} vazio`);
}

// ── 3. A grade: no fim do grupo Preço, ao lado do preço simulado ──
const { COLUNAS_DA_GRADE } = await import("@/lib/colunasDaGrade");
const { GRUPOS_RECOLHIVEIS } = await import("@/lib/gruposRecolhiveis");
eq(COLUNAS_DA_GRADE.filter((c) => c.grupo === "preco").map((c) => [c.id, c.rotulo, c.posicao]),
  [["st", "ST", 65], ["precoAntes", "Preço antes reforma", 66], ["precoOferta", "Preço oferta", 67], ["precoRevista", "Preço revista", 68], ["precoSugerido", "Preço sugerido sistema", 69]], "as cinco colunas do grupo Preço (o sugerido por último, desde 29/12/2026)");
eq(GRUPOS_RECOLHIVEIS.find((g) => g.id === "preco")?.fica, "ultima", "o grupo Preço encolhido fica com o Preço sugerido sistema, a última (Gabriel, 29/12/2026)");
const cabecalho = tabela.slice(tabela.indexOf('<th className="celula-descricao largura-codigo-e-produto'), tabela.indexOf("</thead>"));
const titulos = ["Preço antes\n", "Preço\n              <br />\n              oferta", "Preço\n              <br />\n              revista"].map((t) => cabecalho.indexOf(t));
ok(titulos[0] > 0 && titulos[1] > titulos[0] && titulos[2] > titulos[1], "no cabeçalho, na mesma ordem", JSON.stringify(titulos));
ok(/title="[^"]*maior preço[^"]*"/i.test(cabecalho), "a dica diz que, com mais de uma oferta, vale o maior preço");
// A mesma filial pode ter oferta em outra região (sp100, 28/12/2026: a F12 tem mais de 12 mil, nenhuma na região 1)
ok(/title="[^"]*Zero: sem oferta nessa região\."/.test(cabecalho), "a dica diz que o zero é da região, não da filial inteira");
const { default: fsGabarito } = await import("node:fs");
ok(/"Preço oferta", "[^\n]*quando não há oferta nessa região\."/.test(fsGabarito.readFileSync("client-new-kpi/lib/gabaritoDoRelatorio.ts", "utf8")), "o gabarito do papel diz o mesmo");
const celulas = [tabela.indexOf("<CelulasReforma reforma={reforma} />"), tabela.indexOf("numero(prFinal)"), tabela.indexOf("numero(p.precoOferta ?? null)"), tabela.indexOf("numero(p.precoRevista ?? null)")];
ok(celulas.every((c, i) => c > 0 && (i === 0 || c > celulas[i - 1])), "as células, na mesma ordem, depois da Reforma", JSON.stringify(celulas));
ok(/\{vazias\(9\)\}\s*\{vazias\(5, TD_FUNDO_PRECO\)\}/.test(tabela), "na linha TOTAL, depois das 9 da Reforma, as 5 do Preço vazias: preço não se soma");
ok(!/data-campo="preco(Revista|Oferta)"/.test(tabela), "só leitura: fora do Tab e das setas");

// ── 4. O papel: uma coluna ao lado de PV e MC, com 2 casas, como o PV ──
const { COLUNAS_DO_PAPEL } = await import("@/components/simulador-preco/relatorio/formatoDoPapel");
const naRevista = COLUNAS_DO_PAPEL.findIndex((c) => c.id === "revista");
ok(COLUNAS_DO_PAPEL.slice(naRevista - 1, naRevista + 2).map((c) => c.cima).join() === "PV,P.Revista,Fut", "linha 1: PV, P.Revista, Fut");
ok(COLUNAS_DO_PAPEL.slice(naRevista - 1, naRevista + 2).map((c) => c.baixo).join() === "MC,P.Oferta,Fin", "linha 2: MC, P.Oferta, Fin");
ok(/revista: par\(num\(p\.precoRevista, 2\), num\(p\.precoOferta, 2\)\)/.test(fonteDasCelulas), "os dois saem do mesmo campo da grade; zero vira traço");

// ── 5. A prova no banco (sp100) usa o MESMO trecho da API, com os pares escritos no lugar do bind ──
const prova = (await import("node:fs")).readFileSync("docs/rotinas/simulador-preco/validacao/sp100_prova_da_oferta.sql", "utf8").replace(/\s+/g, " ");
ok(revista.length > 0 && prova.includes(revista.replace(":paresPreco", "',7:1,24:85,27:44,'")), "sp100: a busca da região e do preço revista é a da API");
ok(oferta.length > 0 && prova.includes(oferta), "sp100: a busca da oferta é a da API");

console.log(`sp99: ${conferencias} conferências, ${falhas} falha(s).`);
if (falhas > 0) process.exit(1);
