/**
 * sp21: o preço novo da Reforma (CBS e IBS "por fora") — as fórmulas da planilha v3, refeitas na
 * tela por `client-new-kpi/lib/precoReforma.ts`.
 *
 * Casos feitos à mão, sem banco e sem rede. As letras entre parênteses são as colunas da aba
 * `Simulador_Precificacao` da v3 (M = rateio, R = crédito de ICMS, V = base de entrada, …).
 *
 *   node --experimental-strip-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs \
 *     docs/rotinas/simulador-preco/validacao/sp21_preco_reforma.mjs
 */
import { calcular } from "@/lib/simuladorPreco.ts";
import { CST_IBS_CBS, MOTIVO_SEM_PRECO, calcularReforma, diferencas, netAntesDaReforma } from "@/lib/precoReforma.ts";
import { camposComTotais } from "@/lib/totaisDaNegociacao.ts";
import {
  CENARIOS, CREDITO_SIMPLES_PADRAO, alterarCenario, alterarCreditoSimples, lerCenarios,
  parametrosDoCenario, trechoDosCenarios, voltarAoPadrao,
} from "@/lib/cenariosReforma.ts";

let conferencias = 0;
let falhas = 0;

function eq(obtido, esperado, descricao) {
  conferencias++;
  const ok = Object.is(obtido, esperado) || JSON.stringify(obtido) === JSON.stringify(esperado);
  if (!ok) {
    falhas++;
    console.log(`FALHA  ${descricao}\n       esperado ${JSON.stringify(esperado)}, veio ${JSON.stringify(obtido)}`);
  }
}

// ── A linha base ──────────────────────────────────────────────────────────────
// Preço 10 · ICMS de entrada 12% sem redução · IPI, frete, PIS e COFINS 0 · margem 21,5% ·
// ICMS de saída 12% · ST 0. A CBS de hoje (percCbs 0,9) NÃO entra no preço novo.
const percentuais = {
  percIpi: 0, percIcmsEnt: 12, percBaseRedEnt: 0, perPis: 0, perCofins: 0,
  percFreteFob: 0, percCbs: 0.9, margem: 21.5, percIcmsSaid: 12,
};

/** Cenário 2027 Ref. TCU: 11,2 / 0,05 / 0,05, PIS/COFINS não, fator ICMS/ST 1. */
const C2027 = { cbs: 11.2, ibsUf: 0.05, ibsMun: 0.05, pisCofinsAtivo: false, fatorIcmsSt: 1 };

/** Uma resposta da calculadora com a mesma redução nos três tributos. */
const aliquota = (reducao = 0, cst = "000") => ({
  ncm: "33051000", cst, cClassTrib: "000001", estado: "CALCULADO",
  cbs: { aliquota: 0.9, reducao }, ibsUf: { aliquota: 0.1, reducao }, ibsMun: { aliquota: 0, reducao },
  fundamento: null, erro: null,
});

/** A entrada da linha base; cada caso troca só o que muda. */
function entrada(troca = {}) {
  const pc = troca.percentuais ?? percentuais;
  const preco = troca.preco ?? 10;
  const st = troca.st ?? 0;
  return {
    linha: calcular(preco, pc, st),
    percentuais: pc,
    st,
    campos: { qtdComprada: 100, qtdBonificada: 0, ...troca.campos },
    simplesNacional: "simplesNacional" in troca ? troca.simplesNacional : "N",
    cst: troca.cst ?? "000",
    aliquota: troca.aliquota ?? aliquota(),
    cenario: troca.cenario ?? C2027,
    creditoSimples: troca.creditoSimples ?? 20,
  };
}

