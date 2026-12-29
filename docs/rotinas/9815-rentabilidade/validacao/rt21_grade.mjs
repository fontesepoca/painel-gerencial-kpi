/**
 * rt21 — a grade da Rentabilidade, sem navegador e sem API (tarefa 21): o formato das células
 * (`formatar`), a largura de cada coluna, a ordenação local (`ordenar` e o ciclo do clique no
 * cabeçalho), a janela de linhas desenhadas (`janela`), a rolagem proporcional das listas mais altas
 * do que o navegador aceita (`faixaDesenhada`), as colunas presas na rolagem lateral e a duração da
 * apuração guardada no estado e mostrada na legenda.
 *
 * Usa a exportação REAL do R58 (7.289 linhas, o maior cenário da homologação) como massa: a ordem
 * da 9815, o rodapé de 15.113.796,59 que a grade Delphi corta e a largura de cada coluna conferida
 * contra o texto formatado de todas as linhas.
 *
 *   node --experimental-transform-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/9815-rentabilidade/validacao/rt21_grade.mjs
 *
 * Nunca chama a API nem o Oracle.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  formatar,
  larguraEmCaracteres,
  colunaDeCodigos,
  complementoDaLegenda,
  MAXIMO_DO_TEXTO,
} from "../../../../client-new-kpi/lib/rentabilidade/formato.ts";
import { ordenar, ordemPadrao, proximaOrdem, resolverOrdem } from "../../../../client-new-kpi/lib/rentabilidade/ordenacao.ts";
import {
  ALTURA_MAXIMA,
  alturaDaLinha,
  colunasPresas,
  escalaDaCaixa,
  faixaDesenhada,
  janela,
  passoDasLinhas,
  rolagemPara,
} from "../../../../client-new-kpi/lib/rentabilidade/janela.ts";
import { estadoInicial, reduzir } from "../../../../client-new-kpi/lib/rentabilidade/estado.ts";
import { deListas } from "../../../../client-new-kpi/lib/rentabilidade/linhas.ts";

let n = 0;
const eq = (achou, esperado, oque) => {
  n++;
  assert.deepEqual(achou, esperado, oque);
};
const ok = (cond, oque) => {
  n++;
  assert.ok(cond, oque);
};

const col = (chave, tipo, casas, rotulo = chave) => ({ chave, rotulo, tipo, casas });
const VALOR = col("RECEITA_BRUTA", "valor", 2, "Receita Bruta");
const PERC = col("Perc_Desc", "percentual", 3, "% Desc.");
const QDE = col("QDE", "quantidade", 0, "QDE Fat.");
const TEXTO = col("PRODUTO", "texto", 0);
/** Linhas de uma coluna só, guardadas como a tela as guarda. */
const daColuna = (coluna, valores) => deListas([coluna], valores.map((v) => [v]));

