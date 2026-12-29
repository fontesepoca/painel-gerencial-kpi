/**
 * rt38 — as linhas na tela, sem navegador e sem API (ESPECIFICACAO_MUITAS_LINHAS §4): como o navegador as guarda, as ordena e
 * as junta à medida que chegam, e o que ele mostra enquanto isso.
 *
 *   node --experimental-transform-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/9815-rentabilidade/validacao/rt38_linhas_na_tela.mjs
 *
 * Nunca chama a API nem o Oracle.
 */
import assert from "node:assert/strict";
import { mock } from "node:test";
import v8 from "node:v8";
import vm from "node:vm";
import { acompanhar, temPrevia, textoDaCarga } from "../../../../client-new-kpi/lib/rentabilidade/carga.ts";
import { comColunasCalculadas } from "../../../../client-new-kpi/lib/rentabilidade/colunasCalculadas.ts";
import { estadoInicial, reduzir } from "../../../../client-new-kpi/lib/rentabilidade/estado.ts";
import { ErroDaApuracao, resultadoDoFluxo } from "../../../../client-new-kpi/lib/rentabilidade/fluxo.ts";
import { LinhasChegando, colunaDeNumeros, deListas } from "../../../../client-new-kpi/lib/rentabilidade/linhas.ts";
import { ordenar } from "../../../../client-new-kpi/lib/rentabilidade/ordenacao.ts";
import { comListas, emListas, pacotesDe } from "./_linhas.mjs";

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

// ── A ordem é a de antes ───────────────────────────────────────────────────────────────────
{
  // A ordenação da lista de linhas, como era até aqui. É contra ela que a de agora se confere.
  const COLADOR = new Intl.Collator("pt-BR", { numeric: true });
  const vazio = (v) => v === null || v === "";
  const comoEra = (linhas, indice, direcao, base) =>
    [...base.keys()].sort((i, j) => {
      const [a, b] = [linhas[base[i]][indice], linhas[base[j]][indice]];
      if (vazio(a) || vazio(b)) return vazio(a) === vazio(b) ? i - j : vazio(a) ? 1 : -1;
      const c = typeof a === "number" && typeof b === "number" ? a - b : COLADOR.compare(String(a), String(b));
      return c !== 0 ? (direcao === "asc" ? c : -c) : i - j;
    }).map((i) => base[i]);

  // Sorteio repetível, com empate, vazio, acento, caixa, número negativo e código misturado.
  let semente = 9815;
  const sorteio = (ate) => (semente = (semente * 48271) % 2147483647) % ate;
  const NOMES = ["ANA", "Ábaco", "abelha", "ana", "Zé 10", "ZÉ 9", "ZÉ 10", "", null, "ÇA", "ca", "2026-11-05", "2026-11-30"];
  const CODIGOS = [10, 9, 100, "10", "9A", "100", null, -3];
  const linhas = Array.from({ length: 3000 }, () => [
    CODIGOS[sorteio(CODIGOS.length)], NOMES[sorteio(NOMES.length)], sorteio(9) === 0 ? null : (sorteio(400) - 200) / 8,
  ]);
  const guardadas = deListas([CODIGO, NOME, VALOR], linhas);
  const daApi = Uint32Array.from(linhas.keys());
  const outra = daApi.map((l) => (l * 1201) % 3000);
  eq(new Set(outra).size, 3000, "a outra ordem tem todas as linhas");
  for (const [indice, nome] of ["códigos misturados", "nomes", "valores"].entries())
    for (const direcao of ["asc", "desc"]) {
      eq([...ordenar(guardadas, indice, direcao)], comoEra(linhas, indice, direcao, daApi), `${nome}, ${direcao}: a mesma ordem de antes, com os empates`);
      eq([...ordenar(guardadas, indice, direcao, outra)], comoEra(linhas, indice, direcao, outra), `… e partindo de outra ordem`);
    }
}