// ── 1. A linha base, cenário 2027 ─────────────────────────────────────────────
//   R = 1,2 · V = 10 − 1,2 = 8,8 · W = 8,8 × 11,2% = 0,9856 · X = 8,8 × 0,1% = 0,0088
//   Y = 7,8056 · AI = 1 − 0,215 − 0,12 = 0,665 · AJ = 11,737744…
//   AK = AJ × 0,88 = 10,329215… · AM = 1,15687… → 1,1569 · AO = 0,010329… → 0,0103 (4 casas desde 07/12/2026; eram 2)
//   AR = 11,737744… + 1,1569 + 0,0103 = 12,904944… → 12,904944 (6 casas desde 01/12/2026; eram 3)
{
  const r = calcularReforma(entrada());
  eq(r.rateio, 0, "base: rateio (M) zero sem bonificada");
  eq(r.precoMedio, 10, "base: preço médio (N) = preço");
  eq(r.creditoIcms, 1.2, "base: crédito de ICMS (R)");
  eq(r.creditoPisCofins, 0, "base: crédito de PIS/COFINS zero (cenário sem PIS/COFINS)");
  eq(r.baseEntrada, 8.8, "base: base RTC de entrada (V)");
  eq(r.efetivaCbs, 11.2, "base: CBS efetiva = nominal (redução 0)");
  eq(r.efetivaIbs, 0.1, "base: IBS efetivo = UF + Mun");
  eq(r.creditoCbs, 0.9856, "base: crédito de CBS (W)");
  eq(r.creditoIbs, 0.0088, "base: crédito de IBS (X)");
  eq(r.custoNet, 7.8056, "base: custo NET (Y)");
  eq(r.verba, 0, "base: verba (AC) zero");
  eq(r.custoLiquido, 7.8056, "base: custo líquido (AD)");
  eq(r.indice, 0.665, "base: índice (AI) sem a CBS");
  eq(r.cbs, 1.1569, "base: CBS por fora (AM), 4 casas (eram 2 até 07/12/2026: 1,16)");
  eq(r.ibs, 0.0103, "base: IBS por fora (AO), 4 casas (eram 2 até 07/12/2026: 0,01)");
  eq(r.precoNovo, 12.904944, "base: preço novo (AR), 6 casas, sobre o AJ exato");
  eq(r.regimeNaoInformado, false, "base: regime N informado");

  const d = diferencas(r.precoNovo, 11);
  eq(d, { reais: 1.904944, pct: 17.317673 }, "diferença contra um prFinal de 11 (AT, AU)");
  eq(diferencas(r.precoNovo, 0), { reais: null, pct: null }, "prFinal zero: sem diferença");
  eq(diferencas(null, 11), { reais: null, pct: null }, "preço novo nulo: sem diferença");
  eq(diferencas(12.908, null), { reais: null, pct: null }, "prFinal nulo: sem diferença");
}

// ── 1b. NET e GROSS (Gabriel, 01/12/2026): NET = sem tributos de saída; GROSS = com todos ──
// Depois da reforma, o NET é a base de saída (AK): custo líquido + margem = AJ × (1 − ICMS −
// PIS/COFINS) = 7,8056 + 21,5% × 11,737744… = 10,329215… O GROSS é o preço depois reforma (AR).
// Antes da reforma (SQL v2), o NET tira do preço futuro o ICMS, o PIS, a COFINS e a CBS de saída:
//   custoCalc 8,7208 (8,8 − CBS 0,0792, que com 3 casas era 0,079 e dava 8,721) · índice 1 − (21,5 + 12 + 0,9)% = 0,656 · NET = 8,7208 × (1 − 12,9%) ÷ 0,656
//   = 11,578989… (6 casas; = custo + margem: 8,7208 + 21,5% × 13,293902…).
{
  const e = entrada();
  const r = calcularReforma(e);
  eq(Math.round(r.baseSaida * 1000) / 1000, 10.329, "NET depois da reforma = base de saída (AK)");
  eq(Math.round((r.custoLiquido + 0.215 * r.precoBase) * 1000) / 1000, 10.329, "NET depois = custo líquido + margem");
  eq(netAntesDaReforma(e.linha, percentuais), 11.578989, "NET antes da reforma = custo + margem, sem ICMS, PIS, COFINS e CBS");
  eq(netAntesDaReforma(calcular(10, { ...percentuais, margem: 90 }, 0), { ...percentuais, margem: 90 }), null, "NET antes com índice ≤ 0: nulo");
}

// ── 2. D16: a bonificação gera crédito? ───────────────────────────────────────
// Comprada 100, bonificada 20: o fator NÃO é 100 ÷ 120, e o crédito de ICMS cai para 1,00.
{
  const nao = calcularReforma(entrada({ campos: { qtdBonificada: 20, bonifGeraCredito: false } }));
  eq(nao.creditoIcms, 1, "D16 NÃO: crédito de ICMS = 1,2 × 100/120 = 1,00");
  eq(nao.rateio, 0.1666666667, "D16: rateio (M) = 20 ÷ 120");
  eq(nao.precoMedio, 8.3333333333, "D16: preço médio (N) = 10 × 100 ÷ 120");
  const sim = calcularReforma(entrada({ campos: { qtdBonificada: 20, bonifGeraCredito: true } }));
  eq(sim.creditoIcms, 1.2, "D16 SIM: crédito de ICMS cheio, 1,20");
  eq(nao.faltaQtdComprada, false, "D16: com qtd. comprada, nada a avisar");
  eq(nao.semPrecoPor, null, "D16: com bonificação o preço novo existe");
}