// ── formatar ───────────────────────────────────────────────────────────────────────────────
eq(formatar(-1234.5, VALOR), "(1.234,50)", "negativo entre parênteses, 2 casas");
eq(formatar(1109.508, PERC), "1.109,508", "3 casas, milhar com ponto");
eq(formatar(25.4182, QDE), "25", "0 casas arredonda");
eq(formatar(null, VALOR), "", "null é vazio");
eq(formatar(null, TEXTO), "", "null é vazio também no texto");
eq(formatar(15113796.5917, VALOR), "15.113.796,59", "o rodapé do R58 que a 9815 corta");
eq(formatar(0, VALOR), "0,00", "zero com as casas");
eq(formatar(-0.001, VALOR), "0,00", "negativo que arredonda a zero não ganha parênteses");
eq(formatar(-0.005, VALOR), "(0,01)", "arredonda meio para longe do zero, e aí é negativo");
eq(formatar(1234.5, col("x", "dias", 0)), "1.235", "dias: milhar e 0 casas");
eq(formatar("1234.5", VALOR), "1.234,50", "número que chegou como texto numa coluna numérica");
eq(formatar(6890, col("CODRCA", "texto", 0)), "6890", "código no texto: sem separador de milhar");
eq(formatar(4.5, col("PERCICM", "texto", 0)), "4,5", "decimal no texto: vírgula, sem casas forçadas");
eq(formatar("WAGNER LUIZ PACHECO", TEXTO), "WAGNER LUIZ PACHECO", "texto como veio");
{
  // A variação da comparação de períodos: com sinal, e não entre parênteses.
  const VAR = col("RB|variacao", "variacao", 1);
  eq(formatar(-14.04, VAR), "-14,0", "variação negativa: o sinal, sem parênteses");
  eq(formatar(14.05, VAR), "+14,1", "variação positiva: o sinal também");
  eq([formatar(0, VAR), formatar(-0.04, VAR), formatar(0.04, VAR)], ["0,0", "0,0", "0,0"], "o que arredonda a zero sai sem sinal");
  eq(formatar(41656.66, VAR), "+41.656,7", "variação enorme: milhar");
  eq([formatar(null, VAR), formatar("", VAR)], ["—", ""], "sem variação (comparado zero) é o traço; sem número, vazia");
  eq(larguraEmCaracteres(daColuna(VAR, [-14.04, null, 1234.5, "", 3]), 0, VAR, 5), "+1.234,5".length, "a largura cabe o texto mais comprido, com o sinal");
}
eq(formatar("2026-11-30", col("DATA", "texto", 0)), "30/11/2026", "data ISO vira dd/mm/aaaa");
eq(formatar("2026-11-30T14:05:09", col("DATA", "texto", 0)), "30/11/2026 14:05:09", "data com hora");

// ── colunaDeCodigos ────────────────────────────────────────────────────────────────────────
eq(colunaDeCodigos(daColuna(TEXTO, [20180, "65148", null]), 0), true, "números e dígitos: códigos");
eq(colunaDeCodigos(daColuna(TEXTO, [20180, 65148]), 0), true, "só números: códigos");
eq(colunaDeCodigos(daColuna(TEXTO, [20180, "CD COLGATE"]), 0), false, "um nome basta para não ser código");
eq(colunaDeCodigos(daColuna(TEXTO, [null, null]), 0), false, "coluna toda vazia: texto");

// ── larguraEmCaracteres ────────────────────────────────────────────────────────────────────
eq(larguraEmCaracteres(daColuna(VALOR, [1000, -2500.5]), 0, VALOR, -1500.5), 10, "(2.500,50) é o mais largo");
eq(larguraEmCaracteres(daColuna(VALOR, [999.996]), 0, VALOR, null), 8, "arredonda antes de contar: 1.000,00");
eq(larguraEmCaracteres(daColuna(VALOR, []), 0, VALOR, 0), 4, "sem linhas: o rodapé 0,00");
eq(larguraEmCaracteres(daColuna(VALOR, []), 0, VALOR, null), 0, "sem linhas e sem rodapé: zero");
eq(larguraEmCaracteres(daColuna(TEXTO, ["ISQUEIRO", "CD COLGATE TRIPLA", null]), 0, TEXTO, null), 17, "texto: o mais comprido");
eq(larguraEmCaracteres(daColuna(TEXTO, [12, 4.25]), 0, TEXTO, null), 4, "%ICMS: 4,25 é mais comprido que 12");
eq(
  larguraEmCaracteres(daColuna(TEXTO, ["X".repeat(MAXIMO_DO_TEXTO + 30)]), 0, TEXTO, null),
  MAXIMO_DO_TEXTO,
  "texto comprido para no teto (o resto vai no title)",
);