// ── Do fluxo ao resultado ──────────────────────────────────────────────────────────────────
{
  const escrito = {
    colunas: [CODIGO, NOME, VALOR, col("LB", "valor")],
    linhas: Array.from({ length: 5001 }, (_, i) => [i, `RCA ${i % 7}`, 5001 - i, i % 3 === 0 ? null : i / 4]),
    rodape: [null, null, 12507501, 3125],
    percentualDespesas: 33.516, estoqueApuradoEm: "2026-11-30", filtroAplicado: { agrupamentos: ["rca"] }, base: { id: "Epoca", rotulo: "Época" },
    comparacao: { linhas: Array.from({ length: 5001 }, (_, i) => [i, 0]), rodape: [12502500, 0], percentualDespesas: 31.2, estoqueApuradoEm: "2026-10-31" },
  };
  const pacotes = pacotesDe(escrito);
  async function* fluxo(lista, erro) {
    yield* lista;
    if (erro) throw erro;
  }
  const semFim = new AbortController().signal;
  const rodar = (lista, erro) => resultadoDoFluxo(fluxo(lista, erro), semFim).then((r) => [r, null], (e) => [null, e]);

  const chegadas = [];
  let previa = null;
  const r = await resultadoDoFluxo(fluxo(pacotes), semFim, (chegando) => {
    chegadas.push([chegando.quantas, chegando.cabecalho.total]);
    previa ??= chegando.previa();
  });
  eq(comListas(r), escrito, "5.001 linhas em três blocos, com o outro período: o resultado inteiro");
  eq(chegadas, [[2000, null], [4000, null], [5001, null]], "a cada bloco, quantas já chegaram");
  eq(
    comListas(previa),
    { ...escrito, linhas: escrito.linhas.slice(0, 2000), rodape: [null, null, null, null],
      comparacao: { ...escrito.comparacao, linhas: escrito.comparacao.linhas.slice(0, 2000), rodape: [null, null] } },
    "a prévia: as primeiras 2.000 linhas dos dois períodos, sem total",
  );
  ok(previa.filtroAplicado === r.filtroAplicado, "a prévia e o resultado são da mesma apuração: a rolagem não volta ao começo");

  const [vazio] = await rodar(pacotesDe({ ...escrito, linhas: [], comparacao: null }));
  eq([vazio.linhas.total, vazio.rodape, vazio.comparacao], [0, escrito.rodape, null], "nenhuma linha: o resultado existe, com o total");

  const falhas = async (lista, texto, oque, erro) => {
    const [saiu, e] = await rodar(lista, erro);
    ok(saiu === null && e instanceof ErroDaApuracao && texto.test(e.message), `${oque}: ${e?.message}`);
  };
  const [cabecalho, b1, b2, b3, fim] = pacotes;
  await falhas([cabecalho, b1, b3, fim], /incompleta: vieram 3\.001 de 5\.001 linhas/, "um bloco se perdeu");
  await falhas([cabecalho, b1, b2], /encerrada antes do fim/, "a conexão acabou sem o fim");
  await falhas([cabecalho, b1, b2], /interrompida antes do fim/, "a conexão caiu no meio", new TypeError("network error"));
  await falhas([cabecalho, b1, { tipo: "falha", dados: { mensagem: "A base não respondeu." } }], /^A base não respondeu\.$/, "falha depois de um bloco");
  await falhas([{ tipo: "resultado", dados: escrito }], /encerrada antes do fim/, "o servidor ainda é o de antes: não mostra nada pela metade");
}

