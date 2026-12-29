/**
 * rt22 — o gráfico da Rentabilidade, sem navegador e sem API (tarefa 22): quais barras saem
 * (`barras`: só com menos de dois agrupamentos, as N maiores pela RL, rotuladas pela descrição
 * da dimensão), a escala do eixo com as marcas redondas (`escalaDoEixo`) e os valores
 * abreviados em pt-BR (`abreviar`).
 *
 * Usa a exportação REAL do R01 (275 RCAs, o cenário do gráfico impresso no R57) como massa.
 *
 *   node --experimental-transform-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/9815-rentabilidade/validacao/rt22_grafico.mjs
 *
 * Nunca chama a API nem o Oracle.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { abreviar, barras as barrasDas, escalaDoEixo } from "../../../../client-new-kpi/lib/rentabilidade/grafico.ts";
import { emListas, guardado } from "./_linhas.mjs";

let n = 0;
const eq = (achou, esperado, oque) => {
  n++;
  assert.deepEqual(achou, esperado, oque);
};
const ok = (cond, oque) => {
  n++;
  assert.ok(cond, oque);
};

const texto = (chave) => ({ chave, rotulo: chave, tipo: "texto", casas: 0 });
const RL = { chave: "RECEITA_LIQUIDA", rotulo: "Receita Líq.", tipo: "valor", casas: 2 };
const RB = { chave: "RECEITA_BRUTA", rotulo: "Receita Bruta", tipo: "valor", casas: 2 };
const resultado = (agrupamentos, colunas, linhas, comparacao = null) =>
  guardado({
    colunas,
    linhas,
    rodape: colunas.map(() => null),
    percentualDespesas: null,
    estoqueApuradoEm: null,
    filtroAplicado: { agrupamentos, limiteGrafico: 10 },
    base: { id: "epoca", rotulo: "Época" },
    comparacao,
  });
/** As barras com todas as linhas em exibição; `posicoes` diz outras. */
const barras = (r, limite, posicoes = Uint32Array.from({ length: r.linhas.total }, (_, l) => l)) => barrasDas(r, limite, posicoes);

// ── um agrupamento: R01 real, 275 RCAs, limite 10 ──────────────────────────────────────────
const aqui = path.dirname(fileURLToPath(import.meta.url));
const tsv = readFileSync(path.join(aqui, "../referencia-oficial/R01/export.tsv"), "utf8")
  .split(/\r?\n/)
  .filter((l) => l !== "");
const cab = tsv[0].split("\t");
const [iCod, iNome, iRl] = ["CODRCA", "RCA", "Receita Líq."].map((c) => cab.indexOf(c));
// A última linha da exportação é o total (sem código).
const dados = tsv.slice(1).map((l) => l.split("\t")).filter((c) => c[iCod] !== "");
// Embaralhadas (de trás para a frente): a ordem das barras não pode depender da ordem de chegada.
const linhas = dados.map((c) => [Number(c[iCod]), c[iNome], 0, Number(c[iRl])]).reverse();
eq(linhas.length, 275, "o R01 tem 275 RCAs");

const r01 = resultado(["rca"], [texto("CODRCA"), texto("RCA"), RB, RL], linhas);
const dez = barras(r01, 10);
eq(dez.length, 10, "limite 10 → 10 barras");
ok(
  dez.every((b, i) => i === 0 || dez[i - 1].valor >= b.valor),
  "em ordem decrescente",
);
const esperadas = dados
  .map((c) => Number(c[iRl]))
  .sort((a, b) => b - a)
  .slice(0, 10);
eq(dez.map((b) => b.valor), esperadas, "as 10 maiores RL das 275");
eq(dez[0], { rotulo: "WAGNER LUIZ PACHECO- DIST.CAPITAL", valor: 3624679.879413 }, "rótulo é a descrição, não o código");
eq(emListas(r01.linhas), linhas, "as linhas do resultado não foram reordenadas");
{
  // A ordem da grade não escolhe as barras; as linhas em exibição, sim (o filtro pelo título da coluna vem depois, e só as encurta).
  const aoContrario = Uint32Array.from({ length: 275 }, (_, l) => 274 - l);
  eq(barras(r01, 10, aoContrario), dez, "outra ordem na grade: as mesmas dez");
  const semAsDez = aoContrario.filter((l) => !dez.some((b) => b.valor === r01.linhas.colunas[3].valor(l)));
  eq(barras(r01, 1, semAsDez)[0].valor, dados.map((c) => Number(c[iRl])).sort((a, b) => b - a)[10], "sem as dez maiores à vista: a 11ª");
  const empate = resultado(["rca"], [texto("RCA"), RL], [["A", 5], ["B", 7], ["C", 5], ["D", 5]]);
  eq(barras(empate, 3, Uint32Array.of(3, 2, 1, 0)).map((b) => b.rotulo), ["B", "A", "C"], "no empate, a que a API mandou antes, seja qual for a ordem da grade");
}

// ── a comparação de períodos: duas colunas por item ─────────────────────────────────────────
{
  const comparada = resultado(["rca"], [texto("CODRCA"), texto("RCA"), RB, RL], [[1, "ANA", 9, 50], [2, "BIA", 9, 70], [3, "CAIO", 9, 0], [4, "DUDA", 9, -5]],
    { linhas: [[8, 60], [8, 0], [8, 900], [8, 7]], rodape: [32, 967], percentualDespesas: null, estoqueApuradoEm: null });
  eq(barras(comparada, 3), [
    { rotulo: "BIA", valor: 70, comparado: 0 },
    { rotulo: "ANA", valor: 50, comparado: 60 },
    { rotulo: "CAIO", valor: 0, comparado: 900 },
  ], "as maiores do período principal, cada uma com a RL do comparado (a segunda métrica dele)");
  ok(!("comparado" in dez[0]), "num período só, a barra não tem o segundo valor");
}