// ── ordenar ────────────────────────────────────────────────────────────────────────────────
{
  // As posições das linhas, e não as linhas: a 0 é a primeira que a API mandou.
  const linhas = daColuna(VALOR, [1, 2, 1, null, 2, null]);
  eq([...ordenar(linhas, 0, "asc")], [0, 2, 1, 4, 3, 5], "crescente estável; vazios no fim");
  eq([...ordenar(linhas, 0, "desc")], [1, 4, 0, 2, 3, 5], "decrescente estável; vazios no fim também");
  const antes = Uint32Array.of(5, 4, 3, 2, 1, 0);
  eq([...ordenar(linhas, 0, "asc", antes)], [2, 0, 4, 1, 5, 3], "partindo de outra ordem, o empate segue a dela");
  eq([...antes], [5, 4, 3, 2, 1, 0], "… que não é alterada");
  eq([...ordenar(linhas, 9, "asc")], [0, 1, 2, 3, 4, 5], "coluna que não existe: como estavam");
}
{
  const emOrdem = (coluna, valores, direcao) => [...ordenar(daColuna(coluna, valores), 0, direcao)].map((l) => valores[l]);
  eq(emOrdem(TEXTO, [10, 9, 100], "asc"), [9, 10, 100], "número compara como número");
  eq(emOrdem(TEXTO, ["Zebra", "abelha", "Ábaco"], "asc"), ["Ábaco", "abelha", "Zebra"], "texto em pt-BR: acento e caixa não mandam o nome para o fim");
  eq(emOrdem(TEXTO, ["2026-11-05", "2026-11-30", "2025-12-31"], "desc"), ["2026-11-30", "2026-11-05", "2025-12-31"], "data ISO ordena como data");
  eq(emOrdem(VALOR, [], "asc"), [], "lista vazia");
}

// ── ordem padrão e o clique no cabeçalho ───────────────────────────────────────────────────
{
  const RL = col("RECEITA_LIQUIDA", "valor", 2, "Receita Líq.");
  const colunas = [col("CODRCA", "texto", 0), col("RCA", "texto", 0), VALOR, RL];
  eq(ordemPadrao(colunas), { chave: "RECEITA_LIQUIDA", direcao: "desc" }, "padrão: RL decrescente (o ORDER BY da 9815)");
  eq(ordemPadrao([TEXTO]), null, "sem RL: a ordem da API");
  eq(resolverOrdem(null, colunas), { indice: 3, direcao: "desc" }, "nenhuma escolhida: a padrão");
  eq(resolverOrdem({ chave: "RECEITA_BRUTA", direcao: "asc" }, colunas), { indice: 2, direcao: "asc" }, "a escolhida, pelo índice de agora");
  eq(
    resolverOrdem({ chave: "CMV", direcao: "asc" }, colunas),
    { indice: 3, direcao: "desc" },
    "a coluna escolhida sumiu (outra apuração, sem o acesso 15): volta à padrão",
  );
  eq(resolverOrdem(null, [TEXTO]), null, "sem RL e sem escolha: nenhuma");

  const padrao = ordemPadrao(colunas);
  eq(proximaOrdem(padrao, RL), { chave: "RECEITA_LIQUIDA", direcao: "asc" }, "clicar na RL alterna para crescente");
  eq(proximaOrdem({ chave: "RECEITA_LIQUIDA", direcao: "asc" }, RL), padrao, "e volta a decrescente");
  eq(proximaOrdem(padrao, VALOR), { chave: "RECEITA_BRUTA", direcao: "desc" }, "outra coluna de número começa decrescente");
  eq(proximaOrdem(padrao, colunas[1]), { chave: "RCA", direcao: "asc" }, "coluna de texto começa crescente (A a Z)");
  eq(proximaOrdem(null, VALOR), { chave: "RECEITA_BRUTA", direcao: "desc" }, "sem ordem nenhuma antes");
}

// ── janela ─────────────────────────────────────────────────────────────────────────────────
eq(janela(0, 600, 24, 7289), { inicio: 0, fim: 35 }, "topo: 25 visíveis + 10 de folga embaixo");
eq(janela(24 * 7000, 600, 24, 7289), { inicio: 6990, fim: 7035 }, "no meio: folga dos dois lados");
eq(janela(0, 600, 24, 0), { inicio: 0, fim: 0 }, "total zero");
eq(janela(24 * 7289, 600, 24, 7289), { inicio: 7279, fim: 7289 }, "no fim, preso ao total");
eq(janela(-40, 600, 24, 7289), { inicio: 0, fim: 35 }, "rolagem elástica negativa conta como topo");
eq(janela(0, 600, 24, 12), { inicio: 0, fim: 12 }, "menos linhas que a tela");
eq(janela(0, 600, 0, 7289), { inicio: 0, fim: 10 }, "altura de linha ainda não medida: só a folga");
eq(janela(10 ** 9, 600, 24, 50), { inicio: 50, fim: 50 }, "rolagem além do fim (lista encolheu): nada, sem índice inválido");
eq(janela(24 * 100, 600, 24, 7289, 0), { inicio: 100, fim: 125 }, "folga zero");

