/**
 * sp66: a API do Relatório Pré-Compra (plano 2026-12-15, Task 2). Sem banco e sem rede: lê os .cs.
 *
 *   - o SQL do relatório é só leitura;
 *   - o endpoint confere o acesso e lê a matrícula do token, como a consulta;
 *   - a consulta e o relatório usam a MESMA validação do filtro;
 *   - acima de 1000 produtos o relatório recusa ANTES do SQL dos campos da 9815;
 *   - a ordem dos :binds do SQL é a ordem dos parametros.Add (o ODP.NET liga por posição).
 *
 *   node docs/rotinas/simulador-preco/validacao/sp66_relatorio_api.mjs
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
function ler(caminho) {
  return existsSync(caminho) ? readFileSync(caminho, "utf8").replace(/\r\n/g, "\n") : "";
}

const arqQueries = "api-new-kpi/Infrastructure/Persistence/Queries/RelatorioPreCompraQueries.cs";
const queries = ler(arqQueries);
const servico = ler("api-new-kpi/Application/Features/SimuladorPreco/SimuladorPrecoService.cs");
const controller = ler("api-new-kpi/Controllers/SimuladorPrecoController.cs");
const repositorio = ler("api-new-kpi/Infrastructure/Persistence/Repositories/SimuladorPrecoRepository.cs");
const interfaceRepo = ler("api-new-kpi/Domain/Interfaces/ISimuladorPrecoRepository.cs");
const dtos = ler("api-new-kpi/Application/Features/SimuladorPreco/Dtos/SimuladorPrecoDtos.cs");

// ── 1. Só leitura ──
ok(queries.length > 0, `${arqQueries} existe`);
const semComentarios = queries.replace(/\/\/\/?.*$/gm, "").replace(/--.*$/gm, "");
ok(!/\b(INSERT|UPDATE|DELETE|MERGE|ALTER|CREATE|DROP|TRUNCATE|GRANT)\b/i.test(semComentarios),
  "o SQL do relatório não escreve nem altera nada");
ok(/public const string Extras\b/.test(queries) && /public const string Fornecedores\b/.test(queries),
  "o SQL tem as consultas Extras e Fornecedores");

// ── 2. O endpoint ──
const inicioDoRelatorio = controller.indexOf('[HttpPost("relatorio")]');
ok(inicioDoRelatorio >= 0, 'o controller tem [HttpPost("relatorio")]');
const corpoDoRelatorio = controller.slice(inicioDoRelatorio, controller.indexOf("[Http", inicioDoRelatorio + 10) >>> 0 || undefined);
ok(/PodeAbrir\(\)/.test(corpoDoRelatorio), "o relatório confere o acesso (PodeAbrir)");
ok(/GeradorDeToken\.ClaimMatricula/.test(corpoDoRelatorio), "o relatório lê a matrícula do token");
ok(/GerarRelatorioAsync\(filtro, matricula/.test(corpoDoRelatorio), "o relatório chama GerarRelatorioAsync com a matrícula");
ok(/BaseDto\.De\(_baseAtual\.Base\)/.test(corpoDoRelatorio), "a resposta leva a base da sessão");

// ── 3. A mesma validação ──
ok(/private async Task<Result<FiltroValidado>> ValidarFiltroAsync\(/.test(servico), "a validação do filtro foi extraída");
const usosDaValidacao = servico.match(/await ValidarFiltroAsync\(/g) ?? [];
ok(usosDaValidacao.length === 2, "consulta e relatório usam a mesma validação", `${usosDaValidacao.length} usos`);

// ── 4. O teto, antes do SQL dos campos da 9815 ──
ok(/LimiteDoRelatorio = 1000/.test(servico), "o teto do relatório é 1000 produtos");
const inicioDoGerar = servico.indexOf("GerarRelatorioAsync(");
const gerar = servico.slice(inicioDoGerar);
const posTeto = gerar.indexOf("Mais de {LimiteDoRelatorio} produtos");
const posExtras = gerar.indexOf("ObterExtrasDoRelatorioAsync(");
ok(posTeto >= 0, 'a recusa diz "Mais de {LimiteDoRelatorio} produtos"');
ok(posExtras >= 0 && posTeto < posExtras, "a recusa vem antes do SQL dos campos da 9815");

// ── 5. Interface e contrato ──
ok(/ObterExtrasDoRelatorioAsync\(/.test(interfaceRepo) && /ObterFornecedoresDoRelatorioAsync\(/.test(interfaceRepo),
  "a interface do repositório declara os dois métodos");
ok(/public record RelatorioPreCompraDto\(/.test(dtos), "existe o RelatorioPreCompraDto");
ok(/public record ExtraDaLinhaDto\(/.test(dtos) && /public record FornecedorDoRelatorioDto\(/.test(dtos),
  "existem ExtraDaLinhaDto e FornecedorDoRelatorioDto");

// ── 6. A ordem dos binds ──
function constante(nome) {
  const m = queries.match(new RegExp(`public const string ${nome} = """([\\s\\S]*?)""";`));
  return m ? m[1] : "";
}
function bindsDoSql(sql) {
  return [...sql.replace(/--.*$/gm, "").matchAll(/:([a-zA-Z][a-zA-Z0-9]*)/g)].map((m) => m[1]);
}
function addsDoMetodo(nome) {
  const ini = repositorio.indexOf(`public async Task<IReadOnlyList<`);
  const pos = repositorio.indexOf(`${nome}(`);
  if (ini < 0 || pos < 0) return [];
  const corpo = repositorio.slice(pos, repositorio.indexOf("\n    }\n", pos) >>> 0 || undefined);
  return [...corpo.matchAll(/parametros\.Add\("([a-zA-Z0-9]+)"/g)].map((m) => m[1]);
}
for (const [sqlNome, metodo] of [["Extras", "ObterExtrasDoRelatorioAsync"], ["Fornecedores", "ObterFornecedoresDoRelatorioAsync"]]) {
  const doSql = bindsDoSql(constante(sqlNome));
  const doCs = addsDoMetodo(metodo);
  ok(doSql.length > 0 && JSON.stringify(doSql) === JSON.stringify(doCs),
    `${sqlNome}: :binds na ordem dos parametros.Add`, `SQL ${doSql.join(",")} · C# ${doCs.join(",")}`);
}

// ── 7. Aliases sem aspas (o Dapper deixaria a propriedade no padrão, sem erro) ──
ok(!/AS\s+"/i.test(queries), "nenhum alias entre aspas duplas");

console.log(`sp66: ${conferencias - falhas}/${conferencias} conferências OK`);
process.exit(falhas === 0 ? 0 : 1);
