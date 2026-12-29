/**
 * rt19 — o front da Rentabilidade, sem navegador e sem API (tarefa 19): o pedido padrão, o aviso
 * de pedido pesado, a leitura do NDJSON, os dois caminhos de erro da apuração (400 em JSON antes
 * do fluxo; `falha` dentro dele) e as transições de estado do hook (cancelar inclusive).
 *
 *   node --experimental-transform-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/9815-rentabilidade/validacao/rt19_pedido_e_fluxo.mjs
 *
 * Nunca chama a API nem o Oracle: o `fetch` é trocado por um falso.
 */
import assert from "node:assert/strict";
import { lerNdjson } from "../../../../client-new-kpi/lib/loteDeDetalhe.ts";
import { pedidoPadrao, pedidoPesado } from "../../../../client-new-kpi/lib/rentabilidade/pedido.ts";
import {
  apurar,
  daMesmaBase,
  resultadoDoFluxo,
  ErroDaApuracao,
} from "../../../../client-new-kpi/lib/rentabilidade/fluxo.ts";
import {
  estadoInicial,
  reduzir,
} from "../../../../client-new-kpi/lib/rentabilidade/estado.ts";
import { ApiError } from "../../../../client-new-kpi/services/apiClient.ts";
import { comListas, pacotesDe } from "./_linhas.mjs";

let n = 0;
const eq = (achou, esperado, oque) => {
  n++;
  assert.deepEqual(achou, esperado, oque);
};
const ok = (cond, oque) => {
  n++;
  assert.ok(cond, oque);
};

const cod = new TextEncoder();
function fluxoDeBytes(pedacos) {
  return new ReadableStream({
    start(c) {
      for (const p of pedacos) c.enqueue(typeof p === "string" ? cod.encode(p) : p);
      c.close();
    },
  });
}
const lerTudo = async (gen) => {
  const lidos = [];
  for await (const p of gen) lidos.push(p);
  return lidos;
};

// ── pedidoPadrao: os padrões vêm do /opcoes ────────────────────────────────────────────
const opcoes = {
  filiais: [
    { codFilial: "7", label: "7 - MATRIZ", empresa: "ÉPOCA", empresaCodigo: "1", unidade: "MATRIZ", uf: "MG", ordem: 1 },
  ],
  tiposVenda: [],
  dimensoes: [],
  acessos: { veCusto: true, veDespesas: true, veEstoque: false, veCkt: false, filtrosTravados: { rca: "123" } },
  padroes: {
    tipoAnalise: "faturamento",
    clienteEspecial: "nao",
    deduzirDevolucao: true,
    tiposCliente: ["F", "J"],
    tiposVenda: [1, 3, 5, 6, 8],
    limiteGrafico: 10,
  },
};
const padrao = pedidoPadrao(opcoes);
eq(padrao.tipoAnalise, "faturamento", "padrão: FATURAMENTO");
eq(padrao.clienteEspecial, "nao", "padrão: cliente especial NÃO");
eq(padrao.deduzirDevolucao, true, "padrão: deduzir devolução SIM");
eq(padrao.tiposCliente, ["F", "J"], "padrão: CPF e CNPJ");
eq(padrao.tiposVenda, [1, 3, 5, 6, 8], "padrão: tipos de venda 1,3,5,6,8");
eq(padrao.limiteGrafico, 10, "padrão: limite do gráfico 10");
eq([padrao.fCont, padrao.ckt, padrao.fornecedorExclusivo], [false, false, false], "padrão: FCont, CKT e exclusivo desligados");
eq(padrao.situacaoVenda, [], "padrão: situação da venda sem filtro");
eq(padrao.agrupamentos, [], "padrão: nenhum agrupamento (a pessoa escolhe)");
eq([padrao.inicio, padrao.fim], [null, null], "padrão: sem período (é obrigatório e a pessoa informa)");
eq(padrao.comparacao, null, "padrão: um período só");
eq(padrao.filiais, ["7"], "uma filial só na sessão: já vem marcada");
eq(padrao.filtros, { rca: "123" }, "o filtro travado já entra no pedido");
// Os padrões da API, não constantes do front: mudar o /opcoes muda o pedido.
const outro = pedidoPadrao({ ...opcoes, padroes: { ...opcoes.padroes, tiposVenda: [2], limiteGrafico: 20 } });
eq([outro.tiposVenda, outro.limiteGrafico], [[2], 20], "o pedido segue os padrões do /opcoes");
// Não compartilha referência com as opções.
padrao.tiposVenda.push(99);
eq(opcoes.padroes.tiposVenda, [1, 3, 5, 6, 8], "mexer no pedido não mexe nas opções");
eq(pedidoPadrao({ ...opcoes, filiais: [...opcoes.filiais, { ...opcoes.filiais[0], codFilial: "8" }] }).filiais, [],
  "duas filiais na sessão: nenhuma marcada");