// ── a rolagem proporcional ─────────────────────────────────────────────────────────────────
// O navegador não aceita uma tabela mais alta que 33,5 milhões de px. A altura para antes, em 15
// milhões, e dali em diante cada px rolado anda mais de um px na lista.
{
  const [V, FIXA, H] = [492, 58, 26.5]; // a grade a 1366 × 768, com o cabeçalho e o total de 29 px cada
  const area = V - FIXA;
  const faixa = (s, total) => faixaDesenhada(s, V, FIXA, H, total);

  // Até o teto, a conta é a de antes: a mesma janela, e os espaçadores do tamanho das linhas que faltam.
  for (const total of [12, 7289, 100_000, 566_037]) {
    const fundo = Math.max(0, total * H - area);
    for (const s of [0, 40, fundo / 3, fundo - 100, fundo]) {
      const { inicio, fim, acima, abaixo } = faixa(s, total);
      eq({ inicio, fim }, janela(s, V, H, total), `${total} linhas, rolagem ${s.toFixed(0)}: a janela de sempre`);
      ok(acima === inicio * H && Math.abs(abaixo - (total - fim) * H) < 1e-3, "… e os espaçadores também");
    }
  }

  for (const total of [600_000, 1_400_000, 2_000_000]) {
    const fundo = ALTURA_MAXIMA - area;
    const nome = `${total.toLocaleString("pt-BR")} linhas`;
    /** O que se vê: as linhas à vista, dada a posição de cada desenhada. */
    const aVista = (s) => {
      const f = faixa(s, total);
      const primeira = f.inicio + Math.max(0, Math.floor((s - f.acima) / H));
      const ultima = Math.min(total, f.inicio + Math.ceil((s + area - f.acima) / H));
      return { ...f, primeira, ultima };
    };
    const topo = aVista(0);
    eq([topo.inicio, topo.acima], [0, 0], `${nome}: no topo, a primeira linha`);
    const fim = aVista(fundo);
    eq([fim.fim, Math.round(fim.abaixo)], [total, 0], `${nome}: no fundo, a última linha`);
    ok(Math.abs(fim.acima + (total - fim.inicio) * H - ALTURA_MAXIMA) < 0.01, "… encostada no total");

    let [anterior, pior] = [topo, 0];
    const passos = [];
    // Um giro da roda (100 px) no começo, no meio e no fim; e a lista inteira, aos saltos.
    for (const de of [0, fundo / 2, fundo - 30_000]) for (let s = de; s <= Math.min(fundo, de + 30_000); s += 100) passos.push([s, s > de]);
    for (let s = 0; s <= fundo; s += 14_999.3) passos.push([s, false]);
    for (const [s, seguido] of passos) {
      const v = aVista(s);
      const conteudo = v.acima + (v.fim - v.inicio) * H + v.abaixo;
      assert.ok(Math.abs(conteudo - ALTURA_MAXIMA) < H, `${nome}, rolagem ${s}: a altura da tabela não muda (${conteudo})`);
      assert.ok(v.acima >= 0 && v.abaixo >= 0 && v.fim - v.inicio < 100, `${nome}, rolagem ${s}: espaçadores e janela possíveis`);
      assert.ok(v.acima <= s && v.acima + (v.fim - v.inicio) * H >= s + area - 0.01, `${nome}, rolagem ${s}: sem vão à vista`);
      if (seguido) pior = Math.max(pior, v.primeira - anterior.ultima);
      anterior = v;
    }
    ok(pior <= 0, `${nome}: um giro da roda não pula linha nenhuma`);

    // A prévia tem 2.000 linhas e rola px a px. Quando as outras chegam, a linha do alto continua no alto.
    for (const s of [0, 1000, 2000 * H - area]) {
      const v = aVista(rolagemPara(s, V, FIXA, H, total));
      ok(Math.abs(v.primeira - Math.floor(s / H)) <= 1, `${nome}: a linha do alto fica onde estava (rolagem ${s} da prévia)`);
    }
  }
  eq(rolagemPara(1000, V, FIXA, H, 300_000), 1000, "até o teto, a rolagem não muda");
}

