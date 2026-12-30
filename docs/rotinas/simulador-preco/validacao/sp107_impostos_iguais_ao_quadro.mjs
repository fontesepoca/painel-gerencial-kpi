/**
 * sp107: os impostos da grade (Entrada, Custo e Saída) são os do quadro — spec
 * 2026-12-28-simulador-impostos-iguais-ao-quadro. A conta mora em `client-new-kpi/lib/impostosDaLinha.ts`,
 * e a grade e a memória de cálculo do quadro leem dela.
 *
 * Casos feitos à mão, sem banco e sem rede. Antes da mudança, a grade mostrava a conta do SQL (a de antes
 * da Reforma): sem bonificação, sem verba e com a CBS cheia dentro do índice.
 *
 *   node --experimental-strip-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs \
 *     docs/rotinas/simulador-preco/validacao/sp107_impostos_iguais_ao_quadro.mjs
 */
import { readFileSync } from "node:fs";
import { MENSAGEM_INDISPONIVEL, reformaDaLinha } from "@/lib/reformaDaLinha.ts";
import { calcular, chaveRtc } from "@/lib/simuladorPreco.ts";
import { COLUNAS_DA_GRADE, GRUPOS_DA_GRADE } from "@/lib/colunasDaGrade.ts";
import { GRUPOS_RECOLHIVEIS } from "@/lib/gruposRecolhiveis.ts";
import { dicasDosImpostos, impostosDaLinha, impostosDoProdutoNovo, motivoSemConta } from "@/lib/impostosDaLinha.ts";

let conferencias = 0;
let falhas = 0;
function eq(obtido, esperado, descricao) {
  conferencias++;
  if (JSON.stringify(obtido) !== JSON.stringify(esperado)) {
    falhas++;
    console.log(`FALHA  ${descricao}\n       esperado ${JSON.stringify(esperado)}, veio ${JSON.stringify(obtido)}`);
  }
}
const ok = (cond, descricao) => eq(!!cond, true, descricao);
/** Igual até a 6ª casa, a do cálculo. A tela mostra 4. */
function perto(obtido, esperado, descricao) {
  conferencias++;
  if (typeof obtido !== "number" || Math.abs(obtido - esperado) > 0.000001) {
    falhas++;
    console.log(`FALHA  ${descricao}\n       esperado ${esperado}, veio ${obtido}`);
  }
}

const pc = {
  percIpi: 5, percIcmsEnt: 12, percBaseRedEnt: 0, perPis: 1.65, perCofins: 7.6,
  percFreteFob: 2, percCbs: 0.9, margem: 20, percIcmsSaid: 18,
};
const NCM = "33061000";
/** A linha na Reforma, pelo mesmo caminho da tela. */
function reforma({ preco = 10, st = 1, percentuais = pc, campos = {}, cst = "200", reducao = 60, simples = "N", cenario = "2026", flag = false, aliquota, contexto = {}, produto = {} } = {}) {
  const t = (nominal) => ({ aliquota: nominal, reducao });
  const a = {
    ncm: NCM, cst, cClassTrib: "200035", estado: "CALCULADO",
    cbs: t(0.9), ibsUf: t(0.1), ibsMun: t(0), fundamento: null, erro: null, ...aliquota,
  };
  return reformaDaLinha(
    { produto: { ncm: NCM, cst, cClassTrib: "200035", simplesNacional: simples, ...produto }, linha: calcular(preco, percentuais, st), percentuais, st, campos },
    {
      cenario, mudancas: {}, creditoSimples: 20, icmsSobreCbs: flag,
      porChave: new Map([[chaveRtc(NCM, cst, "200035"), a]]), carregando: false, disponivel: true, ...contexto,
    },
  );
}

