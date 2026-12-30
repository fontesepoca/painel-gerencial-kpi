/**
 * sp82: o custo médio na grade (spec 2026-12-18-simulador-custo-medio-design; Gabriel, 18/12/2026).
 * Uma coluna "Custo médio" ao lado do custo de compra, com a fonte numa flag: Winthor (PCEST.CUSTOFIN,
 * a da 9815) ou a média ponderada das 3 últimas entradas de compra (PCMOV.CUSTOULTENTFIN, sp81).
 * Lê o SQL e o C# como texto e roda as funções da tela. Sem banco.
 *
 *   node --experimental-strip-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/simulador-preco/validacao/sp82_custo_medio.mjs
 */
import { readFileSync } from "node:fs";

const ler = (c) => readFileSync(c, "utf8");
const queries = ler("api-new-kpi/Infrastructure/Persistence/Queries/SimuladorPrecoQueries.cs");
const repositorio = ler("api-new-kpi/Infrastructure/Persistence/Repositories/SimuladorPrecoRepository.cs");
const interfaceRepo = ler("api-new-kpi/Domain/Interfaces/ISimuladorPrecoRepository.cs");
const servico = ler("api-new-kpi/Application/Features/SimuladorPreco/SimuladorPrecoService.cs");
const controller = ler("api-new-kpi/Controllers/SimuladorPrecoController.cs");
const entidade = ler("api-new-kpi/Domain/Entities/ProdutoSimulado.cs");
const dtos = ler("api-new-kpi/Application/Features/SimuladorPreco/Dtos/SimuladorPrecoDtos.cs");
const regras = ler("api-new-kpi/Domain/Entities/RegrasDaBase.cs");
const appsettings = JSON.parse(ler("api-new-kpi/appsettings.json"));
const tipos = ler("client-new-kpi/types/simulador-preco.ts");
const tabela = ler("client-new-kpi/components/simulador-preco/TabelaSimulador.tsx");
const filtros = ler("client-new-kpi/components/simulador-preco/FiltrosSimulador.tsx");
const pagina = ler("client-new-kpi/app/simulador-preco/page.tsx");
const divergencias = ler("docs/rotinas/simulador-preco/DIVERGENCIAS.md");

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

// ── 1. O SQL ────────────────────────────────────────────────────────────────
const constantes = Object.fromEntries(
  [...queries.matchAll(/const string (\w+) = \$*"""([\s\S]*?)"""/g)].map((m) => [m[1], m[2]]),
);
const p = (constantes.ConsultaPaginada ?? "").replace(/\s+/g, " ");

ok(/CASE WHEN ES\.CODPROD IS NULL THEN NULL ELSE NVL\(ES\.CUSTOFIN,0\) END AS CUSTOMEDIOWINTHOR/.test(p),
  "Winthor: NVL(PCEST.CUSTOFIN,0) da filial da linha, nulo sem linha na PCEST");
ok(/FROM PCMOV M/.test(p), "as 3 entradas vêm do PCMOV");
ok(/:tresEntradas = 'S'/.test(p), "o PCMOV só é lido quando a flag pede (:tresEntradas = 'S')");
ok(/M\.CODPROD = G\.CODPROD AND M\.CODFILIAL = G\.CODFILIAL/.test(p), "na filial da linha, pelo produto e pela filial");
ok(/M\.CODOPER = 'E'/.test(p) && !/CODOPER IN/.test(p), "só entrada de compra (CODOPER = 'E'): nada de ED, ET");
ok(/M\.DTCANCEL IS NULL/.test(p), "nota não cancelada");
ok(/ORDER BY M\.DTMOV DESC, M\.NUMTRANSENT DESC FETCH FIRST 3 ROWS ONLY/.test(p),
  "as 3 mais recentes, desempatadas pela transação (como a sp81)");