// ── 2b. Bonificação SEM qtd. comprada (Gabriel, 30/11/2026: "ao adicionar qualquer bnf" o preço
// novo sumia). Comprada 0 dava preço médio 10 × 0 ÷ 20 = 0 e custo líquido ≤ 0. Sem comprada não
// há rateio: o preço médio é o preço, e a tela pede a qtd. comprada.
{
  const r = calcularReforma(entrada({ campos: { qtdComprada: 0, qtdBonificada: 20 } }));
  eq(r.precoMedio, 10, "só bonificada: sem rateio, preço médio = preço");
  eq(r.rateio, 0, "só bonificada: rateio zero");
  eq(r.creditoIcms, 1.2, "só bonificada: crédito de ICMS cheio (fator 1)");
  eq(r.precoNovo, 12.904944, "só bonificada: preço novo = o do caso base");
  eq(r.faltaQtdComprada, true, "só bonificada: avisa que falta a qtd. comprada");
  eq(r.semPrecoPor, null, "só bonificada: há preço");
}

// ── 3. D12: o regime do fornecedor ────────────────────────────────────────────
{
  const regular = calcularReforma(entrada());
  const simples = calcularReforma(entrada({ simplesNacional: "S" }));
  eq(simples.creditoIcms, 0, "Simples: sem crédito de ICMS");
  eq(simples.baseEntrada, 10, "Simples: a base de entrada (V) não desconta ICMS");
  // O crédito do Simples é 20% do que o Regime Regular daria sobre a MESMA base: V × efetiva × 20%.
  eq(simples.creditoCbs, 0.224, "Simples: crédito de CBS = 10 × 11,2% × 20%");
  eq(simples.creditoIbs, 0.002, "Simples: crédito de IBS = 10 × 0,1% × 20%");
  eq(simples.regimeNaoInformado, false, "Simples: regime informado");

  const nulo = calcularReforma(entrada({ simplesNacional: null }));
  eq({ ...nulo, regimeNaoInformado: false }, regular, "regime nulo: igual ao Regime Regular");
  eq(nulo.regimeNaoInformado, true, "regime nulo: com o aviso");
  eq(calcularReforma(entrada({ simplesNacional: "X" })).regimeNaoInformado, true, "regime fora de S/N: com o aviso");
}

// ── 4. D13: verba NET × GROSS ─────────────────────────────────────────────────
{
  const net = calcularReforma(entrada({ campos: { qtdBonificada: 20, verbaPct: 5, verbaFixa: 0, baseVerba: "NET" } }));
  const gross = calcularReforma(entrada({ campos: { qtdBonificada: 20, verbaPct: 5, verbaFixa: 0, baseVerba: "GROSS" } }));
  // N = 8,3333… · R = 1,00 · V = 7,3333… · Y = V × (1 − 0,113) = 6,504666…
  eq(net.custoNet, 6.5046666667, "NET: custo NET com bonificada 20");
  eq(net.verba, 0.3252333333, "NET: verba = custo NET × 5% = 0,325233…");
  eq(gross.verba, 0.4166666667, "GROSS: verba = preço médio × 5% = 0,416666…");
  eq(net.baseEntrada, gross.baseEntrada, "a verba nunca muda a base de entrada");
  eq(net.creditoCbs, gross.creditoCbs, "nem o crédito de CBS");
  const comFixa = calcularReforma(entrada({ campos: { verbaPct: 0, verbaFixa: 0.5 } }));
  eq(comFixa.verba, 0.5, "verba fixa em R$/un");
  eq(comFixa.custoLiquido, 7.3056, "custo líquido (AD) = Y − AC");
}

