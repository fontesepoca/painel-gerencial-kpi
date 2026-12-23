/**
 * rt26 — o segundo período da comparação, sem navegador e sem API (ESPECIFICACAO_COMPARATIVO §5.1): os atalhos
 * relativos, o segundo período que acompanha o primeiro, o aviso de durações e o que a tela repete da API.
 *
 *   node --experimental-transform-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/9815-rentabilidade/validacao/rt26_periodo_comparado.mjs
 *
 * Nunca chama a API nem o Oracle.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { atalhosDoComparado, avisoDeDuracoes, periodoRelativo, periodoSugerido } from "../../../../client-new-kpi/lib/periodoComparado.ts";
import {
  SEM_COMPARACAO,
  atalhosDaComparacao,
  comparando,
  desligarComparacao,
  escolherComparado,
  ligarComparacao,
  mudarComparado,
  mudarPeriodo,
} from "../../../../client-new-kpi/lib/rentabilidade/pedidoComparado.ts";

let n = 0;
const eq = (achou, esperado, oque) => {
  n++;
  assert.deepEqual(achou, esperado, oque);
};
const ok = (cond, oque) => {
  n++;
  assert.ok(cond, oque);
};
const datas = (p) => (p ? `${p.inicio}..${p.fim}` : null);

// ── As três regras relativas ─────────────────────────────────────────────────────────────
for (const [inicio, fim, regra, esperado, oque] of [
  // Os casos do Dashboard DRE (`dd1_filtros_do_dashboard.mjs`, na test/testes-ian).
  ["2026-07-01", "2026-07-31", "anterior", "2026-06-01..2026-06-30", "um mês inteiro"],
  ["2026-07-01", "2026-09-30", "anterior", "2026-04-01..2026-06-30", "um trimestre"],
  ["2026-01-01", "2026-02-28", "anterior", "2025-11-01..2025-12-31", "dois meses, cruzando o ano"],
  ["2025-12-01", "2026-11-30", "anterior", "2024-12-01..2025-11-30", "doze meses"],
  ["2026-01-10", "2026-02-05", "anterior", "2025-12-14..2026-01-09", "intervalo quebrado: a mesma duração"],
  ["2026-07-01", "2026-07-31", "ano-anterior", "2025-07-01..2025-07-31", "o mesmo mês"],
  ["2024-02-01", "2024-02-29", "ano-anterior", "2023-02-01..2023-02-28", "fevereiro bissexto → 28"],
  ["2025-02-01", "2025-02-28", "ano-anterior", "2024-02-01..2024-02-29", "28 → fevereiro bissexto inteiro"],
  ["2026-03-10", "2026-03-20", "ano-anterior", "2025-03-10..2025-03-20", "dias soltos"],
  // Os exemplos da especificação.
  ["2026-10-15", "2026-11-14", "anterior", "2026-09-14..2026-10-14", "15/10–14/11: 31 dias antes"],
  ["2026-11-01", "2026-11-30", "mes-anterior", "2026-10-01..2026-10-31", "mês inteiro → mês inteiro"],
  ["2026-12-01", "2026-12-22", "mes-anterior", "2026-11-01..2026-11-22", "mês incompleto → os mesmos dias"],
  ["2026-03-15", "2026-03-31", "mes-anterior", "2026-02-15..2026-02-28", "até o último dia que existir"],
  ["2026-03-30", "2026-03-31", "mes-anterior", "2026-02-28..2026-02-28", "os dois dias que não existem viram o último"],
  ["2026-01-05", "2026-01-05", "mes-anterior", "2025-12-05..2025-12-05", "um dia, cruzando o ano"],
  ["2026-10-15", "2026-11-14", "mes-anterior", null, "passa de um mês: o mês anterior não se aplica"],
]) {
  eq(datas(periodoRelativo(inicio, fim, regra)), esperado, `${regra} de ${inicio} a ${fim}: ${oque}`);
}
for (const [inicio, fim, oque] of [
  [null, "2026-11-30", "sem início"],
  ["2026-11-01", null, "sem fim"],
  ["", "", "vazios"],
  ["2026-11-30", "2026-11-01", "invertido"],
]) {
  for (const regra of ["mes-anterior", "anterior", "ano-anterior"]) eq(periodoRelativo(inicio, fim, regra), null, `${regra}: ${oque}`);
}
eq(datas(periodoSugerido("2026-11-01", "2026-11-30")), "2026-10-01..2026-10-31", "sugestão: o mês anterior");
eq(datas(periodoSugerido("2026-07-01", "2026-09-30")), "2026-04-01..2026-06-30", "sugestão com mais de um mês: o período anterior");

// ── O segundo período acompanha o primeiro ───────────────────────────────────────────────
const pedido = {
  filiais: ["7"], inicio: "2026-11-01", fim: "2026-11-30", tipoAnalise: "faturamento", situacaoVenda: [],
  clienteEspecial: "nao", fCont: false, deduzirDevolucao: true, ckt: false, tiposCliente: ["F", "J"], tiposVenda: [1],
  agrupamentos: ["rca"], filtros: {}, limiteGrafico: 10, fornecedorExclusivo: false, comparacao: null,
};
{
  ok(!comparando(pedido) && !comparando({ ...pedido, comparacao: undefined }), "sem comparação, ou sem o campo: período único");
  const ligado = ligarComparacao(pedido);
  eq(ligado.comparacao, { inicio: "2026-10-01", fim: "2026-10-31", regra: "mes-anterior" }, "ligar: o mês anterior");
  eq(pedido.comparacao, null, "o pedido original não muda");
  eq(ligarComparacao(ligado), ligado, "ligar de novo não refaz o segundo período");
  eq(desligarComparacao(ligado).comparacao, null, "desligar: o segundo sai do pedido");

  const trimestre = mudarPeriodo(ligado, { inicio: "2026-07-01", fim: "2026-09-30" });
  eq(datas(trimestre.comparacao), "2026-04-01..2026-06-30", "o primeiro passou de um mês: vale o período anterior");
  eq(datas(mudarPeriodo(trimestre, { inicio: "2026-09-01" }).comparacao), "2026-08-01..2026-08-31", "voltou a um mês: o mês anterior");

  const vazio = ligarComparacao({ ...pedido, inicio: null, fim: null });
  eq(vazio.comparacao, { inicio: null, fim: null, regra: "mes-anterior" }, "ligar sem datas: o segundo fica vazio");
  const meio = mudarPeriodo(vazio, { inicio: "2026-12-01" });
  eq(datas(meio.comparacao), "null..null", "com uma data só, continua vazio");
  eq(datas(mudarPeriodo(meio, { fim: "2026-12-22" }).comparacao), "2026-11-01..2026-11-22", "completou o primeiro: preenche");

  const apagado = mudarPeriodo(ligado, { fim: null });
  eq([apagado.fim, apagado.comparacao], [null, { inicio: null, fim: null, regra: "mes-anterior" }], "apagar uma data do primeiro esvazia o segundo, que continua acompanhando");
  eq(datas(mudarPeriodo(ligado, { inicio: "2026-12-01" }).comparacao), "null..null", "o primeiro invertido no meio da digitação: idem");
  eq(datas(mudarPeriodo(mudarPeriodo(ligado, { fim: null }), { fim: "2026-11-30" }).comparacao), "2026-10-01..2026-10-31", "… e o segundo volta quando o primeiro volta");

  const digitado = mudarComparado(ligado, { inicio: "2026-10-10" });
  eq(digitado.comparacao, { inicio: "2026-10-10", fim: "2026-10-31", regra: "fixo" }, "digitar uma data no segundo o prende");
  eq(mudarPeriodo(digitado, { inicio: "2026-12-01", fim: "2026-12-22" }).comparacao, digitado.comparacao, "… e ele não acompanha mais");

  const ano = escolherComparado(digitado, "2025-11-01", "2025-11-30", "ano-anterior");
  eq(datas(mudarPeriodo(ano, { inicio: "2026-12-01", fim: "2026-12-31" }).comparacao), "2025-12-01..2025-12-31", "atalho relativo volta a acompanhar, pela regra dele");
  const fixo = escolherComparado(ligado, "2025-01-01", "2025-12-31", "ano-passado");
  eq(mudarPeriodo(fixo, { inicio: "2026-12-01", fim: "2026-12-31" }).comparacao, { inicio: "2025-01-01", fim: "2025-12-31", regra: "fixo" }, "atalho fixo não acompanha");
}
// O campo de data manda cada tecla, e a pessoa mexe num campo por vez: o outro continua com a data
// antiga. No mês, o "1" de "12" vale janeiro por um instante; no ano, vêm "0002", "0020" e "0202" antes de
// "2026". O que saiu dessas passagens não pode ficar na tela: sem um primeiro período válido, o segundo
// fica vazio.
{
  const ligado = ligarComparacao(pedido);
  const digitar = (de, campo, valores) => valores.reduce((passos, valor) => {
    passos.push(mudarPeriodo(passos.at(-1) ?? de, { [campo]: valor }));
    return passos;
  }, []);
  const ano = (dia) => ["0002", "0020", "0202", "2026"].map((a) => `${a}-${dia}`);
  const segundos = (passos) => passos.map((x) => datas(x.comparacao));
  const vazio = "null..null";

  const inicio = digitar(ligado, "inicio", ["2026-01-01", "2026-12-01", ...ano("12-01")]);
  eq(segundos(inicio), ["2025-02-01..2025-12-31", vazio, vazio, vazio, vazio, vazio], "digitar o início do mês seguinte: o segundo espera o fim, vazio");
  eq(segundos(digitar(inicio.at(-1), "fim", ["2026-11-03", "2026-11-30", "2026-01-31", "2026-12-31", ...ano("12-31")])),
    [vazio, vazio, vazio, "2026-11-01..2026-11-30", vazio, vazio, vazio, "2026-11-01..2026-11-30"], "… e acerta quando o fim chega");
  eq(segundos(digitar(ligado, "inicio", ano("11-10"))), [vazio, vazio, vazio, "2026-10-10..2026-10-30"], "início no mesmo mês: acerta na última tecla");

  const anoAnterior = escolherComparado(ligado, "2025-11-01", "2025-11-30", "ano-anterior");
  eq(segundos(digitar(anoAnterior, "inicio", ano("11-10"))), [vazio, vazio, vazio, "2025-11-10..2025-11-30"], "idem no mesmo período do ano anterior");
  const preso = mudarComparado(ligado, { inicio: "2026-10-10" });
  eq(segundos(digitar(preso, "inicio", ano("12-01"))), Array(4).fill("2026-10-10..2026-10-31"), "o que a pessoa digitou no segundo não se perde");

  eq(datas(ligarComparacao({ ...pedido, inicio: "0202-11-01" }).comparacao), "null..null", "ligar com o ano pela metade: o segundo fica vazio até ele chegar");
  eq(atalhosDoComparado("0202-12-01", "2026-11-30", []), [], "ano pela metade: nenhum atalho relativo");
  eq(avisoDeDuracoes({ inicio: "0202-12-01", fim: "2026-12-31" }, { inicio: "2026-11-01", fim: "2026-11-30" }), null, "… nem aviso de durações");
}

// ── Os atalhos do segundo período ────────────────────────────────────────────────────────
{
  const hoje = new Date(2026, 11, 22, 10, 0);
  const lista = (p) => atalhosDaComparacao(p, hoje).map((a) => `${a.rotulo}: ${a.dataInicio}..${a.dataFim}`);
  eq(lista({ ...pedido, inicio: "2026-12-01", fim: "2026-12-22" }), [
    "Mês anterior: 2026-11-01..2026-11-22",
    "Período anterior: 2026-11-09..2026-11-30",
    "Mesmo período do ano anterior: 2025-12-01..2025-12-22",
    "Ontem: 2026-12-21..2026-12-21",
    "Mês atual: 2026-12-01..2026-12-22",
    "Mês passado: 2026-11-01..2026-11-30",
    "Últimos 3 meses: 2026-09-01..2026-11-30",
    "Ano passado: 2025-01-01..2025-12-31",
  ], "mês incompleto: os três relativos, e depois os fixos");
  eq(lista(pedido).slice(0, 3), [
    "Mês anterior: 2026-10-01..2026-10-31",
    "Mesmo período do ano anterior: 2025-11-01..2025-11-30",
    "Ontem: 2026-12-21..2026-12-21",
  ], "mês inteiro: o período anterior seria o mesmo mês, e some");
  eq(lista({ ...pedido, inicio: "2026-01-01", fim: "2026-12-31" }).filter((a) => a.includes("2025-01-01..2025-12-31")),
    ["Período anterior: 2025-01-01..2025-12-31"], "ano inteiro: sem repetir o ano anterior nem o Ano passado");
  eq(lista({ ...pedido, inicio: null, fim: null })[0], "Ontem: 2026-12-21..2026-12-21", "sem o primeiro período: só os fixos");
  eq(atalhosDoComparado("2026-11-01", "2026-11-30", []).map((a) => a.id), ["mes-anterior", "ano-anterior"], "sem fixos: só os relativos");
}

// ── O aviso de durações ──────────────────────────────────────────────────────────────────
const p = (inicio, fim) => ({ inicio, fim });
eq(avisoDeDuracoes(p("2026-12-01", "2026-12-22"), p("2026-11-01", "2026-11-30")),
  "Os períodos têm durações diferentes: 22 dias contra 30.", "22 contra 30");
eq(avisoDeDuracoes(p("2026-12-01", "2026-12-01"), p("2026-11-01", "2026-11-30")),
  "Os períodos têm durações diferentes: 1 dia contra 30.", "um dia, no singular");
eq(avisoDeDuracoes(p("2026-11-01", "2026-11-30"), p("2026-10-01", "2026-10-31")), null, "meses inteiros em igual número: sem aviso");
eq(avisoDeDuracoes(p("2026-07-01", "2026-09-30"), p("2026-04-01", "2026-06-30")), null, "trimestre contra trimestre: idem");
ok(avisoDeDuracoes(p("2026-07-01", "2026-09-30"), p("2026-11-01", "2026-11-30")) !== null, "três meses contra um: avisa");
eq(avisoDeDuracoes(p("2026-12-01", "2026-12-22"), p("2026-11-09", "2026-11-30")), null, "a mesma duração: sem aviso");
eq(avisoDeDuracoes(p("2026-12-01", null), p("2026-11-09", "2026-11-30")), null, "falta uma data: sem aviso");
eq(avisoDeDuracoes(p("2026-12-22", "2026-12-01"), p("2026-11-09", "2026-11-30")), null, "invertido: sem aviso (a recusa é outra)");

// ── O que a tela repete da API ───────────────────────────────────────────────────────────
{
  const aqui = path.dirname(fileURLToPath(import.meta.url));
  const catalogo = path.resolve(aqui, "../../../../api-new-kpi/Application/Features/Rentabilidade/CatalogoDeDimensoes.cs");
  const dimensoes = readFileSync(catalogo, "utf8");
  const constantes = Object.fromEntries([...dimensoes.matchAll(/public const string (\w+) = "(\w+)";/g)].map((m) => [m[1], m[2]]));
  const corpo = /SemComparacao \{ get; \} =[^{]*\{([^}]*)\}/.exec(dimensoes)?.[1] ?? "";
  eq([...corpo.matchAll(/\w+/g)].map((m) => constantes[m[0]]).sort(), [...SEM_COMPARACAO].sort(), "as dimensões sem comparação são as da API");
}

console.log(`✓ rt26 passou — ${n} conferências`);
