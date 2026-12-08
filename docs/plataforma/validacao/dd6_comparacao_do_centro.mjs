/**
 * dd6 — o que mudou dentro de um centro de custo, entre o período principal e a base (08/12/2026).
 *
 *   node --experimental-strip-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/plataforma/validacao/dd6_comparacao_do_centro.mjs
 *
 * Os lançamentos do centro nos dois períodos são agrupados por subcentro e conta, casados PELO
 * NOME normalizado (decisão do Gabriel: conta renumerada com o mesmo nome é a mesma conta), e
 * classificados. QUALQUER diferença conta como subiu/caiu — estável só o idêntico ao centavo.
 */
import { compararCentro, normalizarNome } from "../../../client-new-kpi/lib/dashboardDre/compararCentro.ts";

let falhas = 0;
let n = 0;
function afirmar(ok, oque, detalhe = "") {
  n++;
  console.log(`  ${ok ? "ok   " : "FALHA"} ${oque}${detalhe ? "   " + detalhe : ""}`);
  if (!ok) falhas++;
}

const l = (centro, conta, valor, codConta = 1, codCentro = "1") => ({
  descCentroCusto: centro, codCentroCusto: codCentro, conta, codConta, vPago: valor,
});

console.log("\n══ dd6 — comparação dentro do centro de custo ══\n");

// Nome normalizado.
afirmar(normalizarNome("  Manutenção   de Veículos ") === "MANUTENCAO DE VEICULOS", "sem acento, maiúscula, espaços únicos");
afirmar(normalizarNome(null) === "", "nulo vira vazio");

const atual = [
  l("FROTA", "Combustível", 1000),
  l("FROTA", "Combustível", 500.1),
  l("FROTA", "PEDÁGIO", 300, 7),              // só no atual → nova
  l("FROTA", "Manutencao de veiculos", 800, 9), // código 9 aqui…
  l("FROTA", "Seguro", 200),
  l("ADM", "Aluguel", 5000),
];
const base = [
  l("Frota", "COMBUSTIVEL", 1200),             // mesmo nome, outra grafia → casa
  l("FROTA", "Manutenção de Veículos", 800, 4), // …código 4 na base: casa pelo nome
  l("FROTA", "Seguro", 200.0),
  l("FROTA", "Multas", 150),                   // só na base → saiu
  l("ADM", "Aluguel", 5000.01),
];

const r = compararCentro(atual, base);
const item = (centro, conta) =>
  r.itens.find((i) => normalizarNome(i.centro) === normalizarNome(centro) && normalizarNome(i.conta) === normalizarNome(conta));

const comb = item("FROTA", "Combustível");
afirmar(comb?.atual === 1500.1 && comb?.base === 1200 && comb?.situacao === "subiu",
  "grafias diferentes do mesmo nome casam; 1.500,10 contra 1.200 subiu", JSON.stringify(comb));
afirmar(Math.abs(comb.delta - 300.1) < 1e-9 && comb.lancamentosAtual === 2, "delta em centavos exatos e contagem de lançamentos");

afirmar(item("FROTA", "Pedágio")?.situacao === "nova" && item("FROTA", "Pedágio")?.base === 0, "só no principal: nova");
afirmar(item("FROTA", "Multas")?.situacao === "saiu" && item("FROTA", "Multas")?.atual === 0, "só na base: saiu");

const manut = item("FROTA", "Manutenção de Veículos");
afirmar(manut?.situacao === "estavel" && manut?.codigos.join(",") === "4,9",
  "renumerada com o mesmo nome: a mesma conta, os dois códigos guardados", JSON.stringify(manut?.codigos));
afirmar(item("FROTA", "Seguro")?.situacao === "estavel", "idêntico ao centavo: estável");
afirmar(item("ADM", "Aluguel")?.situacao === "caiu", "1 centavo a menos já é caiu (qualquer diferença)");