// ── pedidoPesado ────────────────────────────────────────────────────────────────────────
const base = { ...pedidoPadrao(opcoes), agrupamentos: ["rca"] };
ok(typeof pedidoPesado({ ...base, filiais: ["7", "8"], inicio: "2026-09-01", fim: "2026-11-30" }) === "string",
  "duas filiais em 01/09–30/11: aviso");
eq(pedidoPesado({ ...base, filiais: ["7"], inicio: "2026-11-01", fim: "2026-11-30" }), null, "uma filial em novembro: sem aviso");
eq(pedidoPesado({ ...base, filiais: ["7", "8"], inicio: "2026-11-01", fim: "2026-11-30" }), null, "duas filiais em um mês: sem aviso");
eq(pedidoPesado({ ...base, filiais: ["7"], inicio: "2026-01-01", fim: "2026-12-31" }), null, "uma filial em um ano: sem aviso");
ok(typeof pedidoPesado({ ...base, filiais: ["7", "8"], inicio: "2026-12-15", fim: "2027-01-10" }) === "string",
  "duas filiais, período que cruza o ano: aviso");
ok(/NF/.test(pedidoPesado({ ...base, filiais: ["7"], inicio: "2026-11-01", fim: "2026-11-30", agrupamentos: ["nf"] })),
  "agrupamento por nf: aviso que cita a NF");
ok(/pedido/i.test(pedidoPesado({ ...base, filiais: ["7"], inicio: "2026-11-01", fim: "2026-11-30", agrupamentos: ["rca", "pedido"] })),
  "agrupamento por pedido: aviso que cita o pedido");
eq(pedidoPesado({ ...base, filiais: ["7", "8"], inicio: null, fim: null }), null, "sem período ainda: sem aviso (a validação é outra)");
{
  const dois = pedidoPesado({ ...base, filiais: ["7", "8"], inicio: "2026-09-01", fim: "2026-11-30", agrupamentos: ["nf"] });
  ok(/filial/.test(dois) && /NF/.test(dois), "os dois motivos juntos aparecem no mesmo aviso");
}

{
  // Na comparação os meses dos dois períodos se somam: são duas consultas.
  const nov = { ...base, inicio: "2026-11-01", fim: "2026-11-30", comparacao: { inicio: "2026-10-01", fim: "2026-10-31" } };
  ok(/dois períodos/.test(pedidoPesado({ ...nov, filiais: ["7", "8"] })), "duas filiais, novembro contra outubro: aviso que cita os dois períodos");
  eq(pedidoPesado({ ...nov, filiais: ["7"] }), null, "uma filial, novembro contra outubro: sem aviso");
  eq(pedidoPesado({ ...nov, filiais: ["7", "8"], comparacao: { inicio: null, fim: null } }), null,
    "o segundo período ainda vazio: sem aviso (a validação é outra)");
}

