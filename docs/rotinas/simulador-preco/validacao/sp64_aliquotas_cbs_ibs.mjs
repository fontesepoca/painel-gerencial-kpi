/**
 * sp64: as alíquotas de CBS e IBS (Gabriel, 14/12/2026).
 *   1. A grade mostra a alíquota EFETIVA da linha — "CBS %" antes da "CBS (R$)" e "IBS %" antes do
 *      "IBS (R$)" —, a mesma que entra no cálculo (cenário × (1 − redução); IBS = UF + Mun).
 *   2. O quadro do produto não altera CBS nem IBS: a "% CBS" do produto do cadastro é só leitura (a do
 *      SQL), e uma "% CBS" digitada antes, numa simulação salva, é ignorada. As alíquotas da Reforma
 *      mudam só em Parâmetros.
 * Sem banco e sem rede:
 *
 *   node --experimental-strip-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs \
 *     docs/rotinas/simulador-preco/validacao/sp64_aliquotas_cbs_ibs.mjs
 */
import { readFileSync } from "node:fs";
import { percentuaisEfetivos } from "@/lib/simuladorPreco.ts";

let conferencias = 0;
let falhas = 0;
function eq(obtido, esperado, descricao) {
  conferencias++;
  const a = JSON.stringify(obtido);
  const b = JSON.stringify(esperado);
  if (a !== b) {
    falhas++;
    console.log(`FALHA  ${descricao}\n       esperado ${b}, veio ${a}`);
  }
}
const ler = (f) => readFileSync(new URL(`../../../../client-new-kpi/${f}`, import.meta.url), "utf8");

// ── 1. As células da grade ──
{
  const celulas = ler("components/simulador-preco/CelulasReforma.tsx");
  eq(/export const COLUNAS_DA_REFORMA = 9;/.test(celulas), true, "a Reforma tem 9 colunas");
  eq(celulas.includes(">CBS %</th>") && celulas.includes(">IBS %</th>"), true, "o cabeçalho tem CBS % e IBS %");
  eq(celulas.indexOf(">CBS %</th>") < celulas.indexOf(">CBS (R$)</th>") && celulas.indexOf(">IBS %</th>") < celulas.indexOf(">IBS (R$)</th>"),
    true, "cada % vem antes do valor do mesmo tributo");
  eq(/r\??\.efetivaCbs/.test(celulas) && /r\??\.efetivaIbs\b/.test(celulas), true, "as células mostram a efetiva do resultado (a do cálculo)");
  const tabela = ler("components/simulador-preco/TabelaSimulador.tsx");
  eq(tabela.includes("{vazias(9)}") && !tabela.includes("{vazias(7)}"), true, "a linha de total tem 9 vazias na Reforma");
  const grupos = ler("lib/gruposRecolhiveis.ts");
  eq(/\{ id: "reforma", primeira: 41, colunas: 9, fica: 47 \}/.test(grupos), true, "a Reforma encolhida fica com o GROSS (47)");
}

// ── 2. O quadro do produto não altera CBS nem IBS ──
{
  const produto = {
    percIpi: 0, percIcmsEnt: 18, percBaseRedEnt: 0, perPisEnt: 1.65, perCofinsEnt: 7.6, percFreteFobEnt: 0,
    percCbs: 0.9, margem: 30, percIcmsSaid: 18,
  };
  eq(percentuaisEfetivos(produto, undefined).percCbs, 0.9, "sem ajuste: a % CBS do SQL");
  eq(percentuaisEfetivos(produto, { percentuais: { percCbs: 5 } }).percCbs, 0.9, "% CBS digitada antes: ignorada, vale a do SQL");
  eq(percentuaisEfetivos(produto, { percentuais: { percCbs: 5, margem: 40 } }).margem, 40, "os outros percentuais digitados continuam valendo");

  const quadro = ler("components/simulador-preco/QuadroSimulacao.tsx");
  eq(/readOnly=\{c === "percCbs" && p !== null\}/.test(quadro), true, "no produto do cadastro, a % CBS é só leitura");
  eq(quadro.includes("altere em Parâmetros"), true, "a nota diz onde alterar");
  eq(/percIbs|ibsUf|ibsMun/.test(quadro.slice(0, quadro.indexOf("<MemoriaReforma"))), false, "nenhum campo de IBS no quadro");
}

console.log(`${conferencias - falhas}/${conferencias} conferências ${falhas ? `— ${falhas} FALHA(S)` : "OK"}`);
process.exit(falhas ? 1 : 0);