// ── dois ou mais agrupamentos ──────────────────────────────────────────────────────────────
const dois = resultado(["filial", "rca"], [texto("CODFILIAL"), texto("CODRCA"), texto("RCA"), RL], [["7", 1, "A", 5]]);
eq(barras(dois, 10), null, "dois agrupamentos → null");
eq(barras(resultado(["filial", "rca", "produto"], [RL], []), 10), null, "três → null, mesmo sem linhas");

// ── zero linhas e limites ──────────────────────────────────────────────────────────────────
eq(barras(resultado(["rca"], [texto("CODRCA"), texto("RCA"), RL], []), 10), [], "zero linhas → []");
eq(barras(r01, 0), [], "limite 0 → nenhuma barra");
// O limite é o do pedido de agora, passado pela página, e não o do `filtroAplicado` (10): mudar
// "Colunas no gráfico" redesenha sem apurar de novo.
eq(barras(r01, 25).length, 25, "limite 25 com o filtroAplicado em 10 → 25 barras");
{
  const ler = (arquivo) => readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "../../../../client-new-kpi/app/rentabilidade", arquivo), "utf8");
  ok(!ler("GraficoDeColunas.tsx").includes("filtroAplicado.limiteGrafico"), "o gráfico não lê o limite do resultado");
  ok(ler("page.tsx").includes("limiteDoGrafico={pedido.limiteGrafico}"), "a página passa o limite do pedido de agora");
}
eq(barras(r01, 1000).length, 275, "limite maior que as linhas → todas");

// ── o rótulo ───────────────────────────────────────────────────────────────────────────────
const um = (colunas, linha) => barras(resultado(["x"], [...colunas, RL], [[...linha, 1]]), 10)[0].rotulo;
eq(um([texto("CODMOTIVO"), texto("MOTIVO"), texto("CULPARCA")], [3, "AVARIA", "S"]), "AVARIA", "Motivo: a 2ª coluna");
eq(um([texto("CODFILIAL")], ["7"]), "7", "dimensão de uma coluna: ela mesma");
eq(um([texto("DATA")], ["2026-11-30"]), "30/11/2026", "data no formato da grade");
eq(um([texto("PERCICM")], [4.5]), "4,5", "decimal com vírgula");
eq(um([texto("CODRCA"), texto("RCA")], [6890, null]), "6890", "sem descrição: o código");
eq(um([texto("CODRCA"), texto("RCA")], [6890, "  "]), "6890", "descrição em branco: o código");
eq(um([texto("BAIRROENT")], [null]), "(sem descrição)", "sem nada");

// ── negativos (o "só devolução") e RL ausente ──────────────────────────────────────────────
const dev = resultado(["rca"], [texto("RCA"), RL], [["A", -500], ["B", -10], ["C", null], ["D", -90]]);
eq(
  barras(dev, 10),
  [
    { rotulo: "B", valor: -10 },
    { rotulo: "D", valor: -90 },
    { rotulo: "A", valor: -500 },
  ],
  "RL negativa: decrescente como o ORDER BY da 9815; linha sem RL fica de fora",
);
eq(barras(resultado(["rca"], [texto("RCA"), RB], [["A", 1]]), 10), [], "sem a coluna da RL, nada a desenhar");

// ── a escala do eixo ───────────────────────────────────────────────────────────────────────
eq(escalaDoEixo([3624679.88, 1902115.6]), { min: 0, max: 4000000, marcas: [0, 1000000, 2000000, 3000000, 4000000] }, "R01");
eq(escalaDoEixo([-400, -10]), { min: -400, max: 0, marcas: [-400, -300, -200, -100, 0] }, "só negativos: o zero no topo");
eq(escalaDoEixo([300, -100]), { min: -100, max: 300, marcas: [-100, 0, 100, 200, 300] }, "os dois sinais: o zero é marca");
eq(escalaDoEixo([0, 0]), { min: 0, max: 1, marcas: [0, 1] }, "tudo zero não divide por zero");
eq(escalaDoEixo([]), { min: 0, max: 1, marcas: [0, 1] }, "vazio");
eq(escalaDoEixo([0.3]).marcas, [0, 0.1, 0.2, 0.3], "sem resto de ponto flutuante nas marcas");
for (const valores of [[1], [7], [13.5], [999999], [1000001], [-3, 8123456], [50, -4999]]) {
  const e = escalaDoEixo(valores);
  ok(e.min <= Math.min(0, ...valores) && e.max >= Math.max(0, ...valores), `a escala contém ${valores}`);
  ok(e.marcas.length >= 2 && e.marcas.length <= 7, `poucas marcas em ${valores}: ${e.marcas}`);
  ok(e.marcas.includes(0), `o zero é marca em ${valores}`);
}

// ── abreviar ───────────────────────────────────────────────────────────────────────────────
eq(abreviar(0), "0", "zero");
eq(abreviar(500), "500", "unidades");
eq(abreviar(500000), "500 mil", "mil");
eq(abreviar(1500000), "1,5 mi", "mi com uma casa");
eq(abreviar(4000000), "4 mi", "sem casa à toa");
eq(abreviar(2500000000), "2,5 bi", "bi");
eq(abreviar(1250), "1,25 mil", "duas casas quando a marca pede");
eq(abreviar(-500000), "(500 mil)", "negativo entre parênteses, como na grade");
eq(abreviar(0.5), "0,5", "fração");

console.log(`✓ rt22 passou — ${n} conferências`);