// ── lerNdjson genérico: ordem e pacote partido ──────────────────────────────────────────
const tres = '{"tipo":"inicio","dados":{"base":{"id":"Epoca","rotulo":"Época Distribuição"}}}\n{"tipo":"aguarde","dados":{"segundos":15}}\n{"tipo":"falha","dados":{"mensagem":"x"}}\n';
eq((await lerTudo(lerNdjson(fluxoDeBytes([tres])))).map((p) => p.tipo), ["inicio", "aguarde", "falha"], "três pacotes na ordem");
const bytes = cod.encode(tres);
const corte = bytes.indexOf(0xc3) + 1; // no meio do "é" de Época
eq((await lerTudo(lerNdjson(fluxoDeBytes([bytes.slice(0, corte), bytes.slice(corte, corte + 40), bytes.slice(corte + 40)])))).map((p) => p.tipo),
  ["inicio", "aguarde", "falha"], "pacote partido em chunks, inclusive no meio de um caractere");
eq((await lerTudo(lerNdjson(fluxoDeBytes([bytes.slice(0, corte), bytes.slice(corte)]))))[0].dados.base.rotulo,
  "Época Distribuição", "o acento sobrevive à quebra");

// ── apurar / resultadoDoFluxo: os dois caminhos de erro ─────────────────────────────────
const fetchOriginal = globalThis.fetch;
function falsoFetch(resposta) {
  const chamadas = [];
  globalThis.fetch = async (url, init) => {
    chamadas.push({ url, init });
    return typeof resposta === "function" ? resposta(init) : resposta;
  };
  return chamadas;
}
const json = (status, corpo) =>
  new Response(JSON.stringify(corpo), { status, headers: { "Content-Type": "application/json" } });
const ndjson = (linhas) =>
  new Response(fluxoDeBytes([linhas.map((l) => JSON.stringify(l)).join("\n") + "\n"]), {
    status: 200,
    headers: { "Content-Type": "application/x-ndjson" },
  });
const pedido = { ...base, filiais: ["7"], inicio: "2026-11-01", fim: "2026-11-30" };
const resultado = {
  colunas: [{ chave: "RECEITA_BRUTA", rotulo: "Receita Bruta", tipo: "valor", casas: 2 }],
  linhas: [[5341475.53]],
  rodape: [38903669.88],
  percentualDespesas: 33.516,
  estoqueApuradoEm: null,
  filtroAplicado: pedido,
  base: { id: "Epoca", rotulo: "Época Distribuição" },
  comparacao: null,
};
const [cabecalho, linhas, fim] = pacotesDe(resultado);
const inicio = { tipo: "inicio", dados: { base: resultado.base, inicio: "2026-12-21T19:45:58-03:00" } };

// Sucesso: POST no BFF, com corpo, sem cache, com o signal.
{
  const chamadas = falsoFetch(ndjson([inicio, { tipo: "aguarde", dados: { segundos: 15 } }, cabecalho, linhas, fim]));
  const ctl = new AbortController();
  const r = await resultadoDoFluxo(apurar(pedido, ctl.signal), ctl.signal);
  eq(comListas(r), resultado, "os três pacotes viram o resultado");
  eq(chamadas[0].url, "/api/rentabilidade/apuracao", "POST no BFF");
  eq(chamadas[0].init.method, "POST", "método POST");
  eq(JSON.parse(chamadas[0].init.body), pedido, "o corpo é o pedido");
  ok(chamadas[0].init.signal instanceof AbortSignal, "o fetch leva um signal (cancelar chega ao servidor)");
  eq(chamadas[0].init.cache, "no-store", "dado financeiro nunca sai de cache");
}