// ── O que a tela diz durante a carga ───────────────────────────────────────────────────────
{
  eq(textoDaCarga({ linhas: 120_000, total: null }), "120.000 linhas carregadas", "sem o total: só a quantidade");
  eq(textoDaCarga({ linhas: 120_000, total: 480_000 }), "120.000 de 480.000 linhas (25%)", "com o total: a porcentagem");
  eq(textoDaCarga({ linhas: 479_999, total: 480_000 }), "479.999 de 480.000 linhas (99%)", "100% só no fim");
  eq(textoDaCarga({ linhas: 490_000, total: 480_000 }), "490.000 linhas carregadas", "vieram mais do que se contou: sem porcentagem");
}
{
  const colunas = [CODIGO, NOME, VALOR];
  const ordem = (chave, direcao) => ({ chave, direcao });
  eq(temPrevia(colunas, null), true, "a ordem com que a grade abre: há prévia");
  eq(temPrevia(colunas, ordem("RECEITA_LIQUIDA", "desc")), true, "… também quando a pessoa a escolheu");
  eq(temPrevia(colunas, ordem("RECEITA_LIQUIDA", "asc")), false, "do menor para o maior: as primeiras a chegar seriam as últimas da grade");
  eq(temPrevia(colunas, ordem("RCA", "asc")), false, "por outra coluna: não há");
  eq(temPrevia(colunas, ordem("CALC_41", "desc")), false, "por uma coluna calculada: não há");
  eq(temPrevia([col("DATA", "texto", 0), ...colunas], null), false, "agrupado por Data, o banco manda pela data: não há");
}
{
  // A contagem anda quatro vezes por segundo, seja qual for o ritmo dos blocos, e só depois de meio segundo.
  mock.timers.enable({ apis: ["setInterval"] });
  const chegando = { quantas: 2000, cabecalho: { total: null }, previa: () => ({ linhas: "as primeiras" }) };
  const vistas = [];
  const parar = acompanhar(chegando, (carga) => vistas.push(carga));
  mock.timers.tick(499);
  eq(vistas, [], "a carga que dura menos de meio segundo não mostra nada");
  chegando.quantas = 90_000;
  mock.timers.tick(1);
  eq(vistas.map((c) => c.linhas), [90_000], "passou de meio segundo: a contagem de agora");
  for (let i = 0; i < 100; i++) {
    chegando.quantas += 2000;
    mock.timers.tick(10);
  }
  eq(vistas.length, 5, "cem blocos em um segundo: quatro mudanças");
  ok(vistas.every((c) => c.previa === vistas[0].previa), "a prévia é a mesma: a grade não se redesenha");
  parar();
  mock.timers.tick(5000);
  eq(vistas.length, 5, "terminou: parou");
  mock.timers.reset();
}
{
  const previa = { linhas: "as primeiras" };
  const carga = { linhas: 90_000, total: null, previa };
  let s = reduzir(estadoInicial, { tipo: "carregar", carga });
  eq(s, estadoInicial, "carga fora de apuração não muda nada");
  s = reduzir(reduzir(estadoInicial, { tipo: "iniciar" }), { tipo: "carregar", carga });
  eq([s.estado, s.resultado, s.carga], ["apurando", null, carga], "a carga aparece com a apuração em curso, e não é o resultado");
  ok(reduzir(s, { tipo: "carregar", carga: { ...carga } }) === s, "a mesma contagem não redesenha a página");
  eq(reduzir(s, { tipo: "carregar", carga: { ...carga, linhas: 92_000 } }).carga.linhas, 92_000, "a contagem anda");
  for (const acao of [{ tipo: "concluir", resultado: {}, duracao: 1 }, { tipo: "falhar", erro: "x" }, { tipo: "cancelar" }, { tipo: "iniciar" }])
    eq(reduzir(s, acao).carga, null, `${acao.tipo}: a prévia sai da tela`);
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

  // O tempo só se registra: reprovar pelo relógio falharia à toa numa máquina ocupada.
  const cronometro = (feito) => {
    const t = performance.now();
    feito();
    return (performance.now() - t).toFixed(0);
  };
  const itens = (texto) => texto.split(" ").map((p) => (/^[-+*/()]$/.test(p) ? { tipo: "operador", valor: p } : { tipo: "coluna", valor: p }));
  const catalogo = { colunas: ["V0", "V1", "V2"].map((chave) => ({ chave, rotulo: chave, precisaDeCusto: false })), contagens: [] };
  const conta = (codigo, texto) => ({ codigo, nome: `C${codigo}`, ativa: true, soNaWeb: false, itens: itens(texto), textoOriginal: null });
  const resultado = {
    colunas: colunas.map((c, i) => ({ ...c, chave: i < 4 ? `T${i}` : `V${i - 4}` })), linhas, rodape: colunas.map(() => null), comparacao: null,
  };
  const calculadas = { disponivel: true, ...catalogo, calculadas: [conta(1, "V0 / V1"), conta(2, "( V0 - V1 - V2 ) / V1")] };
  console.log(
    `  (ordenar: ${cronometro(() => ordenar(linhas, 4, "asc"))} ms por um valor e ${cronometro(() => ordenar(linhas, 1, "asc"))} ms pelo nome; ` +
      `duas colunas calculadas: ${cronometro(() => comColunasCalculadas(resultado, calculadas))} ms)`,
  );
}

console.log(`✓ rt38 passou — ${n} conferências`);