// ── a altura da linha e a janela não podem girar em ciclo ──────────────────────────────────
// O defeito de 22/12/2026 ("Maximum update depth exceeded" ao rolar rápido, escala 125%): a
// altura vinha do passo medido nas linhas desenhadas, e as linhas desenhadas vêm da altura. Em
// escala fracionária o passo varia 1/64 px conforme a posição; longe do topo, isso desloca a
// janela 1 ou 2 linhas, que medem o outro passo, que devolve a primeira janela — e o efeito de
// layout sem dependências girava até o React desistir.
eq(alturaDaLinha(null, 26.5), 26.5, "primeira medida: vale");
eq(alturaDaLinha(26.5, 0), 26.5, "sem linha para medir: fica a que havia");
eq(alturaDaLinha(null, 0), null, "nada medido ainda");
eq(alturaDaLinha(26.390625, 26.40625), 26.390625, "fração de pixel (escala 125%) não é mudança de altura");
eq(alturaDaLinha(26.5, 39.5), 39.5, "leitura ampliada: muda de verdade");
eq(alturaDaLinha(39.5, 26.5), 26.5, "e volta");
{
  const [V, FIXA] = [492, 58]; // a grade medida a 1366 × 768, e o cabeçalho com o total
  // O passo medido oscila conforme o índice da última linha desenhada, como em 125%.
  const passoMedido = (f) => ((f.fim - 1) % 2 === 0 ? 26.390625 : 26.40625);
  // A altura do conteúdo: os espaçadores como a conta os deu, as linhas com o passo real. O
  // navegador limita o `scrollTop` a ela menos a área visível — e ela muda com a janela.
  const conteudo = (f, p) => FIXA + f.acima + (f.fim - f.inicio) * p + f.abaixo;
  /**
   * medir → janela → desenho → medir, como a grade faz: devolve quantas voltas MUDARAM algo antes
   * de uma volta não mudar nada (Infinity = ciclo).
   */
  const voltas = (total, scrollPedido, alturaInicial) => {
    let h = alturaInicial;
    let s = scrollPedido;
    let faixa = faixaDesenhada(s, V, FIXA, h ?? 26, total);
    for (let mudancas = 0; mudancas < 50; mudancas++) {
      const p = passoMedido(faixa);
      s = Math.min(s, Math.max(0, conteudo(faixa, p) - V));
      const nh = alturaDaLinha(h, p);
      const nova = faixaDesenhada(s, V, FIXA, nh ?? 26, total);
      if (nh === h && Object.keys(nova).every((k) => nova[k] === faixa[k])) return mudancas;
      h = nh;
      faixa = nova;
    }
    return Infinity;
  };
  for (const total of [7300, 1_400_000]) {
    const fimDaLista = Math.min(total * 26.4, ALTURA_MAXIMA) + FIXA - V;
    const posicoes = [];
    for (let s = 0; s <= fimDaLista + 200; s += Math.max(13.7, fimDaLista / 14_000)) posicoes.push(s);
    for (let k = 0; k < 64; k++) posicoes.push(fimDaLista - 30 + k);
    let pior = 0;
    let ondePior = 0;
    for (const s of posicoes) {
      for (const inicial of [null, 26.390625, 26.40625]) {
        const v = voltas(total, s, inicial);
        if (v > pior) {
          pior = v;
          ondePior = s;
        }
      }
    }
    ok(pior <= 2, `${total} linhas: medir → janela estabiliza em até 2 voltas em ${posicoes.length} posições (pior: ${pior}, em scrollTop ${ondePior.toFixed(1)})`);
  }
}