// Caminho 1: 400 em JSON antes do fluxo.
{
  falsoFetch(json(400, { sucesso: false, mensagem: "Informe o período." }));
  const ctl = new AbortController();
  let erro = null;
  try { await resultadoDoFluxo(apurar(pedido, ctl.signal), ctl.signal); } catch (e) { erro = e; }
  ok(erro instanceof ErroDaApuracao, "400: ErroDaApuracao");
  eq(erro.message, "Informe o período.", "400: a razão da API");
  eq(erro.status, 400, "400: o status vai junto");
}
// 400 automático do MVC (ProblemDetails, sem envelope).
{
  falsoFetch(json(400, { title: "One or more validation errors occurred.", errors: { Filtros: ["The Filtros field is required."] } }));
  const ctl = new AbortController();
  let erro = null;
  try { await resultadoDoFluxo(apurar(pedido, ctl.signal), ctl.signal); } catch (e) { erro = e; }
  ok(erro instanceof ErroDaApuracao && /Filtros/.test(erro.message), "400 do MVC: a primeira mensagem de validação");
}
// 403: filial fora da sessão.
{
  falsoFetch(json(403, { sucesso: false, mensagem: "Você não tem acesso à filial 25." }));
  const ctl = new AbortController();
  let erro = null;
  try { await resultadoDoFluxo(apurar(pedido, ctl.signal), ctl.signal); } catch (e) { erro = e; }
  ok(erro instanceof ErroDaApuracao && erro.message === "Você não tem acesso à filial 25." && erro.status === 403,
    "403: a mensagem da API");
}
// 401 e corpo que não é JSON.
{
  falsoFetch(new Response("<html>", { status: 502 }));
  const ctl = new AbortController();
  let erro = null;
  try { await resultadoDoFluxo(apurar(pedido, ctl.signal), ctl.signal); } catch (e) { erro = e; }
  ok(erro instanceof ErroDaApuracao && /502/.test(erro.message), "corpo sem JSON: mensagem com o status");
  falsoFetch(json(401, { sucesso: false, mensagem: "x" }));
  erro = null;
  try { await resultadoDoFluxo(apurar(pedido, ctl.signal), ctl.signal); } catch (e) { erro = e; }
  ok(erro instanceof ErroDaApuracao && /sessão/.test(erro.message), "401: pede para entrar de novo");
}
// Rede fora.
{
  globalThis.fetch = async () => { throw new TypeError("fetch failed"); };
  const ctl = new AbortController();
  let erro = null;
  try { await resultadoDoFluxo(apurar(pedido, ctl.signal), ctl.signal); } catch (e) { erro = e; }
  ok(erro instanceof ErroDaApuracao && /conectar/.test(erro.message), "sem rede: não foi possível conectar");
}

