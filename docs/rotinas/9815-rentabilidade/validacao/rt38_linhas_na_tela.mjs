/**
 * rt38 — as linhas na tela, sem navegador e sem API (ESPECIFICACAO_MUITAS_LINHAS §4): como o navegador as guarda.
 *
 *   node --experimental-transform-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/9815-rentabilidade/validacao/rt38_linhas_na_tela.mjs
 *
 * Nunca chama a API nem o Oracle.
 */
import assert from "node:assert/strict";
import v8 from "node:v8";
import vm from "node:vm";
import { LinhasChegando, colunaDeNumeros, deListas } from "../../../../client-new-kpi/lib/rentabilidade/linhas.ts";
import { emListas } from "./_linhas.mjs";

let n = 0;
const eq = (achou, esperado, oque) => {
  n++;
  assert.deepEqual(achou, esperado, oque);
};
const ok = (cond, oque) => {
  n++;
  assert.ok(cond, oque);
};

const col = (chave, tipo, casas = 2) => ({ chave, rotulo: chave, tipo, casas });
const NOME = col("RCA", "texto", 0);
const CODIGO = col("CODRCA", "texto", 0);
const VALOR = col("RECEITA_LIQUIDA", "valor");

// ── A célula volta como veio ───────────────────────────────────────────────────────────────
{
  const colunas = [CODIGO, NOME, VALOR];
  const linhas = [[7, "ANA", 1.5], ["7", "BIA", -2], [null, "ANA", null], [4.5, "", 0], ["2026-11-30", null, 1e12]];
  eq(emListas(deListas(colunas, linhas)), linhas, "número, texto, vazio, data e o 7 ao lado do \"7\"");
  eq(emListas(deListas(colunas, [])), [], "nenhuma linha");
  eq(deListas(colunas, []).colunas.length, 3, "… mas as colunas existem");
  eq(deListas(colunas, linhas).colunas[2].valor(99), null, "linha que não existe: vazio");
  eq(emListas(deListas(colunas, [[1, "ANA"]])), [[1, "ANA", null]], "linha mais curta que as colunas: vazio no que falta");
}

// ── Em blocos ──────────────────────────────────────────────────────────────────────────────
{
  const colunas = [CODIGO, NOME, VALOR];
  // O código é número até a linha 4.500 e só então aparece um com letra; o nome começa vazio.
  const linha = (i) => [i === 4500 ? "X-1" : i, i < 2100 ? null : `RCA ${i % 7}`, i % 11 === 0 ? null : (i - 3000) / 4];
  const todas = Array.from({ length: 5001 }, (_, i) => linha(i));
  const chegando = new LinhasChegando(colunas);
  chegando.juntar(todas.slice(0, 2000));
  const previa = chegando.fechar();
  for (let i = 2000; i < todas.length; i += 2000) chegando.juntar(todas.slice(i, i + 2000));
  eq(chegando.total, 5001, "conta as linhas que chegaram");
  eq(emListas(chegando.fechar()), todas, "5.001 linhas em três blocos, com a coluna virando texto no último");
  eq([previa.total, emListas(previa)], [2000, todas.slice(0, 2000)], "a prévia tirada no primeiro bloco não muda com os outros");
  eq(previa.colunas[0].amostra(), [1999, 0], "nem o que ela diz da largura");
}

// ── O que mede a coluna ────────────────────────────────────────────────────────────────────
{
  const amostra = (coluna, valores) => deListas([coluna], valores.map((v) => [v])).colunas[0].amostra();
  eq(amostra(VALOR, [5, -300, null, 40]), [40, -300], "número: o maior e o menor");
  eq(amostra(VALOR, [null, null]), [], "só vazios: nada");
  eq(amostra(NOME, ["BIA", "ANA", null, "BIA", ""]), ["BIA", "ANA"], "texto: cada um uma vez, sem os vazios");
  eq(amostra(CODIGO, [4.25, 12]), [4.25, 12], "decimal numa coluna de texto (%ICMS): cada um, porque 4,25 é mais comprido que 12");
}

// ── A ordem da coluna ──────────────────────────────────────────────────────────────────────
{
  const chaves = (coluna, valores) => Array.from(deListas([coluna], valores.map((v) => [v])).colunas[0].chaves());
  eq(chaves(VALOR, [5, null, -300]), [5, NaN, -300], "número: ele mesmo, e NaN no vazio");
  eq(chaves(NOME, ["Zebra", "abelha", null, "Ábaco", "abelha", ""]), [2, 1, NaN, 0, 1, NaN], "texto: o lugar em pt-BR, o mesmo para o mesmo texto");
  eq(chaves(CODIGO, ["10", "9", 100, "9"]), [1, 0, 2, 0], "códigos misturados: como número");
}

// ── Uma coluna já calculada ────────────────────────────────────────────────────────────────
{
  const calculada = colunaDeNumeros(Float64Array.of(3, NaN, -8));
  eq([0, 1, 2].map((l) => calculada.valor(l)), [3, null, -8], "o que não tem resultado é vazio");
  eq([calculada.amostra(), colunaDeNumeros(Float64Array.of(NaN)).amostra()], [[3, -8], []], "e mede como as outras");
}

// ── A memória ──────────────────────────────────────────────────────────────────────────────
{
  v8.setFlagsFromString("--expose_gc");
  const limpar = vm.runInNewContext("gc");
  const ocupada = () => {
    limpar();
    const m = process.memoryUsage();
    return (m.heapUsed + m.arrayBuffers) / 1e6;
  };
  const colunas = [CODIGO, NOME, CODIGO, NOME, ...Array.from({ length: 27 }, () => VALOR)];
  const antes = ocupada();
  const chegando = new LinhasChegando(colunas);
  const inicio = performance.now();
  for (let bloco = 0; bloco < 150; bloco++) {
    chegando.juntar(Array.from({ length: 2000 }, (_, i) => {
      const l = bloco * 2000 + i;
      return [l % 9000, `CLIENTE ${l % 9000}`, l % 4000, `PRODUTO ${l % 4000}`, ...Array.from({ length: 27 }, (_, c) => l / (c + 3))];
    }));
  }
  const linhas = chegando.fechar();
  const tempo = performance.now() - inicio;
  const megas = ocupada() - antes;
  eq([linhas.total, linhas.colunas[1].valor(299_999), linhas.colunas[4].valor(299_999)], [300_000, "CLIENTE 2999", 299_999 / 3], "300 mil linhas");
  console.log(`  (300 mil linhas de 31 colunas: ${megas.toFixed(0)} MB, guardadas em ${tempo.toFixed(0)} ms)`);
  ok(megas < 90, `300 mil linhas em menos de 90 MB: ${megas.toFixed(0)} MB`);
}

console.log(`✓ rt38 passou — ${n} conferências`);