// ── 1. O caso à mão: 100 compradas + 25 bonificadas (fator 0,8), verba 5% NET + 0,10 ──
//   N = 8 · IPI 0,4 · frete 0,16 · ICMS 1,2 × 0,8 = 0,96 · PIS 0,1452 × 0,8 · COFINS 0,6688 × 0,8
//   V = 6,9488 · base do crédito = V sem o IPI = 6,5488 (28/12/2026, sp108; até então era a V)
//   CBS 0,36% = 0,02357568 · IBS 0,04% = 0,00261952 · NET = 6,9226048
//   verba = 0,34613024 + 0,1 · AD = 6,47647456 · índice = 1 − 0,2 − 0,18 − 0,0925 = 0,5275
//   CMV = 12,27767689…
const comTudo = { qtdComprada: 100, qtdBonificada: 25, verbaPct: 5, baseVerba: "NET", verbaFixa: 0.1 };
{
  const r = reforma({ campos: comTudo });
  eq(r.caso, "calculado", "o caso à mão calcula");
  const i = impostosDaLinha(r);
  perto(i.entrada.ipi.valor, 0.4, "Entrada: IPI com a bonificação rateada");
  perto(i.entrada.icms.valor, 0.96, "Entrada: ICMS com a bonificação rateada (era 1,2)");
  perto(i.entrada.pis.valor, 0.11616, "Entrada: PIS");
  perto(i.entrada.cofins.valor, 0.53504, "Entrada: COFINS");
  perto(i.entrada.frete.valor, 0.16, "Entrada: frete sobre o preço médio");
  perto(i.entrada.total, 6.9488, "Entrada: Totalizador = custo após créditos antigos (V)");
  eq([i.entrada.ipi.pct, i.entrada.icms.pct, i.entrada.pis.pct, i.entrada.cofins.pct, i.entrada.frete.pct], [5, 12, 1.65, 7.6, 2], "Entrada: as alíquotas");
  perto(i.custo.cbs.valor, 0.02357568, "Custo: crédito de CBS (W)");
  perto(i.custo.cbs.pct, 0.36, "Custo: a CBS com a redução da Receita, e não os 0,9% do SQL");
  perto(i.custo.ibs.valor, 0.00261952, "Custo: crédito de IBS");
  perto(i.custo.ibs.pct, 0.04, "Custo: IBS com a redução");
  perto(i.custo.verba.valor, 0.44613024, "Custo: verba (AC)");
  eq(i.custo.verba.pct, 5, "Custo: o % da verba");
  perto(i.custo.total, 6.47647456, "Custo: Totalizador = custo líquido (AD)");
  perto(i.saida.margem.valor, 2.45553538, "Saída: margem sobre o CMV novo");
  perto(i.saida.icms.valor, 2.20998184, "Saída: ICMS");
  perto(i.saida.pis.valor, 0.20258167, "Saída: PIS");
  perto(i.saida.cofins.valor, 0.93310344, "Saída: COFINS");
  perto(i.saida.indice, 0.5275, "Saída: índice (AI), sem a CBS");
  perto(i.saida.cmv, 12.27767689, "Saída: CMV = preço base (AJ)");
  perto(r.prFinal, calcular(10, pc, 1).prFinal, "o Preço antes reforma continua o da conta do SQL");
}

// ── 2. As três somas fecham em todas as combinações, e cada total é o passo do quadro ──
const semImposto = { ...pc, percIpi: 0, percIcmsEnt: 25, perPis: 0, perCofins: 0, percFreteFob: 0, margem: 17, percIcmsSaid: 12 };
const NEGOCIACOES = [
  {}, { qtdComprada: 72000, qtdBonificada: 10 }, { qtdComprada: 72000, qtdBonificada: 7200 }, comTudo,
  { qtdComprada: 100, qtdBonificada: 25, bonifGeraCredito: true }, { verbaPct: 3, baseVerba: "GROSS" },
];
for (const [nome, percentuais] of [["com tudo", pc], ["só ICMS", semImposto]])
  for (const cenario of ["2026", "2027", "2029", "2033"])
    for (const flag of [false, true])
      for (const simples of ["N", "S"])
        for (const campos of NEGOCIACOES) {
          const rot = [nome, cenario, flag ? "ICMS sobre a CBS" : "", simples, JSON.stringify(campos)].join(" · ");
          const r = reforma({ percentuais, cenario, flag, simples, campos });
          const i = impostosDaLinha(r);
          const { resultado: x } = r;
          const v = (p) => p.valor;
          perto(x.precoMedio + v(i.entrada.ipi) + v(i.entrada.frete) - v(i.entrada.icms) - v(i.entrada.pis) - v(i.entrada.cofins), i.entrada.total, `Entrada fecha: ${rot}`);
          perto(i.entrada.total - v(i.custo.cbs) - v(i.custo.ibs) - v(i.custo.verba), i.custo.total, `Custo fecha: ${rot}`);
          perto(i.custo.total + v(i.saida.margem) + v(i.saida.icms) + v(i.saida.pis) + v(i.saida.cofins), i.saida.cmv, `Saída fecha: ${rot}`);
          eq([i.entrada.total, i.custo.total, i.saida.cmv], [x.baseEntrada, x.custoLiquido, x.precoBase], `os totais são V, AD e AJ do quadro: ${rot}`);
        }