// Caminho 2: `falha` dentro do fluxo (200).
{
  falsoFetch(ndjson([inicio, { tipo: "falha", dados: { mensagem: "Não foi possível apurar: a base Época Distribuição não respondeu." } }]));
  const ctl = new AbortController();
  let erro = null;
  try { await resultadoDoFluxo(apurar(pedido, ctl.signal), ctl.signal); } catch (e) { erro = e; }
  ok(erro instanceof ErroDaApuracao, "falha no fluxo: ErroDaApuracao");
  eq(erro.message, "Não foi possível apurar: a base Época Distribuição não respondeu.", "falha no fluxo: a razão do pacote");
  eq(erro.status, 200, "falha no fluxo: status 200");
}
// A base da resposta (daMesmaBase, a `exigirMesmaBase` da DRE): conferida no `inicio`, para parar
// logo, e no `cabecalho`. Sem a base da sessão, ou sem a da resposta, também recusa.
{
  const minas = { id: "MinasRural", rotulo: "Minas Rural" };
  const rodar = async (pacotes, baseDaSessao) => {
    let cancelado = false;
    const corpo = new ReadableStream({
      start(c) { for (const p of pacotes) c.enqueue(cod.encode(JSON.stringify(p) + "\n")); },
      cancel() { cancelado = true; },
    });
    falsoFetch(new Response(corpo, { status: 200 }));
    const ctl = new AbortController();
    const vistos = [];
    try {
      const r = await resultadoDoFluxo(daMesmaBase(apurar(pedido, ctl.signal), baseDaSessao), ctl.signal, undefined, (p) => vistos.push(p.tipo));
      return { r, erro: null, vistos, cancelado };
    } catch (erro) {
      return { r: null, erro, vistos, cancelado };
    }
  };
  const aguarde = { tipo: "aguarde", dados: { segundos: 15 } };

  const mesma = await rodar([inicio, aguarde, cabecalho, linhas, fim], "Epoca");
  eq([comListas(mesma.r), mesma.erro], [resultado, null], "mesma base: o resultado passa intacto");
  eq(mesma.vistos, ["inicio", "aguarde", "cabecalho", "linhas", "fim"], "… e todos os pacotes chegam a quem consome");

  const noInicio = await rodar([{ ...inicio, dados: { ...inicio.dados, base: minas } }, aguarde, cabecalho], "Epoca");
  ok(noInicio.erro instanceof ErroDaApuracao, "outra base no inicio: ErroDaApuracao");
  ok(noInicio.erro.message.includes("veio de outra base (MinasRural)") && noInicio.erro.message.includes("não foram exibidos"),
    "… com a mensagem que a DRE usa");
  eq([noInicio.vistos, noInicio.cancelado], [[], true], "… sem ler mais nada, e com o fluxo solto (a API cancela a consulta)");

  const noCabecalho = await rodar([inicio, aguarde, { tipo: "cabecalho", dados: { ...cabecalho.dados, base: minas } }, linhas, fim], "Epoca");
  ok(noCabecalho.erro instanceof ErroDaApuracao && noCabecalho.erro.message.includes("MinasRural") && noCabecalho.r === null,
    "outra base no cabeçalho: os números não saem");
  eq([noCabecalho.vistos, noCabecalho.cancelado], [["inicio", "aguarde"], true], "… e nenhuma linha é lida");

  const semBase = await rodar([{ tipo: "inicio", dados: { inicio: inicio.dados.inicio } }, cabecalho], "Epoca");
  ok(semBase.erro instanceof ErroDaApuracao && semBase.erro.message.includes("(nenhuma)"), "resposta sem base: recusada");
  const semSessao = await rodar([inicio, cabecalho], undefined);
  ok(semSessao.erro instanceof ErroDaApuracao && /base da sessão/.test(semSessao.erro.message), "sessão sem base: recusada");

  const recusa = await rodar([inicio, { tipo: "falha", dados: { mensagem: "Sem acesso." } }], "Epoca");
  eq(recusa.erro?.message, "Sem acesso.", "o pacote falha, que não traz base, segue com a razão dele");
}
// Fluxo que acaba sem `fim` nem `falha` (e sem cancelamento): erro, não silêncio.
{
  falsoFetch(ndjson([inicio]));
  const ctl = new AbortController();
  let erro = null;
  try { await resultadoDoFluxo(apurar(pedido, ctl.signal), ctl.signal); } catch (e) { erro = e; }
  ok(erro instanceof ErroDaApuracao && /encerrad|interromp/i.test(erro.message), "fluxo cortado: erro com a razão");
}
// Cancelar: o signal aborta o fetch, e o resultado é `null`, sem erro.
{
  let sinal = null;
  globalThis.fetch = (url, init) => {
    sinal = init.signal;
    return new Promise((_, rejeitar) =>
      init.signal.addEventListener("abort", () => rejeitar(new DOMException("aborted", "AbortError")), { once: true }));
  };
  const ctl = new AbortController();
  const andamento = resultadoDoFluxo(apurar(pedido, ctl.signal), ctl.signal);
  ctl.abort();
  eq(await andamento, null, "cancelado antes da resposta: null, sem erro");
  ok(sinal.aborted, "o signal do fetch foi abortado (o servidor recebe o cancelamento)");
}
// Cancelar com o fluxo já aberto.
{
  const corpo = new ReadableStream({
    start(c) { c.enqueue(cod.encode(JSON.stringify(inicio) + "\n")); },
    cancel() { corpo.cancelado = true; },
  });
  globalThis.fetch = async () => new Response(corpo, { status: 200 });
  const ctl = new AbortController();
  const andamento = resultadoDoFluxo(apurar(pedido, ctl.signal), ctl.signal, undefined, () => ctl.abort());
  eq(await andamento, null, "cancelado no meio do fluxo: null, sem erro");
}
globalThis.fetch = fetchOriginal;