// A divisão dá dízima de até 38 dígitos, e o decimal do .NET guarda ~28: sem ROUND o ODP.NET estoura ao
// ler a linha ("erro ao processar" com a flag das 3 entradas; Gabriel, 18/12/2026). 6 casas = as do CUSTOULTENTFIN.
ok(/ROUND\(SUM\(U\.QT \* U\.CUSTOULTENTFIN\) \/ NULLIF\(SUM\(CASE WHEN U\.CUSTOULTENTFIN IS NOT NULL THEN U\.QT END\),0\), 6\) AS CUSTOMEDIOTRESENTRADAS/.test(p),
  "a média sai arredondada em 6 casas: sem dízima maior que o decimal do .NET");
ok(/SUM\(U\.QT \* U\.CUSTOULTENTFIN\) \/ NULLIF\(SUM\(CASE WHEN U\.CUSTOULTENTFIN IS NOT NULL THEN U\.QT END\),0\)/.test(p),
  "média ponderada pela quantidade, do CUSTOULTENTFIN (o custo de cada nota, sp81 bloco 6)");
ok(!/M\.CUSTOFIN\b/.test(p), "o PCMOV.CUSTOFIN NÃO entra: é o médio de depois da entrada (média de médias)");
ok(/COUNT\(U\.CUSTOULTENTFIN\) AS ENTRADASCUSTOMEDIO/.test(p), "conta quantas entradas entraram na média");
ok(p.indexOf("FROM PCMOV") > p.indexOf(") G OUTER APPLY"), "o PCMOV fica POR FORA do G: só as linhas da página");
ok(/CM\.CUSTOMEDIOTRESENTRADAS AS CUSTOMEDIOTRESENTRADAS/.test(p) && /CM\.ENTRADASCUSTOMEDIO AS ENTRADASCUSTOMEDIO/.test(p),
  "as duas colunas saem no SELECT de fora");

// ── 2. O C# ─────────────────────────────────────────────────────────────────
ok(/parametros\.Add\("tresEntradas", tresEntradas \? "S" : "N", DbType\.String\)/.test(repositorio),
  "o bind :tresEntradas é texto 'S'/'N'");
ok(repositorio.indexOf('parametros.Add("tresEntradas"') > repositorio.indexOf('parametros.Add("codigos"')
  && repositorio.indexOf('parametros.Add("tresEntradas"') < repositorio.indexOf('parametros.Add("primeiro"'),
  "o bind entra entre :codigos e :primeiro, a ordem do texto");
ok(/bool tresEntradas/.test(interfaceRepo), "a interface recebe a flag");
ok(/tresEntradas: false/.test(servico), "o Relatório Pré-Compra não lê o PCMOV (o C.Méd.F do papel é o CUSTOFIN)");
for (const campo of ["CustoMedioWinthor", "CustoMedioTresEntradas", "EntradasCustoMedio"]) {
  ok(new RegExp(`public \\S+ ${campo} \\{ get; init; \\}`).test(entidade), `a entidade tem ${campo}`);
  ok(new RegExp(`\\b${campo},?\\s*[\\n)]`).test(dtos), `o DTO da linha tem ${campo}`);
}
ok(/string\? CustoMedio = null\)/.test(dtos), "o filtro e a resposta têm CustoMedio (nulo = padrão da base)");
ok(/public string CustoMedioPadrao \{ get; set; \} = "WINTHOR";/.test(regras), "RegrasDaBase.CustoMedioPadrao, WINTHOR por padrão");
ok(/CustoMedioPadrao/.test(regras.slice(regras.indexOf("public void Validar"))), "Validar recusa um padrão fora da lista");
for (const [id, base] of Object.entries(appsettings.Bases ?? {})) {
  eq(base?.Regras?.CustoMedioPadrao, "WINTHOR", `appsettings: Bases.${id}.Regras.CustoMedioPadrao = WINTHOR`);
}
ok(/var custoMedio = filtro\.CustoMedio \?\? _baseAtual\.Base\.Regras\.CustoMedioPadrao/.test(controller),
  "nulo no pedido = o padrão da base da sessão");