// ── 3. O cenário manda (I4): em 2033 o ICMS acaba; de 2027 em diante, PIS e COFINS também ──
{
  const i = impostosDaLinha(reforma({ cenario: "2033", campos: comTudo }));
  eq([i.entrada.icms.valor, i.entrada.icms.pct, i.saida.icms.valor, i.saida.icms.pct], [0, 0, 0, 0], "2033: ICMS de entrada e de saída zerados");
  const j = impostosDaLinha(reforma({ cenario: "2027", campos: comTudo }));
  eq([j.entrada.pis.valor, j.entrada.cofins.valor, j.saida.pis.valor, j.saida.cofins.valor, j.saida.pis.pct], [0, 0, 0, 0, 0], "2027: PIS e COFINS zerados");
  ok(j.entrada.icms.valor > 0, "2027: o ICMS continua");
}

// ── 4. Fornecedor do Simples: sem crédito de ICMS, como no quadro ──
{
  const i = impostosDaLinha(reforma({ simples: "S" }));
  eq([i.entrada.icms.valor, i.entrada.icms.pct], [0, 0], "Simples: o crédito de ICMS é zero, com a alíquota 0%");
  ok(i.custo.cbs.valor > 0, "Simples: crédito parcial de CBS");
}

// ── 5. ICMS sobre a CBS (I8): a margem junta a base e o ajuste, e o índice é o D ──
{
  const r = reforma({ cenario: "2027", flag: true });
  const i = impostosDaLinha(r);
  ok(r.resultado.icmsSobreCbs, "a flag vale em 2027");
  perto(i.saida.margem.valor, r.resultado.margemBase + r.resultado.ajusteMg, "a margem é a base mais o ajuste SEF/MG");
  perto(i.saida.indice, r.resultado.denominador, "o índice é o D do quadro");
  eq(i.saida.indiceEhD, true, "e a célula sabe disso, para explicar na dica");
  eq(impostosDaLinha(reforma()).saida.indiceEhD, false, "sem a flag, é o índice de sempre");
}

// ── 6. Sem a conta da Reforma (I5): "—" nos três grupos, com o motivo ──
{
  const semCadastro = reforma({ produto: { ncm: null } });
  const carregando = reforma({ contexto: { porChave: new Map(), carregando: true } });
  const indisponivel = reforma({ contexto: { porChave: new Map(), disponivel: false } });
  const semResposta = reforma({ contexto: { porChave: new Map() } });
  const inconsistencia = reforma({ aliquota: { estado: "INCONSISTENCIA_ENTRADA", cbs: null, ibsUf: null, ibsMun: null, erro: { codigo: "REG-011", mensagem: "Classe não vale para o NCM" } } });
  for (const [r, caso] of [[semCadastro, "semCadastro"], [carregando, "carregando"], [indisponivel, "indisponivel"], [semResposta, "semResposta"], [inconsistencia, "inconsistencia"]]) {
    eq(r.caso, caso, `o caso ${caso}`);
    eq(impostosDaLinha(r), null, `${caso}: sem conta, sem voltar à conta antiga`);
    ok((motivoSemConta(r) ?? "").length > 10, `${caso}: tem motivo para a dica`);
  }
  eq(motivoSemConta(indisponivel), MENSAGEM_INDISPONIVEL, "indisponível: a mesma mensagem do grupo Reforma");
  eq(motivoSemConta(inconsistencia), "Classe não vale para o NCM", "inconsistência: a mensagem da Receita");
  eq(motivoSemConta(reforma()), undefined, "com a conta e com preço: sem motivo");
}

// ── 7. Com a conta, mas sem preço (I6): vai até onde dá ──
{
  const semCusto = impostosDaLinha(reforma({ preco: 0 }));
  eq([semCusto.entrada.total, semCusto.saida.cmv, semCusto.saida.margem.valor], [0, null, null], "sem custo: Entrada zerada, Saída vazia");
  ok(motivoSemConta(reforma({ preco: 0 })).length > 10, "sem custo: a dica diz por quê");
  const semBase = impostosDaLinha(reforma({ campos: { verbaPct: 5 } }));
  ok(semBase.custo.cbs.valor > 0, "verba % sem base: a CBS aparece");
  eq([semBase.custo.verba.valor, semBase.custo.total, semBase.saida.cmv], [null, null, null], "verba % sem base: da verba em diante, vazio");
  const cheio = impostosDaLinha(reforma({ percentuais: { ...pc, margem: 90 } }));
  ok(cheio.custo.total > 0 && cheio.saida.cmv === null && cheio.saida.indice < 0, "impostos + margem ≥ 100%: custo e índice à vista, sem CMV");
}

