/**
 * sp88: a API do resumo do fornecedor (plano 2026-12-18-simulador-resumo-do-fornecedor, Tasks 1 e 2).
 * Sem banco e sem rede: lê os .cs.
 *
 *   A — o SQL: só leitura, binds na ordem do plano, sem TO_NUMBER na filial, as contas da 9815
 *       copiadas (DPK do mês anterior, faturamento com CKT nos meses de estoque), o mês relativo.
 *   B — o repositório liga os binds na mesma ordem; o serviço só lê o resumo quando há linhas, um
 *       por fornecedor impresso; o DTO do relatório leva os resumos.
 *
 *   node docs/rotinas/simulador-preco/validacao/sp88_resumo_api.mjs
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
function ler(caminho) {
  return existsSync(caminho) ? readFileSync(caminho, "utf8").replace(/\r\n/g, "\n") : "";
}

const arqQueries = "api-new-kpi/Infrastructure/Persistence/Queries/ResumoDoFornecedorQueries.cs";
const queries = ler(arqQueries);

/** O texto de uma `public const string Nome = """ … """;`, sem os comentários SQL. */
function constante(nome) {
  const inicio = queries.indexOf(`public const string ${nome} = """`);
  if (inicio < 0) return "";
  const corpo = queries.indexOf('"""', inicio) + 3;
  const fim = queries.indexOf('"""', corpo);
  return queries.slice(corpo, fim).replace(/--.*$/gm, "");
}
const binds = (sql) => [...sql.matchAll(/:([A-Za-z][A-Za-z0-9]*)/g)].map((m) => m[1]);
const compacto = (sql) => sql.replace(/\s+/g, "");

// ── A. O SQL ──
ok(queries.length > 0, `${arqQueries} existe`);
const ORDEM = {
  Faturamento: ["fornecedorPrazo", "filiais", "fornecedor"],
  Estoque: ["pares", "filiais", "fornecedor"],
  Impostos: ["filiaisFat", "fornecedorFat", "filiaisDev", "fornecedorDev"],
  Giro: ["filiaisEst", "fornecedorEst", "filiaisVenda", "fornecedorVenda"],
};
for (const [nome, ordem] of Object.entries(ORDEM)) {
  const sql = constante(nome);
  ok(sql.length > 0, `a consulta ${nome} existe`);
  if (!sql) continue;
  eq(binds(sql), ordem, `${nome}: os binds na ordem do plano, sem repetir`);
  ok(!/\b(INSERT|UPDATE|DELETE|MERGE|ALTER|CREATE|DROP|TRUNCATE|GRANT)\b/i.test(sql), `${nome}: só leitura`);
  const semOrderBy = sql.replace(/ORDER BY[\s\S]*?(?=\)|$)/gi, "");
  ok(!/TO_NUMBER\s*\(\s*[A-Za-z_.]*CODFILIAL/i.test(semOrderBy), `${nome}: sem TO_NUMBER na filial fora do ORDER BY`);
}

const fat = compacto(constante("Faturamento"));
ok(/peso_atual\*DPK_ANT1/i.test(fat), "Faturamento: o %CKT do mês atual usa o DPK do mês anterior (como a 9815)");
ok(/vl_Pr_Venda\/\(\(vlvendmes1\+vlvendmes2\+vlvendmes3\)\/3\)/i.test(fat),
  "Faturamento: Meses R$ divide pelo faturamento COM CKT (as colunas da tabela, como a 9815)");
ok(/FNC_PRAZO_PG_FORNEC\(:fornecedorPrazo\)/i.test(fat), "Faturamento: o prazo do estoque máximo pela função");
// Revisão final (18/12): coluna do data mart sem escala definida estoura o decimal do .NET (28 dígitos)
// e derruba o relatório inteiro. Toda coluna lida direto do data mart sai com ROUND(…, 4).
{
  const lidas = fat.match(/NVL\(DM\.[A-Z0-9_]+,0\)/gi) ?? [];
  ok(lidas.length === 24, "Faturamento: achou as 24 colunas do data mart (4 + 5 × 4 meses)", String(lidas.length));
  for (const c of lidas) ok(fat.includes(`ROUND(${c},4)`), `Faturamento: ${c} sai com ROUND(…, 4)`);
}