// ── 4b. D13 (Gabriel, 01/12/2026): a base da verba NÃO tem padrão ──────────────
// Com verba % e sem base escolhida, não há preço novo — o comprador tem de escolher NET ou GROSS.
{
  const sem = calcularReforma(entrada({ campos: { qtdBonificada: 20, verbaPct: 5, verbaFixa: 0 } }));
  eq(sem.precoNovo, null, "verba % sem base: preço novo nulo");
  eq(sem.semPrecoPor, "baseVerba", "verba % sem base: o motivo é a base da verba");
  eq(sem.verba, null, "verba % sem base: verba (AC) nula");
  eq(sem.custoLiquido, null, "verba % sem base: custo líquido nulo");
  eq(sem.precoBase, null, "verba % sem base: preço base nulo");
  eq(sem.baseSaida, null, "verba % sem base: base de saída nula");
  eq(sem.cbs, null, "verba % sem base: CBS nula");
  eq(sem.ibs, null, "verba % sem base: IBS nulo");
  eq(sem.custoNet, 6.5046666667, "verba % sem base: o custo NET (Y) continua calculado");
  eq(MOTIVO_SEM_PRECO.baseVerba, "escolha NET ou GROSS para a verba", "o texto do motivo");
  const soFixa = calcularReforma(entrada({ campos: { verbaFixa: 0.5 } }));
  eq(soFixa.verba, 0.5, "só verba fixa, sem base: calcula");
  eq(soFixa.custoLiquido, 7.3056, "só verba fixa, sem base: custo líquido de hoje");
  eq(soFixa.semPrecoPor, null, "só verba fixa, sem base: há preço");
  eq(soFixa.precoNovo !== null, true, "só verba fixa, sem base: preço novo existe");
  const net = calcularReforma(entrada({ campos: { qtdBonificada: 20, verbaPct: 5, verbaFixa: 0, baseVerba: "NET" } }));
  const gross = calcularReforma(entrada({ campos: { qtdBonificada: 20, verbaPct: 5, verbaFixa: 0, baseVerba: "GROSS" } }));
  eq(net.semPrecoPor, null, "NET escolhida: há preço");
  eq(gross.semPrecoPor, null, "GROSS escolhida: há preço");
  eq(net.precoNovo !== null && gross.precoNovo !== null && net.precoNovo !== gross.precoNovo, true,
    "NET e GROSS escolhidas: preços novos diferentes");
}

// ── 5. Isento num estimado: redução 100 ───────────────────────────────────────
{
  const r = calcularReforma(entrada({ aliquota: aliquota(100) }));
  eq(r.cbs, 0, "redução 100: CBS zero");
  eq(r.ibs, 0, "redução 100: IBS zero");
  eq(r.creditoCbs, 0, "redução 100: crédito de CBS zero");
  eq(r.creditoIbs, 0, "redução 100: crédito de IBS zero");
  eq(r.efetivaCbs, 0, "redução 100: efetiva zero");
}

// ── 6. CST 410 (imunidade): não gera crédito nem tributa a saída ──────────────
{
  eq(CST_IBS_CBS["410"], { geraCredito: false, tributaSaida: false }, "tabela de CST: 410");
  eq(CST_IBS_CBS["000"], { geraCredito: true, tributaSaida: true }, "tabela de CST: 000");
  const r = calcularReforma(entrada({ cst: "410" }));
  eq(r.creditoCbs, 0, "CST 410: crédito de CBS zero, mesmo com redução 0");
  eq(r.creditoIbs, 0, "CST 410: crédito de IBS zero");
  eq(r.cbs, 0, "CST 410: CBS zero");
  eq(r.ibs, 0, "CST 410: IBS zero");
  eq(r.custoNet, 8.8, "CST 410: custo NET = base de entrada");
  // CST fora da tabela segue a regra "sim, sim".
  eq(calcularReforma(entrada({ cst: "999" })).precoNovo, 12.904944, "CST fora da tabela: gera crédito e tributa");
  eq(calcularReforma(entrada({ cst: null })).precoNovo, 12.904944, "CST nulo: gera crédito e tributa");
}