// ── 8. Produto novo (I7): a conta antiga, igual ao quadro dele, e sem IBS nem Verba ──
{
  const l = calcular(10, pc, 1);
  const p = { ...l, percIcmCusto: l.percIcmCusto };
  const i = impostosDoProdutoNovo(p, pc);
  eq([i.entrada.icms.valor, i.entrada.total, i.custo.cbs.valor, i.custo.cbs.pct, i.custo.total, i.saida.cmv, i.saida.indice],
    [l.vlIcmsEnt, l.custoAntesCbs, l.vlCbs, 0.9, l.custoCalc, l.prFuturo, l.indice], "produto novo: os números do SQL, como no quadro dele");
  eq([i.custo.ibs.valor, i.custo.verba.valor], [null, null], "produto novo: IBS e Verba vazios");
  const semPreco = impostosDoProdutoNovo({ ...p, indice: -0.1 }, pc);
  eq([semPreco.saida.cmv, semPreco.saida.margem.valor], [null, null], "produto novo com índice ≤ 0: sem CMV e sem valores de saída");
}

// ── 9. As colunas: Custo com 4 (a Base CBS saiu), e tudo depois anda uma casa (mais duas com as Camadas e os Paletes, sp109, e mais três com o Sell in, o Sell out e a Verba total, sp116) ──
eq(COLUNAS_DA_GRADE.filter((c) => c.grupo === "custo").map((c) => [c.posicao, c.id, c.rotulo]),
  [[46, "cbs", "CBS"], [47, "ibsCredito", "IBS"], [48, "verbaAbatida", "Verba"], [49, "totalCusto", "Totalizador"]], "Custo: CBS, IBS, Verba e Totalizador");
eq(["saida", "reforma", "preco"].map((id) => { const g = GRUPOS_DA_GRADE.find((x) => x.id === id); return [g.primeira, g.ultima]; }), [[50, 55], [56, 64], [65, 69]], "Saída, Reforma e Preço logo depois do Custo");
eq(["custo", "saida", "reforma", "preco"].map((id) => { const g = GRUPOS_RECOLHIVEIS.find((x) => x.id === id); return [g.primeira, g.colunas, g.fica]; }),
  [[46, 4, "ultima"], [50, 6, "ultima"], [56, 9, 61], [65, 5, "ultima"]], "encolhidos: ficam os Totalizadores, a Alíquota efetiva e o Preço sugerido sistema");
const css = readFileSync("client-new-kpi/app/globals.css", "utf8");
eq((css.match(/\.tabela-simulador [^{]*nth-child\(n \+ 46\):nth-child\(-n \+ 49\)/g) ?? []).length, 4, "a faixa vermelha cobre as 4 do Custo, nos dois temas");
eq((css.match(/\.tabela-simulador [^{]*nth-child\(n \+ 50\):nth-child\(-n \+ 55\)/g) ?? []).length, 4, "a faixa azul cobre as 6 da Saída, nos dois temas");

// ── 10. Um lugar só: a grade e o quadro leem de `impostosDaLinha`, e as dicas explicam a conta nova ──
const semComentarios = (arquivo) => readFileSync(arquivo, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const grade = semComentarios("client-new-kpi/components/simulador-preco/TabelaSimulador.tsx");
const quadro = semComentarios("client-new-kpi/components/simulador-preco/MemoriaReforma.tsx");
ok(grade.includes("impostosDaLinha(reforma)"), "a grade usa impostosDaLinha");
ok(quadro.includes("impostosDaLinha(reforma)"), "o quadro usa impostosDaLinha");
for (const campo of ["vlIpi", "vlIcmsEnt", "vlPisEnt", "vlCofinsEnt", "vlFreteFobEnt", "custoAntesCbs", "baseCbs", "vlCbs", "custoCalc"])
  ok(!grade.includes(`"${campo}"`), `a grade não lê mais ${campo} da conta antiga`);
ok(grade.includes('vl("prFinal")'), "o Preço antes reforma continua na conta antiga");
const dicas = dicasDosImpostos("2026 Oficial RFB");
for (const [id, texto] of Object.entries(dicas)) {
  ok(texto.length > 20, `${id}: tem dica`);
  ok(!/CUSTO_|BASE_CBS|PR_FUTURO|do SQL/.test(texto), `${id}: a dica não cita os nomes do SQL`);
}
for (const id of ["ipi", "icmsEnt", "totalEntrada", "cbs", "ibsCredito", "verbaAbatida", "totalCusto", "margem", "icmsSaida", "indice", "cmv"])
  ok(dicas[id]?.includes("2026 Oficial RFB"), `${id}: a dica diz o cenário`);
ok(/não sai/.test(dicas.precoAntes), "a dica do Preço antes reforma avisa que ele não sai dos grupos ao lado");

console.log(falhas === 0 ? `OK: ${conferencias} conferências` : `${falhas} falha(s) em ${conferencias} conferências`);
process.exit(falhas === 0 ? 0 : 1);