const imp = compacto(constante("Impostos"));
ok(!/\),1[0-2],/.test(imp), "Impostos: sem mês fixo (12, 11, 10) no DECODE");
ok(/ADD_MONTHS\(SYSDATE/i.test(imp), "Impostos: o mês sai de ADD_MONTHS(SYSDATE, -n)");
ok(/nvl\(tp\.margem,12\)/i.test(imp), "Impostos: %LB Min = margem, ou 12");
ok(/pcusuari/i.test(imp), "Impostos: a junção com o RCA, como a 9815");
// A coluna PIS/COF do papel da 9815 mostra só o PIS (o campo VLPIS; PDF do 234, F7 out: 789 = 0,38%),
// embora o rótulo diga PIS/COF. Copiado de propósito (DIVERGENCIAS nº 22).
for (const m of ["ATUAL", "ANT1", "ANT2"]) {
  ok(new RegExp(`SUM\\(NVL\\(VLPIS_${m},0\\)\\)ASVLPISCOF${m}`, "i").test(imp), `Impostos: PIS/COF de ${m} é só o PIS, como o papel da 9815`);
  ok(!new RegExp(`VLCOFINS_${m}\\)\\)ASVLPISCOF${m}`, "i").test(imp), `Impostos: PIS/COF de ${m} sem o Cofins`);
}

ok(!/matricula/i.test(constante("Estoque")), "Estoque: sem matrícula fixa (a região vem dos pares da sessão)");
ok(!/\//.test(constante("Giro")), "Giro: não divide (a conta é no papel)");

// ── B. Repositório, serviço e DTO ──
const repositorio = ler("api-new-kpi/Infrastructure/Persistence/Repositories/SimuladorPrecoRepository.cs");
const interfaceRepo = ler("api-new-kpi/Domain/Interfaces/ISimuladorPrecoRepository.cs");
const servico = ler("api-new-kpi/Application/Features/SimuladorPreco/SimuladorPrecoService.cs");
const dtos = ler("api-new-kpi/Application/Features/SimuladorPreco/Dtos/SimuladorPrecoDtos.cs");

ok(/Task<ResumoLido> ObterResumoDoFornecedorAsync\(/.test(interfaceRepo), "a interface tem ObterResumoDoFornecedorAsync");
const inicioRepo = repositorio.indexOf("public async Task<ResumoLido> ObterResumoDoFornecedorAsync(");
ok(inicioRepo >= 0, "o repositório implementa ObterResumoDoFornecedorAsync");
const corpoRepo = repositorio.slice(inicioRepo, repositorio.indexOf("\n    }\n", inicioRepo));
const adds = [...corpoRepo.matchAll(/\.Add\("([A-Za-z0-9]+)"/g)].map((m) => m[1]);
eq(adds, Object.values(ORDEM).flat(), "o repositório liga os binds na ordem das quatro consultas");
for (const nome of Object.keys(ORDEM)) {
  ok(corpoRepo.includes(`ResumoDoFornecedorQueries.${nome}`), `o repositório roda a consulta ${nome}`);
}
ok(!/TO_NUMBER|int\.Parse/.test(corpoRepo), "o repositório não converte a filial");

const inicioGerar = servico.indexOf("GerarRelatorioAsync(");
const gerar = servico.slice(inicioGerar, servico.indexOf("private static ExtraDaLinhaDto", inicioGerar));
const posLinhas = gerar.indexOf("if (linhas.Count > 0)");
const posFornecedores = gerar.indexOf("ObterFornecedoresDoRelatorioAsync");
const posResumo = gerar.indexOf("ObterResumoDoFornecedorAsync");
ok(posResumo > posFornecedores && posFornecedores > posLinhas && posLinhas >= 0,
  "o resumo é lido dentro do if (linhas.Count > 0), depois dos cabeçalhos");
ok(/foreach \(var codFornec in dasLinhas\)/.test(gerar), "um resumo por fornecedor impresso");
ok(/IReadOnlyList<ResumoDoFornecedorDto> Resumos,\s*BaseDto\? Base/.test(dtos), "o RelatorioPreCompraDto leva Resumos antes da base");
ok(/public record ResumoDoFornecedorDto\(/.test(dtos), "o DTO do resumo existe");

console.log(`sp88: ${conferencias} conferências, ${falhas} falhas`);
process.exit(falhas > 0 ? 1 : 0);