// ── 7. 2026 contra a calculadora (Testes 1 e 3) ───────────────────────────────
// Base de saída 100: preço 100, sem ICMS, margem 0, e sem crédito (Simples com 0%), de modo que
// AD = 100 e AI = 1. Então AM = 100 × 0,9% e AO = 100 × 0,1% — o vCBS e o vIBSUF da calculadora.
{
  const zero = { percIpi: 0, percIcmsEnt: 0, percBaseRedEnt: 0, perPis: 0, perCofins: 0,
    percFreteFob: 0, percCbs: 0, margem: 0, percIcmsSaid: 0 };
  const C2026 = { cbs: 0.9, ibsUf: 0.1, ibsMun: 0, pisCofinsAtivo: true, fatorIcmsSt: 1 };
  const r = calcularReforma(entrada({ preco: 100, percentuais: zero, cenario: C2026, simplesNacional: "S", creditoSimples: 0 }));
  eq(r.baseSaida, 100, "2026: base de saída 100");
  eq(r.cbs, 0.9, "2026: CBS = 0,90 (Teste 1)");
  eq(r.ibs, 0.1, "2026: IBS = 0,10 (Teste 1)");
  const t3 = calcularReforma(entrada({ preco: 100, percentuais: zero, cenario: C2026, simplesNacional: "S", creditoSimples: 0, aliquota: aliquota(100) }));
  eq(t3.cbs, 0, "2026: redução 100 do Teste 3 → CBS 0");
  eq(t3.ibs, 0, "2026: redução 100 do Teste 3 → IBS 0");
}

// ── 8. Índice ≤ 0 (margem 90) ─────────────────────────────────────────────────
{
  const r = calcularReforma(entrada({ percentuais: { ...percentuais, margem: 90 } }));
  eq(r.indice < 0, true, "margem 90: índice negativo");
  eq(r.precoBase, null, "índice ≤ 0: preço base (AJ) nulo");
  eq(r.baseSaida, null, "índice ≤ 0: base de saída nula");
  eq(r.cbs, null, "índice ≤ 0: CBS nula");
  eq(r.ibs, null, "índice ≤ 0: IBS nulo");
  eq(r.precoNovo, null, "índice ≤ 0: preço novo nulo");
  eq(r.semPrecoPor, "indice", "índice ≤ 0: o motivo é o índice");
  eq(diferencas(r.precoNovo, 11), { reais: null, pct: null }, "índice ≤ 0: diferenças nulas");
}

// ── 8b. Verba maior que o custo (verba de 150%): PODE, com aviso (Gabriel, 04/12/2026) ──────
// Antes ficava sem preço. Agora a conta segue normal, mas o custo líquido nunca fica abaixo de
// R$ 0,01 — sem o piso, o preço sairia NEGATIVO (Y − 1,5 × Y < 0, dividido por um índice positivo).
{
  const r = calcularReforma(entrada({ campos: { verbaPct: 150, baseVerba: "NET" } }));
  eq(r.verbaPassaDoCusto, true, "verba 150%: a verba passa do custo (aviso)");
  eq(r.custoLiquido, 0.01, "verba 150%: custo líquido (AD) no piso de R$ 0,01");
  eq(r.semPrecoPor, null, "verba 150%: há preço novo");
  eq(Math.abs(r.precoBase - 0.01 / 0.665) < 1e-6, true, "verba 150%: preço base = 0,01 ÷ índice");
  eq(r.precoNovo !== null && r.precoNovo > 0, true, "verba 150%: preço novo positivo");
  // Exatamente zero (verba 100% na base NET) também vai ao piso, com aviso.
  const cem = calcularReforma(entrada({ campos: { verbaPct: 100, baseVerba: "NET" } }));
  eq(cem.custoLiquido, 0.01, "verba 100%: custo líquido zero vai ao piso");
  eq(cem.verbaPassaDoCusto, true, "verba 100%: aviso");
  // Sem verba passando do custo, sem aviso.
  eq(calcularReforma(entrada()).verbaPassaDoCusto, false, "linha base: sem aviso");
  eq(calcularReforma(entrada({ campos: { verbaPct: 10, baseVerba: "NET" } })).verbaPassaDoCusto, false, "verba 10%: sem aviso");
}

// ── 9. As edições do quadro valem para o preço novo ───────────────────────────
{
  // Outro preço digitado: o crédito de ICMS acompanha o vlIcmsEnt novo de calcular().
  const r = calcularReforma(entrada({ preco: 12 }));
  eq(r.creditoIcms, 1.44, "preço 12: crédito de ICMS = vlIcmsEnt novo (12 × 12%)");
  // Trocar a CBS de hoje (percCbs) não muda o preço novo: ela vai pela calculadora ou cenário.
  const outraCbs = calcularReforma(entrada({ percentuais: { ...percentuais, percCbs: 5 } }));
  eq(outraCbs.precoNovo, 12.904944, "percCbs trocado: preço novo igual");
  // Uma margem trocada vale.
  eq(calcularReforma(entrada({ percentuais: { ...percentuais, margem: 25 } })).indice, 0.63, "margem trocada vale no índice");
}