ok(/CustoMedio = custoMedio/.test(controller), "a resposta diz qual fonte a consulta usou");
ok(/"WINTHOR"/.test(servico) && /"TRES_ENTRADAS"/.test(servico), "o serviço só aceita WINTHOR e TRES_ENTRADAS");

// ── 3. A tela ───────────────────────────────────────────────────────────────
const cm = await import("@/lib/custoMedio");
const linha = { custoMedioWinthor: 8.070931, custoMedioTresEntradas: 8.21602, entradasCustoMedio: 3 };
eq(cm.custoMedioDaLinha(linha, "WINTHOR"), 8.070931, "Winthor: o CUSTOFIN");
eq(cm.custoMedioDaLinha(linha, "TRES_ENTRADAS"), 8.21602, "3 entradas: a média do PCMOV");
eq(cm.custoMedioDaLinha({ ...linha, custoMedioTresEntradas: null, entradasCustoMedio: 0 }, "TRES_ENTRADAS"), null,
  "sem entrada de compra: vazio");
eq(cm.custoMedioDaLinha({ custoMedioWinthor: null, custoMedioTresEntradas: null, entradasCustoMedio: 0 }, "WINTHOR"), null,
  "produto novo (sem PCEST): vazio");
eq(cm.tituloDoCustoMedio("WINTHOR"), "C. médio est.", "o título diz a fonte: C. médio est. (o PCEST.CUSTOFIN; Gabriel, 18/12/2026)");
eq(cm.FONTES_DO_CUSTO_MEDIO.find((f) => f.id === "WINTHOR")?.rotulo, "Custo médio do estoque", "a opção da flag se chama Custo médio do estoque");
// Na leitura ampliada, o nome curto (Gabriel, 22/12/2026): o longo não cabia no campo.
eq(cm.rotuloDaFonte("TRES_ENTRADAS", false), "Média das 3 últimas entradas", "leitura normal: o nome inteiro");
eq(cm.rotuloDaFonte("TRES_ENTRADAS", true), "Média ult. 3 ent.", "leitura ampliada: o nome curto");
eq(cm.rotuloDaFonte("WINTHOR", false), "Custo médio do estoque", "leitura normal: o custo do estoque com o nome inteiro");
eq(cm.rotuloDaFonte("WINTHOR", true), "Custo m. est.", "leitura ampliada: o custo do estoque com o nome curto");
ok(!/Winthor/.test(JSON.stringify(cm.FONTES_DO_CUSTO_MEDIO)), "nenhum nome da flag fala em Winthor");
eq(cm.tituloDoCustoMedio("TRES_ENTRADAS"), "C. médio 3 ent.", "o título diz a fonte: 3 entradas");
ok(/1 entrada\b/.test(cm.dicaDoCustoMedio({ ...linha, entradasCustoMedio: 1 }, "TRES_ENTRADAS")), "o hover diz quando foi 1 entrada");
ok(/2 entradas/.test(cm.dicaDoCustoMedio({ ...linha, entradasCustoMedio: 2 }, "TRES_ENTRADAS")), "o hover diz quando foram 2");
ok(/sem entrada de compra/i.test(cm.dicaDoCustoMedio({ ...linha, entradasCustoMedio: 0 }, "TRES_ENTRADAS")), "o hover explica o vazio");
ok(/CUSTOFIN/.test(cm.dicaDoCustoMedio(linha, "WINTHOR")), "o hover do Winthor cita o CUSTOFIN da 9815");
eq(cm.FONTES_DO_CUSTO_MEDIO.map((f) => f.id), ["WINTHOR", "TRES_ENTRADAS"], "as duas opções da flag, Winthor primeiro");