// ── o passo medido nas linhas desenhadas ────────────────────────────────────────────────────
// Os `offsetTop` das linhas, como o DOM dá. A primeira depois do espaçador tem meia borda a menos
// (26 px contra 26,5): a média vai da segunda à última.
eq(passoDasLinhas([0, 26, 52.5, 79, 105.5, 132], 26), 26.5, "média da 2ª à última, sem a primeira (meia borda a menos)");
eq(passoDasLinhas([1000, 1026, 1053, 1079, 1106], 26), 26.666666666666668, "offsetTop inteiros: a média leva o arredondamento a fração");
eq(passoDasLinhas([0, 26], 26), 26, "2 linhas: a diferença entre elas");
eq(passoDasLinhas([0], 25.5), 25.5, "1 linha: a altura dela");
eq(passoDasLinhas([], 0), 0, "nenhuma linha: 0 (alturaDaLinha mantém a que havia)");
eq(alturaDaLinha(26.5, passoDasLinhas([], 0)), 26.5, "e a altura em uso não muda sem linha para medir");

// ── a escala da caixa (zoom CSS) ────────────────────────────────────────────────────────────
// Retângulo ÷ offsetWidth. O offsetWidth é inteiro: sem zoom, 1252,6 ÷ 1253 daria 0,99967, e as
// larguras das presas sairiam erradas na fração. Perto de 1, é 1.
eq(escalaDaCaixa(1252.59, 1253), 1, "sem zoom, o arredondamento do offsetWidth não vira escala");
eq(escalaDaCaixa(1253, 1253), 1, "igual: 1");
ok(Math.abs(escalaDaCaixa(1378.3, 1253) - 1.1) < 1e-9, "zoom 1,1");
eq(escalaDaCaixa(1566.25, 1253), 1.25, "zoom 1,25");
eq(escalaDaCaixa(500, 0), 1, "caixa sem largura (escondida): 1");

// ── colunas presas na rolagem lateral ──────────────────────────────────────────────────────
eq(colunasPresas([50, 80, 300, 100], 3, 600), [0, 50, 130], "Rank, código e nome cabem na metade");
eq(colunasPresas([50, 80, 300, 100], 3, 400), [0, 50], "o nome passaria da metade: fica solto");
eq(colunasPresas([50, 80, 300, 100], 1, 600), [0], "só as candidatas (Rank + agrupamentos)");
eq(colunasPresas([50.5, 80.25], 2, 600), [0, 50.5], "frações de pixel somadas, sem arredondar");
eq(colunasPresas([700], 1, 400), [], "nem a primeira cabe: nenhuma presa");
eq(colunasPresas([], 3, 400), [], "sem medidas: nenhuma presa");

// ── a duração na legenda ───────────────────────────────────────────────────────────────────
eq(complementoDaLegenda(7289, 99_400), "7.289 linhas · apurado em 1 min 39 s", "R58: linhas e duração");
eq(complementoDaLegenda(1, 850), "1 linha · apurado em 850 ms", "singular; menos de um segundo");
eq(complementoDaLegenda(276, 44_900), "276 linhas · apurado em 45 s", "R02");
eq(complementoDaLegenda(0, 12_000), "nenhuma linha · apurado em 12 s", "resultado vazio");
eq(complementoDaLegenda(5508, null), "5.508 linhas", "duração desconhecida: só as linhas");