// ── 10. Cenários com PIS/COFINS ativo e fator ICMS/ST ─────────────────────────
{
  // PIS 1,65 e COFINS 7,6 no cadastro, cenário com PIS/COFINS ativo e fator 0,9.
  const pc = { ...percentuais, perPis: 1.65, perCofins: 7.6 };
  const cen = { ...C2027, pisCofinsAtivo: true, fatorIcmsSt: 0.9 };
  const r = calcularReforma(entrada({ percentuais: pc, cenario: cen, st: 2 }));
  // vlIcmsEnt 1,2 · base sem ICMS 8,8 · vlPis 0,1452 → 0,145 · vlCofins 0,6688 → 0,669
  eq(r.creditoIcms, 1.08, "fator 0,9: crédito de ICMS = 1,2 × 0,9");
  eq(r.creditoPisCofins, 0.814, "PIS/COFINS ativo: crédito = vlPisEnt + vlCofinsEnt");
  eq(r.indice, 0.5845, "índice = 1 − 0,215 − 0,12 × 0,9 − 0,0925");
  // Sem o PIS/COFINS ativo, o crédito e o índice ignoram os dois.
  const semPis = calcularReforma(entrada({ percentuais: pc }));
  eq(semPis.creditoPisCofins, 0, "PIS/COFINS inativo: crédito zero");
  eq(semPis.indice, 0.665, "PIS/COFINS inativo: fora do índice");
  // O ST entra no preço novo × o fator.
  const comSt = calcularReforma(entrada({ st: 2 }));
  eq(comSt.precoNovo, 14.904944, "ST 2 × fator 1 somado ao preço novo");
}

// ── 11. Sem quantidades: sem rateio ───────────────────────────────────────────
{
  const e = entrada();
  e.campos = {};
  const r = calcularReforma(e);
  eq(r.rateio, 0, "sem quantidades: rateio zero");
  eq(r.precoMedio, 10, "sem quantidades: preço médio = preço");
  eq(r.creditoIcms, 1.2, "sem quantidades: crédito de ICMS cheio");
  eq(r.precoNovo, 12.904944, "sem quantidades: mesmo preço novo da linha base");
}

// ── 12. Tributo ausente: nulos ────────────────────────────────────────────────
{
  const r = calcularReforma(entrada({ aliquota: { ...aliquota(), estado: "INCONSISTENCIA_ENTRADA", cbs: null, ibsUf: null, ibsMun: null,
    erro: { codigo: "REG-011", mensagem: "x" } } }));
  eq([r.cbs, r.ibs, r.precoNovo, r.creditoCbs], [null, null, null, null], "inconsistência: valores da reforma nulos");
  eq(r.creditoIcms, 1.2, "inconsistência: o que não depende da alíquota segue calculado");
}

// ── 13. Planilha v3 ───────────────────────────────────────────────────────────
// TODO (estacionado): as linhas de `Simulador_Precificacao` com Q, S e T zerados, nos cenários
// 2027 e 2033, com os valores que o Excel mostra em AR — iguais ao centavo. Espera a planilha
// entrar no repositório em docs/rotinas/simulador-preco/referencia/ (Minhas decisões, item 7).