// Ordem: maior diferença primeiro; estáveis por último.
const ordem = r.itens.map((i) => i.situacao);
afirmar(ordem.indexOf("estavel") > ordem.lastIndexOf("subiu") && ordem.indexOf("estavel") > ordem.lastIndexOf("nova"),
  "estáveis vão para o fim", ordem.join(","));
afirmar(normalizarNome(r.itens[0].conta) === "PEDAGIO" || normalizarNome(r.itens[0].conta) === "COMBUSTIVEL",
  "a primeira é a de maior diferença absoluta (pedágio 300 ou combustível 300,10)", r.itens[0].conta);
afirmar(normalizarNome(r.itens[0].conta) === "COMBUSTIVEL", "300,10 vem antes de 300");

// Resumo e subcentros.
afirmar(r.resumo.nova === 1 && r.resumo.saiu === 1 && r.resumo.subiu === 1 && r.resumo.caiu === 1 && r.resumo.estavel === 2,
  "resumo por situação", JSON.stringify(r.resumo));
const frota = r.subcentros.find((s) => normalizarNome(s.nome) === "FROTA");
afirmar(frota && Math.abs(frota.atual - 2800.1) < 1e-9 && frota.base === 2350 && frota.situacao === "subiu",
  "subcentro FROTA: soma dos dois lados e a situação dele", JSON.stringify(frota));
afirmar(r.totalAtual === 7800.1 && r.totalBase === 7350.01, "totais do centro", `${r.totalAtual} / ${r.totalBase}`);

// Sem centro / sem conta não somem.
const semNome = compararCentro([l(null, null, 10)], []);
afirmar(semNome.itens[0]?.centro === "(sem centro de custo)" && semNome.itens[0]?.conta === "(sem conta)",
  "lançamento sem centro ou conta aparece com rótulo explícito");

afirmar(compararCentro([], []).itens.length === 0, "nada nos dois lados: lista vazia");

// Com dados reais (08/12/2026): o vPago da despesa vem NEGATIVO — a DRE soma despesas. Sem
// `comoGasto`, um gasto maior em módulo saía como "caiu".
const gasto = compararCentro([l("FROTA", "Frete", -150), l("FROTA", "Frete", 20)], [l("FROTA", "Frete", -100)], { comoGasto: true });
afirmar(gasto.itens[0]?.atual === 130 && gasto.itens[0]?.base === 100 && gasto.itens[0]?.situacao === "subiu",
  "comoGasto: despesa negativa vira gasto em módulo, o estorno abate", JSON.stringify(gasto.itens[0]));
afirmar(gasto.totalAtual === 130 && gasto.subcentros[0]?.situacao === "subiu", "comoGasto vale também para totais e subcentros");

// Lançamento e estorno que se anulam não são presença: eram dezenas de "saiu" com R$ 0,00.
const anulados = compararCentro(
  [l("FROTA", "Pedágio", 50)],
  [l("PLACA X", "Pedágio", 80), l("PLACA X", "Pedágio", -80), l("FROTA", "Multas", 0)],
);
afirmar(!anulados.itens.some((i) => normalizarNome(i.centro) === "PLACA X") && !anulados.itens.some((i) => i.conta === "Multas"),
  "soma zero nos dois lados: fora da lista", anulados.itens.map((i) => `${i.centro}/${i.conta}`).join(","));
afirmar(!anulados.subcentros.some((s) => s.nome === "PLACA X"), "…e fora dos subcentros");
afirmar(anulados.itens[0]?.situacao === "nova" && anulados.resumo.saiu === 0, "o que sobra é classificado normalmente");
const zeraNaBase = compararCentro([l("FROTA", "Seguro", 90)], [l("FROTA", "Seguro", 40), l("FROTA", "Seguro", -40)]);
afirmar(zeraNaBase.itens[0]?.situacao === "nova", "zerada na base e com valor no principal: nova");

console.log(falhas === 0 ? `\n✓ dd6 passou — ${n} conferências\n` : `\n✗ ${falhas} falha(s) de ${n}\n`);
process.exit(falhas === 0 ? 0 : 1);