// ── a duração no estado: guardada ao concluir, devolvida ao cancelar ou falhar ─────────────
{
  const r1 = { id: 1 };
  const r2 = { id: 2 };
  let s = estadoInicial;
  eq(s.duracao, null, "começa sem duração");
  s = reduzir(s, { tipo: "iniciar" });
  s = reduzir(s, { tipo: "segundos", segundos: 99 });
  s = reduzir(s, { tipo: "concluir", resultado: r1, duracao: 99_400 });
  eq([s.estado, s.resultado, s.duracao, s.segundos], ["pronto", r1, 99_400, 0], "concluir guarda a duração (o relógio zera)");
  s = reduzir(s, { tipo: "iniciar" });
  eq([s.duracao, s.duracaoAnterior], [null, 99_400], "apurando: a duração da grade anterior fica guardada");
  eq(reduzir(s, { tipo: "iniciar" }).duracaoAnterior, 99_400, "apurar de novo no meio não a perde");
  eq(reduzir(s, { tipo: "cancelar" }).duracao, 99_400, "cancelar devolve a duração da grade que volta");
  eq(reduzir(s, { tipo: "falhar", erro: "x" }).duracao, 99_400, "falhar também");
  const novo = reduzir(s, { tipo: "concluir", resultado: r2, duracao: 1_200 });
  eq([novo.resultado, novo.duracao, novo.duracaoAnterior], [r2, 1_200, null], "resultado novo, duração nova");
  const semAnterior = reduzir(reduzir(estadoInicial, { tipo: "iniciar" }), { tipo: "cancelar" });
  eq(semAnterior.duracao, null, "cancelar a primeira apuração: sem duração");
}