// ── 14. Cenários e preferências (Task 6) ──────────────────────────────────────
{
  const aliq = { cbs: { aliquota: 0.9, reducao: 0 }, ibsUf: { aliquota: 0.1, reducao: 0 }, ibsMun: null };
  const nenhuma = {};
  eq(CENARIOS.map((c) => c.rotulo), ["2026 Oficial RFB", "2027 Ref. TCU", "2029 Transição", "2033 Pleno", "Personalizado"], "rótulos");
  eq(CREDITO_SIMPLES_PADRAO, 20, "crédito do Simples padrão");
  // Selo de cada cenário (D17; o 2027 virou "Referência TCU" em 30/11/2026: TCU calculou 11,3%,
  // CBS de 2027 = 11,2%, falta a resolução do Senado).
  eq(
    CENARIOS.map((c) => c.natureza),
    ["oficial", "referencia", "estimativa", "estimativa", "estimativa"],
    "natureza dos cenários",
  );

  // Leitura defensiva
  eq(lerCenarios({}), {}, "documento vazio");
  eq(lerCenarios(null), {}, "documento nulo");
  eq(lerCenarios({ cenarios: { 2027: { cbs: -1 } } }), {}, "cbs negativa ignorada");
  eq(parametrosDoCenario("2027", lerCenarios({ cenarios: { 2027: { cbs: -1 } } }), aliq).cbs, 11.2, "cbs negativa volta a 11,2");
  eq(lerCenarios({ cenarios: { 2027: { cbs: 101 } } }), {}, "cbs > 100 ignorada");
  eq(lerCenarios({ cenarios: { 2027: { cbs: "5" } } }), {}, "cbs texto ignorada");
  eq(lerCenarios({ cenarios: { 2027: { cbs: NaN } } }), {}, "cbs NaN ignorada");
  eq(lerCenarios({ cenarios: { 2027: { fatorIcmsSt: 1.5 } } }), {}, "fator > 1 ignorado");
  eq(lerCenarios({ cenarios: { 2027: { fatorIcmsSt: -0.1 } } }), {}, "fator < 0 ignorado");
  eq(lerCenarios({ cenarios: { 2027: { pisCofinsAtivo: 1 } } }), {}, "pisCofinsAtivo não booleano ignorado");
  eq(lerCenarios({ cenarios: { 2027: { cbs: 5, ibsUf: -2, xyz: 1 } } }), { 2027: { cbs: 5 } }, "campo a campo; chave desconhecida ignorada");
  eq(lerCenarios({ cenarios: { 2026: { cbs: 5 }, outro: { cbs: 5 } } }), {}, "cenário 2026 e desconhecido ignorados");
  eq(lerCenarios({ cenarios: { creditoSimples: 35 } }), { creditoSimples: 35 }, "creditoSimples 35");
  eq(lerCenarios({ cenarios: { creditoSimples: 101 } }), {}, "creditoSimples > 100 ignorado");
  eq(lerCenarios({ cenarios: { creditoSimples: -1 } }), {}, "creditoSimples negativo ignorado");
  eq(lerCenarios({ cenarios: [] }), {}, "cenarios array ignorado");

  // Parâmetros
  eq(parametrosDoCenario("2026", nenhuma, aliq),
    { cbs: 0.9, ibsUf: 0.1, ibsMun: 0, pisCofinsAtivo: true, fatorIcmsSt: 1 }, "2026 vem da alíquota; tributo ausente = 0");
  eq(parametrosDoCenario("2027", nenhuma, aliq), { cbs: 11.2, ibsUf: 0.05, ibsMun: 0.05, pisCofinsAtivo: false, fatorIcmsSt: 1 }, "2027 padrão");
  eq(parametrosDoCenario("2029", nenhuma, aliq), { cbs: 11.2, ibsUf: 1.4, ibsMun: 0.4, pisCofinsAtivo: false, fatorIcmsSt: 0.9 }, "2029 padrão");
  eq(parametrosDoCenario("2033", nenhuma, aliq), { cbs: 8.8, ibsUf: 14, ibsMun: 3.7, pisCofinsAtivo: false, fatorIcmsSt: 0 }, "2033 padrão");
  eq(parametrosDoCenario("personalizado", nenhuma, aliq), { cbs: 12.5, ibsUf: 1, ibsMun: 0.5, pisCofinsAtivo: false, fatorIcmsSt: 1 }, "personalizado padrão");
  eq(parametrosDoCenario("2033", { 2033: { ibsUf: 10 } }, aliq), { cbs: 8.8, ibsUf: 10, ibsMun: 3.7, pisCofinsAtivo: false, fatorIcmsSt: 0 }, "2033 com mudança só no ibsUf");

  // Mudar, gravar e voltar ao padrão
  const m1 = alterarCenario({}, "2027", { cbs: 5 });
  eq(m1, { 2027: { cbs: 5 } }, "alterar guarda o campo");
  eq(trechoDosCenarios(m1, {}), { cenarios: { 2027: { cbs: 5 } } }, "trecho: só o que mudou");
  eq(alterarCenario(m1, "2027", { cbs: 11.2 }), {}, "voltar ao valor padrão tira o campo e o cenário");
  eq(trechoDosCenarios(alterarCenario(m1, "2027", { cbs: 11.2 }), m1), { cenarios: { 2027: null } }, "voltar ao padrão: null no cenário");
  eq(trechoDosCenarios(voltarAoPadrao(m1, "2027"), m1), { cenarios: { 2027: null } }, "botão Voltar ao padrão: null");
  const m2 = alterarCenario(m1, "2027", { ibsUf: 2 });
  eq(trechoDosCenarios(alterarCenario(m2, "2027", { cbs: 11.2 }), m2), { cenarios: { 2027: { cbs: null } } }, "um campo de volta ao padrão: só ele vai null");
  eq(trechoDosCenarios(m2, m2), { cenarios: {} }, "nada mudou: trecho vazio");
  const c1 = alterarCreditoSimples({}, 35);
  eq(trechoDosCenarios(c1, {}), { cenarios: { creditoSimples: 35 } }, "trecho do crédito do Simples");
  eq(alterarCreditoSimples(c1, 20), {}, "crédito igual ao padrão não é guardado");
  eq(trechoDosCenarios(voltarAoPadrao(c1, "creditoSimples"), c1), { cenarios: { creditoSimples: null } }, "crédito de volta ao padrão: null");
}

