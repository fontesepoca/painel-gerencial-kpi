/**
 * sp76: a venda dos meses sai do data mart da 9815, e os dias úteis da PCDIASUTEIS
 * (plano 2026-12-17-simulador-giro-e-cobertura, Task 2). Lê o SQL como texto. Sem banco.
 *
 *   node docs/rotinas/simulador-preco/validacao/sp76_giro_data_mart_sql.mjs
 */
import { readFileSync } from "node:fs";

const queries = readFileSync("api-new-kpi/Infrastructure/Persistence/Queries/SimuladorPrecoQueries.cs", "utf8");
const entidade = readFileSync("api-new-kpi/Domain/Entities/ProdutoSimulado.cs", "utf8");
const tipos = readFileSync("client-new-kpi/types/simulador-preco.ts", "utf8");

let conferencias = 0;
let falhas = 0;
function ok(condicao, descricao, detalhe = "") {
  conferencias++;
  if (!condicao) {
    falhas++;
    console.log(`FALHA  ${descricao}${detalhe ? `\n       ${detalhe}` : ""}`);
  }
}

const constantes = Object.fromEntries(
  [...queries.matchAll(/const string (\w+) = \$*"""([\s\S]*?)"""/g)].map((m) => [m[1], m[2]]),
);
const p = (constantes.ConsultaPaginada ?? "").replace(/\s+/g, " ");

// A fonte velha saiu.
ok(!/ES\.QTVENDMES/.test(p), "a grade não lê mais QTVENDMES do PCEST");

// O data mart, com a regra da 9815 e sem o filtro de comprador (D6).
ok(/TAB_GER_DM_FAT_PROD/.test(p), "soma a TAB_GER_DM_FAT_PROD");
ok(/CONDVENDA IN \(1,3,5,6,8\)/.test(p), "só as condições de venda da 9815: CONDVENDA IN (1,3,5,6,8)");
ok(/QDE - NVL\(DM\.QDE_DEV,0\)/.test(p), "a venda é líquida: QDE - QDE_DEV");
ok(/DM\.DATA < TRUNC\(SYSDATE\)/.test(p), "o mês atual vai até ONTEM (DATA < TRUNC(SYSDATE))");
ok(/DM\.DATA >= ADD_MONTHS\(TRUNC\(SYSDATE,'MM'\), ?-3\)/.test(p), "começa no 1º dia de três meses atrás");
ok(/DM\.CODPROD = G\.CODPROD AND DM\.CODFILIAL = G\.CODFILIAL/.test(p),
  "liga pelo produto e pela filial da linha, sem função na coluna (CODFILIAL é VARCHAR2 nos dois lados, sp75)");
ok(!/COD_COMPRADOR/i.test(p), "sem o filtro de comprador (D6)");
for (const c of ["QTVENDMES", "QTVENDMES1", "QTVENDMES2", "QTVENDMES3"]) {
  ok(new RegExp(`NVL\\(V\\.${c},0\\) AS ${c}\\b`).test(p), `${c} nunca nulo, com alias que o Dapper casa`);
}

// Os dias úteis.
ok(/PCDIASUTEIS/.test(p), "conta a PCDIASUTEIS");
ok(/NVL\(DU\.DIAVENDAS, ?DU\.DIAFINANCEIRO\) = 'S'/.test(p), "dia útil = NVL(DIAVENDAS, DIAFINANCEIRO) = 'S', como a 9815");
ok(/DU\.CODFILIAL = G\.CODFILIAL/.test(p), "dias úteis da filial da linha");
ok(/AS DIASUTEISPASSADOS\b/.test(p) && /AS DIASUTEISMES\b/.test(p), "DIASUTEISPASSADOS e DIASUTEISMES com aliases que o Dapper casa");

// Só a página: as duas somas vêm depois de recortar a página.
const iApply = p.indexOf("OUTER APPLY");
const iFrom = p.lastIndexOf(") G");
ok(iApply > iFrom && iFrom > 0, "o OUTER APPLY fica por fora do G (só as linhas da página)");
ok(/OUTER APPLY[\s\S]*WHERE G\.RANKPRODUTO BETWEEN :primeiro AND :ultimo/.test(p), "o recorte da página continua no fim");

// Entidade e tipos.
ok(/int\??\s+DiasUteisPassados\s*\{ get; init; \}/.test(entidade) && /int\??\s+DiasUteisMes\s*\{ get; init; \}/.test(entidade),
  "a entidade tem DiasUteisPassados e DiasUteisMes");
ok(/diasUteisPassados: number \| null;/.test(tipos) && /diasUteisMes: number \| null;/.test(tipos), "o tipo do front tem os dois campos");

// A grade (Task 4): o mês corrente vai até ONTEM, e nenhum título fala mais do PCEST.
const grade = readFileSync("client-new-kpi/components/simulador-preco/TabelaSimulador.tsx", "utf8");
ok(/>até ontem</.test(grade) && !/>até hoje</.test(grade), "o título do mês corrente diz 'até ontem'");
ok(!/PCEST\.QTVENDMES/.test(grade), "nenhum título da grade cita PCEST.QTVENDMES");
ok(/<CelulasDaCobertura produto=\{p\} \/>/.test(grade), "a linha desenha o G. Mês e as duas coberturas");

console.log(falhas === 0
  ? `sp76: ${conferencias} conferências, todas passaram.`
  : `sp76: ${falhas} de ${conferencias} conferências FALHARAM.`);
process.exit(falhas === 0 ? 0 : 1);