// ── o R58 de verdade: 7.289 linhas da exportação da 9815 ───────────────────────────────────
{
  const aqui = path.dirname(fileURLToPath(import.meta.url));
  const tsv = readFileSync(path.join(aqui, "../referencia-oficial/R58/export.tsv"), "utf8");
  const registros = tsv.split(/\r?\n/).filter((l) => l.length > 0).map((l) => l.split("\t"));
  const [cabecalho, ...resto] = registros;
  const rodapeCru = resto.at(-1);
  const corpo = resto.slice(0, -1);
  eq(corpo.length, 7289, "R58: 7.289 linhas");

  // Os rótulos da exportação → chave, tipo e casas do catálogo da API (CatalogoDeColunas.cs).
  const catalogo = {
    "Vl.Estoque": ["vlestoque", "valor", 2],
    "QDE CX Fat.": ["QDECX", "quantidade", 2],
    "% P. Est.": ["Perc_Part_est", "percentual", 3],
    "Receita Bruta": ["RECEITA_BRUTA", "valor", 2],
    "QDE Fat.": ["QDE", "quantidade", 0],
    "Abat./Desc.": ["ABAT_DESC", "valor", 2],
    "% Desc.": ["Perc_Desc", "percentual", 3],
    "Devolução": ["DEVOLUCAO", "valor", 2],
    "QDE Dev.": ["QDE_DEV", "quantidade", 0],
    "% Dev.": ["Perc_Dev", "percentual", 3],
    "Receita Líq.": ["RECEITA_LIQUIDA", "valor", 2],
    "% P. RL": ["Perc_Part", "percentual", 3],
    "ST Liq.": ["VLST_LIQ", "valor", 2],
    CMV: ["CMV", "valor", 2],
    "CMV Dev.": ["CMV_DEV", "valor", 2],
    "CMV Liq.": ["CMV_LIQ", "valor", 2],
    "Lucro Bruto": ["LB", "valor", 2],
    "% LB": ["PERC_LB", "percentual", 3],
    "% MKP": ["MKP", "percentual", 3],
    "Pz. Médio": ["PzMedio", "dias", 0],
    "QDE BNF": ["QDE_BNF", "quantidade", 0],
    "QDE Est.": ["QDE_EST", "quantidade", 0],
    Bonificação: ["liv_deb", "valor", 2],
    "Pr.Unit": ["PUNIT_MED", "valor", 2],
    "Peso Br.": ["pesobruto", "quantidade", 2],
    "Pr.CX": ["PUNIT_MED_CX", "valor", 2],
    "%LB-%DE": ["LB_DE", "percentual", 3],
  };
  // Sem o Rank: ele não vem da API, é a posição na ordem da tela.
  const colunas = cabecalho.slice(1).map((rotulo) => {
    if (rotulo === "CODPROD" || rotulo === "PRODUTO") return col(rotulo, "texto", 0);
    const def = catalogo[rotulo];
    assert.ok(def, `rótulo sem catálogo no teste: ${rotulo}`);
    return col(def[0], def[1], def[2], rotulo);
  });
  // Como a API manda: número é número (o CODPROD é NUMBER no Oracle), texto é texto, vazio é null.
  const celula = (bruto, c) => {
    if (bruto === "") return null;
    if (c.chave === "PRODUTO") return bruto;
    return Number(bruto.replace(",", "."));
  };
  const emLista = corpo.map((r) => r.slice(1).map((v, j) => celula(v, colunas[j])));
  const linhas = deListas(colunas, emLista);
  const rodape = rodapeCru.slice(1).map((v, j) => (colunas[j].tipo === "texto" ? null : celula(v, colunas[j])));

  const iRl = colunas.findIndex((c) => c.chave === "RECEITA_LIQUIDA");
  const iAbat = colunas.findIndex((c) => c.chave === "ABAT_DESC");
  const iCod = colunas.findIndex((c) => c.chave === "CODPROD");

  // A ordem padrão reproduz a da 9815 (a exportação sai na ordem da grade, RL decrescente).
  const t0 = performance.now();
  const efetiva = resolverOrdem(null, colunas);
  const ordenadas = ordenar(linhas, efetiva.indice, efetiva.direcao);
  const msRl = performance.now() - t0;
  eq(efetiva, { indice: iRl, direcao: "desc" }, "R58: a padrão é a RL");
  eq(ordenadas.length, 7289, "R58: o Rank vai de 1 a 7.289");
  ok(ordenadas.every((l, i) => l === i), "R58: RL decrescente = a ordem da 9815, linha a linha (estável)");

  const t1 = performance.now();
  const porNome = ordenar(linhas, colunas.findIndex((c) => c.chave === "PRODUTO"), "asc");
  const msNome = performance.now() - t1;
  ok(porNome.length === 7289 && porNome[0] !== undefined, "R58: ordena pelo nome");
  // O tempo só se registra: reprovar pelo relógio falharia à toa numa máquina ocupada.
  console.log(`  (R58: ordenar levou ${msRl.toFixed(0)} ms pela RL e ${msNome.toFixed(0)} ms pelo nome)`);

  // O rodapé que a grade Delphi corta ("5.113.796,59"): a coluna tem de caber os 13 caracteres.
  eq(formatar(rodape[iAbat], colunas[iAbat]), "15.113.796,59", "R58: o rodapé do Abat./Desc.");
  ok(larguraEmCaracteres(linhas, iAbat, colunas[iAbat], rodape[iAbat]) >= 13, "R58: a coluna cabe o rodapé inteiro");

  // A largura de cada coluna numérica, conferida contra o texto de TODAS as linhas: o atalho do
  // maior valor absoluto não pode errar para menos.
  for (let j = 0; j < colunas.length; j++) {
    const c = colunas[j];
    if (c.tipo === "texto") continue;
    let maior = formatar(rodape[j], c).length;
    for (const l of emLista) maior = Math.max(maior, formatar(l[j], c).length);
    eq(larguraEmCaracteres(linhas, j, c, rodape[j]), maior, `R58: a largura de ${c.rotulo} é a do texto mais comprido`);
  }
  eq(colunaDeCodigos(linhas, iCod), true, "R58: CODPROD é coluna de códigos");
  eq(colunaDeCodigos(linhas, colunas.findIndex((c) => c.chave === "PRODUTO")), false, "R58: PRODUTO é nome");

  // A janela nunca passa de 100 linhas no DOM, nem numa tela alta (1.440 px de grade com a
  // linha de 25,5 px da leitura padrão), em qualquer ponto da rolagem.
  let maiorJanela = 0;
  for (let topo = 0; topo <= 7289 * 25.5; topo += 997) {
    const { inicio, fim } = janela(topo, 1440, 25.5, 7289);
    ok(inicio >= 0 && fim <= 7289 && inicio <= fim, "R58: janela dentro da lista");
    maiorJanela = Math.max(maiorJanela, fim - inicio);
  }
  ok(maiorJanela < 100, `R58: no máximo ${maiorJanela} linhas desenhadas de 7.289`);
}

console.log(`✓ rt21 passou — ${n} conferências`);