// ── estado do hook (reducer puro) ───────────────────────────────────────────────────────
{
  let s = estadoInicial;
  eq([s.estado, s.resultado, s.anterior, s.erro, s.segundos], ["parado", null, null, null, 0], "começa parado");
  s = reduzir(s, { tipo: "iniciar" });
  eq([s.estado, s.anterior], ["apurando", null], "apurando, sem grade anterior");
  s = reduzir(s, { tipo: "segundos", segundos: 7 });
  eq(s.segundos, 7, "os segundos andam");
  // Cancelar sem resultado anterior: parado.
  s = reduzir(s, { tipo: "cancelar" });
  eq([s.estado, s.resultado, s.erro], ["parado", null, null], "cancelar sem anterior volta a parado");
  // Concluir.
  s = reduzir(reduzir(estadoInicial, { tipo: "iniciar" }), { tipo: "concluir", resultado });
  eq([s.estado, s.resultado, s.anterior], ["pronto", resultado, null], "concluir: pronto com o resultado");
  // Nova apuração: o resultado vira `anterior` enquanto apura.
  s = reduzir(s, { tipo: "iniciar" });
  eq([s.estado, s.resultado, s.anterior, s.segundos], ["apurando", null, resultado, 0], "apurando: o último resultado fica em `anterior`");
  // Reiniciar no meio (apurar de novo) não perde a anterior.
  eq(reduzir(s, { tipo: "iniciar" }).anterior, resultado, "apurar de novo no meio mantém a anterior");
  // Cancelar com anterior: volta a pronto com ela (Foco da revisão nº 3).
  const cancelado = reduzir(s, { tipo: "cancelar" });
  eq([cancelado.estado, cancelado.resultado, cancelado.anterior, cancelado.erro], ["pronto", resultado, null, null],
    "cancelar com anterior volta a pronto com ela, sem erro");
  // Falha: falhou, erro = razão, e a grade anterior continua utilizável.
  const falhou = reduzir(s, { tipo: "falhar", erro: "Informe o período." });
  eq([falhou.estado, falhou.erro, falhou.resultado, falhou.anterior], ["falhou", "Informe o período.", resultado, null],
    "falhar: erro com a razão e a grade anterior utilizável");
  eq(reduzir(reduzir(estadoInicial, { tipo: "iniciar" }), { tipo: "falhar", erro: "x" }).resultado, null, "falhar sem anterior: sem resultado");
  // Nova apuração limpa o erro.
  eq(reduzir(falhou, { tipo: "iniciar" }).erro, null, "apurar de novo limpa o erro");
  // Eventos fora de hora são ignorados.
  eq(reduzir(estadoInicial, { tipo: "cancelar" }), estadoInicial, "cancelar parado não muda nada");
  eq(reduzir(estadoInicial, { tipo: "segundos", segundos: 3 }), estadoInicial, "segundos fora de apuração não mudam nada");
  eq(reduzir(estadoInicial, { tipo: "concluir", resultado }), estadoInicial, "concluir fora de apuração não muda nada");
  eq(reduzir(estadoInicial, { tipo: "falhar", erro: "x" }), estadoInicial, "falhar fora de apuração não muda nada");
}

ok(ApiError !== undefined, "o ApiError do apiClient continua exportado");
console.log(`✓ rt19 passou — ${n} conferências`);
