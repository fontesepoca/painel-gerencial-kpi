/**
 * sp64: as alíquotas de CBS e IBS (Gabriel, 14/12/2026).
 *   1. A grade mostra a alíquota EFETIVA da linha — "CBS %" antes da "CBS (R$)" e "IBS %" antes do
 *      "IBS (R$)" —, a mesma que entra no cálculo (cenário × (1 − redução); IBS = UF + Mun).
 *   2. O quadro do produto não altera CBS nem IBS: a "% CBS" do produto do cadastro é só leitura (a do
 *      SQL), e uma "% CBS" digitada antes, numa simulação salva, é ignorada. As alíquotas da Reforma
 *      mudam só em Parâmetros.
 *   3. O quadro MOSTRA o IBS (Gabriel, 16/12/2026), só leitura, ao lado da CBS na linha Custo: a
 *      alíquota efetiva da Reforma (a mesma "IBS %" da grade). O SQL não tem IBS; não há edição.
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
  eq(/\{ id: "reforma", primeira: 56, colunas: 9, fica: 61 \}/.test(grupos), true, "a Reforma encolhida fica com a Alíquota efetiva (61, desde o Sell in e o Sell out de 30/12/2026; antes de 29/12/2026 era o GROSS)");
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
  eq(/percIbs/.test(quadro), false, "nenhum percentual de IBS editável (não existe percIbs)");
}

// ── 3. O IBS à vista no quadro, só leitura (Gabriel, 16/12/2026) ──
{
  const quadro = ler("components/simulador-preco/QuadroSimulacao.tsx");
  const custo = quadro.slice(quadro.indexOf('<LinhaDeCampos nome="Custo"'), quadro.indexOf('<Grupo nome="Reforma"'));
  eq(/\{camposPct\.percCbs\}\s*\{campoIbs\}/.test(custo), true, "o IBS logo depois da CBS, na linha Custo");
  const campo = quadro.slice(quadro.indexOf("// O IBS à vista"), quadro.indexOf("const camposPct"));
  eq(campo.includes('rotulo="IBS (%)"'), true, "o rótulo IBS (%), como o CBS (%)");
  eq(/readOnly/.test(campo) && /tabIndex=\{-1\}/.test(campo) && !/onChange/.test(campo), true, "só leitura: sem onChange, fora do Tab");
  eq(/border-dashed!/.test(campo), true, "o mesmo visual de só leitura da CBS (borda tracejada, sem fundo)");
  eq(campo.includes("reformaDoQuadro.resultado") && /\.efetivaIbs \?\? null/.test(campo), true, "o valor é a efetiva da Reforma da linha (a da coluna IBS % da grade)");
  eq(/efetivaIbsUf/.test(campo) && /efetivaIbsMun/.test(campo), true, "a dica separa o estadual e o municipal");
  const { CAMPOS_PERCENTUAIS } = await import("@/lib/simuladorPreco.ts");
  eq(CAMPOS_PERCENTUAIS.some((c) => /ibs/i.test(c.campo)), false, "o IBS não entra nos percentuais editáveis");
}

// ── 4. A CBS do quadro é a do cenário (Gabriel, 17/12/2026) ──
// Mostrava a do SQL (0,9, a do preço atual) ao lado do IBS do cenário: parecia divergir da conta.
{
  const quadro = ler("components/simulador-preco/QuadroSimulacao.tsx");
  eq(/const cbsDaReforma = resultadoReforma\?\.efetivaCbs \?\? null;/.test(quadro), true, "a CBS do quadro é a efetiva do cenário (a da coluna CBS % da grade)");
  eq(/value=\{c === "percCbs" && p !== null \? \(cbsDaReforma === null \? "" : formatarPercentualLivre\(cbsDaReforma\)\) : percentuais\[c\]\}/.test(quadro), true,
    "no produto do cadastro o campo mostra a CBS do cenário; no produto novo continua o percentual digitado");
  eq(/dicaCbs/.test(quadro) && /referencia\.percentuais\.percCbs/.test(quadro.slice(quadro.indexOf("const dicaCbs"), quadro.indexOf("const campoIbs"))), true,
    "a dica guarda a % CBS do SQL, a do preço atual");
}

console.log(`${conferencias - falhas}/${conferencias} conferências ${falhas ? `— ${falhas} FALHA(S)` : "OK"}`);
process.exit(falhas ? 1 : 0);