// ── 15. Totais da negociação, de ponta a ponta (spec 2026-12-01; Gabriel, 01/12/2026) ──
// O preço depois da reforma de um produto que recebe a sua parte dos totais é o MESMO do produto
// com a bonificação e a verba digitadas à mão. A, B e C (100, 100 e 50 negociadas), 30 un e
// R$ 500 → A recebe 12 un e R$ 2,00/un.
{
  const ajustes = {
    A: { reforma: { qtdComprada: 100, familia: 815 } },
    B: { reforma: { qtdComprada: 100, familia: 815 } },
    C: { reforma: { qtdComprada: 50, familia: 815 } },
  };
  const totais = { 815: { bonificacao: 30, verba: 500 } };
  const comParte = calcularReforma(entrada({ campos: camposComTotais("A", ajustes, totais) }));
  const aMao = calcularReforma(entrada({ campos: { qtdComprada: 100, qtdBonificada: 12, verbaFixa: 2, familia: 815 } }));
  eq(comParte.precoNovo, aMao.precoNovo, "totais: preço depois da reforma com a parte = digitado à mão");
  eq(comParte, aMao, "totais: a memória inteira igual à digitada à mão");
  eq(comParte.rateio, 0.1071428571, "totais: rateio 12 ÷ 112");
  eq(comParte.precoNovo === calcularReforma(entrada()).precoNovo, false, "totais: a parte muda o preço novo");
}

// ── D19 na Reforma (11/12/2026): com o NET digitado, o IPI da base de entrada (V) é sobre o NET ──
//   NET 8 digitado, custo com ST 10, IPI 5%, ICMS de entrada 12% (R = 1,2).
//   Não digitado: V = 10 × 1,05 − 1,2 = 9,3. Digitado: V = 10 + 8 × 5% − 1,2 = 9,2 (o IPI da linha, 0,4).
{
  const pcIpi = { ...percentuais, percIpi: 5 };
  const base = entrada({ percentuais: pcIpi });
  eq(calcularReforma(base).baseEntrada, 9.3, 'D19 Reforma: sem NET digitado, o IPI continua sobre o custo (V = 9,3)');
  const digitado = { ...base, linha: calcular(10, pcIpi, 0, 8) };
  eq(digitado.linha.vlIpi, 0.4, 'D19 Reforma: a linha já tem o IPI sobre o NET');
  eq(calcularReforma(digitado).baseEntrada, 9.2, 'D19 Reforma: com NET digitado, V = custo + NET × IPI − R = 9,2');
  // Com bonificada, o IPI é rateado como o preço: comprada ÷ (comprada + bonificada).
  const campos = { qtdComprada: 100, qtdBonificada: 20 };
  const vSem = calcularReforma({ ...base, campos }).baseEntrada;
  const vCom = calcularReforma({ ...digitado, campos }).baseEntrada;
  eq(Math.abs(vSem - vCom - 2 * 0.05 * 100 / 120) < 1e-6, true, 'D19 Reforma: com bonificada, a diferença é o ST × IPI rateado');
}

console.log(falhas === 0
  ? `✓ sp21 passou (${conferencias} conferências).`
  : `sp21: ${falhas} de ${conferencias} conferências FALHARAM.`);
process.exit(falhas === 0 ? 0 : 1);