const { COLUNAS_DA_GRADE, GRUPOS_DA_GRADE } = await import("@/lib/colunasDaGrade");
// O custo com ST e o sem ST logo após o custo médio (Gabriel, 30/12/2026; antes, o custo médio vinha depois do com ST).
eq(COLUNAS_DA_GRADE.filter((c) => c.posicao >= 20 && c.posicao <= 23).map((c) => c.id), ["custoMedio", "custoCompra", "custoNet", "stEntrada"],
  "a Compra começa por: custo médio, custo com ST, NET sem ST e ST entrada");
{
  // O título e a célula de cada coluna têm de estar na mesma ordem do catálogo: trocados, o número sai debaixo do nome errado.
  const emOrdem = (trechos) => trechos.map((t) => tabela.indexOf(t)).every((p, i, ps) => p > 0 && (i === 0 || p > ps[i - 1]));
  ok(emOrdem(["{tituloDoCustoMedio(fonteDoCustoMedio)}", "com ST ult. ent.</span>", "NET (sem ST)\n", "ST entrada\n"]), "os títulos, nessa ordem");
  ok(emOrdem(["<CelulaDoCustoMedio produto={p}", "{formatarValor4(compra.custo)}", "aria-label={`Custo NET (sem ST) do produto", "{formatarValor4(compra.stEntrada)}"]), "e as células, na mesma");
  const celula = tabela.slice(tabela.indexOf("function CelulaDoCustoMedio"));
  ok(/<td className=\{cn\(TD_NUM, "col-bloco /.test(celula.slice(0, 500)), "a divisória do grupo passa para o custo médio, a primeira");
  eq((tabela.match(/className=\{cn\(TD, "col-bloco"\)\} style=\{TD_FUNDO_COMPRA\}/g) ?? []).length, 0, "e sai do custo com ST");
  ok(/"Encolher Compra: ficar só com o custo de compra"/.test(tabela), "encolhida, a Compra segue com o custo de compra");
}
eq(GRUPOS_DA_GRADE.find((g) => g.id === "compra"), { id: "compra", titulo: "Compra", primeira: 20, ultima: 39 },
  "a Compra com 11 colunas (10 com o custo médio, 11 com a Qt unid. cx de 23/12/2026)");
ok(/custoMedioDaLinha\(/.test(tabela) && /tituloDoCustoMedio\(/.test(tabela), "a grade usa as funções da lib");
ok(/custoMedio\?: FonteDoCustoMedio \| null/.test(tipos), "o pedido leva a fonte (nula = padrão da base)");
for (const campo of ["custoMedioWinthor", "custoMedioTresEntradas", "entradasCustoMedio"]) {
  ok(new RegExp(`${campo}: number( \\| null)?;`).test(tipos), `o tipo da linha tem ${campo}`);
}
ok(/FONTES_DO_CUSTO_MEDIO\.map/.test(filtros) && /Custo médio/.test(filtros), "a flag fica no formulário");
ok(/custoMedio:/.test(pagina), "a página manda a fonte no pedido");
ok(/3 últimas entradas/.test(divergencias), "DIVERGENCIAS registra a opção que não existe na 9815");
const { CONTAS_DO_GABARITO } = await import("@/lib/gabaritoDoRelatorio");
const contaCm = CONTAS_DO_GABARITO.find((c) => c.nome === "Custo médio");
ok(contaCm !== undefined, "a Tabela gabarito tem a conta \"Custo médio\" em As contas");
ok(/C\.Méd\.F/.test(contaCm?.conta ?? "") && /3 últimas entradas/.test(contaCm?.conta ?? ""),
  "a conta explica as duas origens: o C.Méd.F (Winthor) e a média das 3 últimas entradas");

console.log(falhas === 0
  ? `sp82: ${conferencias} conferências, todas passaram.`
  : `sp82: ${falhas} de ${conferencias} conferências FALHARAM.`);
process.exit(falhas === 0 ? 0 : 1);
