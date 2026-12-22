/**
 * rt20 — a página da Rentabilidade, sem navegador e sem API (tarefa 20): o `resumo` do painel
 * recolhido, os grupos do "Agrupar por" contra o catálogo REAL da API (lido do `.cs`), as regras
 * puras do painel (subopções, situação da venda, travas, o que impede apurar, o pedido que sai)
 * e o vigia de silêncio da apuração antes de os cabeçalhos chegarem.
 *
 *   node --experimental-transform-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/9815-rentabilidade/validacao/rt20_resumo_e_painel.mjs
 *
 * Nunca chama a API nem o Oracle: o `fetch` é trocado por um falso.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resumo } from "../../../../client-new-kpi/lib/rentabilidade/resumo.ts";
import {
  GRUPOS_DE_DIMENSOES,
  agruparDimensoes,
  marcarDimensao,
  mudarTipoAnalise,
  impedimento,
  pedidoParaEnvio,
  acrescentarCodigo,
  motivoDaTrava,
  reconciliarTravas,
  limiteDoCampo,
  destinoDoFoco,
} from "../../../../client-new-kpi/lib/rentabilidade/painel.ts";
import { apurar, resultadoDoFluxo, ErroDaApuracao } from "../../../../client-new-kpi/lib/rentabilidade/fluxo.ts";

let n = 0;
const eq = (achou, esperado, oque) => {
  n++;
  assert.deepEqual(achou, esperado, oque);
};
const ok = (cond, oque) => {
  n++;
  assert.ok(cond, oque);
};

// ── O catálogo real, lido do fonte da API ────────────────────────────────────────────────
const aqui = path.dirname(fileURLToPath(import.meta.url));
const fonte = readFileSync(
  path.resolve(aqui, "../../../../api-new-kpi/Application/Features/Rentabilidade/CatalogoDeDimensoes.cs"),
  "utf8",
);
const constantes = Object.fromEntries([...fonte.matchAll(/public const string (\w+) = "(\w+)";/g)].map((m) => [m[1], m[2]]));
const catalogo = [...fonte.matchAll(/\b(?:Sem|Cod|D)\((\w+|"[^"]+"),\s*(\d+),\s*"([^"]+)",\s*(\d+),[^\n]*?(?:pai: "(\w+)")?\)?,?\s*$/gm)].map((m) => ({
  chave: m[1].startsWith('"') ? m[1].slice(1, -1) : constantes[m[1]],
  codigo: Number(m[2]),
  rotulo: m[3],
  posicao: Number(m[4]),
  pai: m[5] ?? null,
}));
eq(catalogo.length, 40, "o catálogo da API tem 40 entradas (37 dimensões + 3 subopções)");
ok(catalogo.every((d) => typeof d.chave === "string" && d.chave.length > 0), "toda chave do catálogo foi resolvida");
eq(catalogo.filter((d) => d.pai).map((d) => [d.chave, d.pai]), [["cnpj", "cliente"], ["categoriacliente", "cliente"], ["cpf", "rca"]],
  "as três subopções e seus pais");

// As dimensões como o /opcoes as manda (temLupa e filtro não importam aqui).
const dimensoes = catalogo.map((d) => ({ ...d, temLupa: false, filtro: "nenhum" }));
const porChave = Object.fromEntries(dimensoes.map((d) => [d.chave, d]));

// ── Grupos do "Agrupar por" ──────────────────────────────────────────────────────────────
eq(GRUPOS_DE_DIMENSOES.map((g) => g.titulo), ["Cliente", "Produto", "Geografia", "Equipe", "Documento", "Fiscal"],
  "os seis grupos da spec §6.1, nessa ordem");
{
  const nosGrupos = GRUPOS_DE_DIMENSOES.flatMap((g) => g.chaves);
  const doCatalogo = new Set(catalogo.map((d) => d.chave));
  eq(nosGrupos.filter((c) => !doCatalogo.has(c)), [], "nenhuma chave dos grupos sobra fora do catálogo da API");
  eq([...doCatalogo].filter((c) => !nosGrupos.includes(c)), [], "toda chave do catálogo da API cai num grupo");
  eq(nosGrupos.length, new Set(nosGrupos).size, "nenhuma chave está em dois grupos");
}
{
  const grupos = agruparDimensoes([...dimensoes].reverse());
  eq(grupos.map((g) => g.titulo), ["Cliente", "Produto", "Geografia", "Equipe", "Documento", "Fiscal"], "sem sobra, sem grupo 'Outras'");
  for (const g of grupos) {
    const posicoes = g.dimensoes.map((d) => d.posicao);
    eq(posicoes, [...posicoes].sort((a, b) => a - b), `grupo ${g.titulo}: na ordem do catálogo`);
  }
  for (const filha of dimensoes.filter((d) => d.pai)) {
    const grupo = grupos.find((g) => g.dimensoes.some((d) => d.chave === filha.chave));
    ok(grupo.dimensoes.some((d) => d.chave === filha.pai), `subopção ${filha.chave} no mesmo grupo do pai ${filha.pai}`);
  }
  // Uma dimensão nova na API não some da tela: cai em "Outras".
  const comNova = agruparDimensoes([...dimensoes, { chave: "nova", codigo: 99, rotulo: "Nova", posicao: 99, pai: null, temLupa: false, filtro: "nenhum" }]);
  eq(comNova.at(-1).titulo, "Outras", "dimensão desconhecida cai em 'Outras'");
  eq(comNova.at(-1).dimensoes.map((d) => d.chave), ["nova"], "… e só ela");
}

// ── resumo ───────────────────────────────────────────────────────────────────────────────
const opcoes = { dimensoes };
const r01 = {
  filiais: ["7"],
  inicio: "2026-11-01",
  fim: "2026-11-30",
  tipoAnalise: "faturamento",
  situacaoVenda: [],
  clienteEspecial: "nao",
  fCont: false,
  deduzirDevolucao: true,
  ckt: false,
  tiposCliente: ["F", "J"],
  tiposVenda: [1, 3, 5, 6, 8],
  agrupamentos: ["rca"],
  filtros: {},
  limiteGrafico: 10,
  fornecedorExclusivo: false,
};
eq(resumo(r01, opcoes, 33.516, "2026-11-30"),
  "Filial 7 · 01/11 a 30/11/2026 · Faturamento · por RCA · %Despesas 33,516 · estoque de 30/11/2026",
  "o R01, como a spec §6.1");
eq(resumo({ ...r01, filiais: ["7", "12", "25"] }, opcoes, 33.516, "2026-11-30"),
  "3 filiais · 01/11 a 30/11/2026 · Faturamento · por RCA · %Despesas 33,516 · estoque de 30/11/2026",
  "várias filiais: a contagem");
eq(resumo(r01, opcoes, null, "2026-11-30"),
  "Filial 7 · 01/11 a 30/11/2026 · Faturamento · por RCA · estoque de 30/11/2026",
  "sem %Desp (sem o acesso 17): o trecho some");
eq(resumo(r01, opcoes, 33.516, null),
  "Filial 7 · 01/11 a 30/11/2026 · Faturamento · por RCA · %Despesas 33,516",
  "sem estoque: o trecho some");
eq(resumo({ ...r01, inicio: "2025-12-15", fim: "2026-01-14", tipoAnalise: "so-devolucao", agrupamentos: ["produto", "rca", "filial"] }, opcoes, 0, null),
  "Filial 7 · 15/12/2025 a 14/01/2026 · Só devolução · por Filial, RCA e Produto · %Despesas 0,000",
  "período que cruza o ano; agrupamentos na ordem do catálogo, não a do clique; %Desp zero aparece");
eq(resumo({ ...r01, inicio: "2026-11-30", fim: "2026-11-30", tipoAnalise: "resultado" }, opcoes, null, "2026-11-30T00:00:00"),
  "Filial 7 · 30/11/2026 · Resultado · por RCA · estoque de 30/11/2026",
  "um dia só; estoque com hora no ISO");
eq(resumo({ ...r01, tipoAnalise: "venda", agrupamentos: ["xyz"] }, opcoes, null, null),
  "Filial 7 · 01/11 a 30/11/2026 · Venda · por xyz",
  "agrupamento fora do catálogo: a chave, em vez de sumir");

// ── Subopções, Exclusivo e situação da venda ─────────────────────────────────────────────
{
  let p = marcarDimensao(r01, dimensoes, "cliente", true);
  p = marcarDimensao(p, dimensoes, "cnpj", true);
  eq(p.agrupamentos, ["rca", "cliente", "cnpj"], "marca o pai e depois a subopção");
  p = marcarDimensao(p, dimensoes, "cliente", false);
  eq(p.agrupamentos, ["rca"], "desmarcar o pai leva as subopções junto");
  eq(marcarDimensao(r01, dimensoes, "cpf", true).agrupamentos, ["rca", "cpf"], "subopção com o pai marcado");
  eq(marcarDimensao(r01, dimensoes, "cnpj", true).agrupamentos, ["rca"], "subopção sem o pai marcado: não entra");
  eq(marcarDimensao(r01, dimensoes, "rca", true).agrupamentos, ["rca"], "marcar de novo não repete");

  let e = marcarDimensao(r01, dimensoes, "fornecprinc", true);
  e = { ...e, fornecedorExclusivo: true };
  e = marcarDimensao(e, dimensoes, "fornecprinc", false);
  eq(e.fornecedorExclusivo, false, "desmarcar o fornecedor principal desliga o Exclusivo");

  const venda = mudarTipoAnalise({ ...r01 }, "venda");
  eq(venda.tipoAnalise, "venda", "muda o tipo");
  const comSituacao = { ...venda, situacaoVenda: ["faturado"] };
  eq(mudarTipoAnalise(comSituacao, "venda").situacaoVenda, ["faturado"], "em VENDA a situação fica");
  eq(mudarTipoAnalise(comSituacao, "faturamento").situacaoVenda, [], "saindo de VENDA a situação volta a TODOS");
}

// ── Travas e o que impede apurar ─────────────────────────────────────────────────────────
const acessos = { veCusto: true, veDespesas: true, veEstoque: true, veCkt: true, filtrosTravados: {} };
eq(impedimento(r01, acessos), null, "o R01 pode apurar");
eq(impedimento({ ...r01, filiais: [] }, acessos), "Escolha ao menos uma filial.", "sem filial");
eq(impedimento({ ...r01, inicio: null }, acessos), "Informe o período.", "sem início");
eq(impedimento({ ...r01, fim: "" }, acessos), "Informe o período.", "fim apagado no campo");
eq(impedimento({ ...r01, inicio: "2026-12-01" }, acessos), "O fim do período não pode ser anterior ao início.", "fim antes do início");
eq(impedimento({ ...r01, agrupamentos: [] }, acessos), "Marque ao menos um agrupamento.", "sem agrupamento");
ok(/fornecedor/i.test(impedimento(r01, { ...acessos, filtrosTravados: { fornecedor: "" } }) ?? ""),
  "fornecedor travado vazio (sem o acesso 10 e PCLIB 3 vazio): impede, dizendo que não há fornecedor liberado");
eq(impedimento(r01, { ...acessos, filtrosTravados: { fornecedor: "197,198" } }), null, "fornecedor travado com códigos: apura");

ok(/22/.test(motivoDaTrava("rca", "123")), "a razão da trava do RCA cita o acesso 22");
ok(/21/.test(motivoDaTrava("comprador", "4893")), "a do comprador cita o 21");
ok(/10/.test(motivoDaTrava("fornecedor", "197")), "a do fornecedor cita o 10");
ok(/nenhum fornecedor/i.test(motivoDaTrava("fornecedor", "")), "fornecedor vazio: diz que não há nenhum liberado");
ok(/RCA/.test(motivoDaTrava("ga", "5,6")), "a do GA diz que vale com o RCA vazio");

// ── O pedido que sai ─────────────────────────────────────────────────────────────────────
{
  const travados = { rca: "123", comprador: "4893" };
  const enviado = pedidoParaEnvio(
    { ...r01, filtros: { rca: "999", comprador: "4893", produto: "  ", cliente: " 197, 198 ", icms: "12,5; 7" } },
    { ...acessos, filtrosTravados: travados },
  );
  eq(enviado.filtros, { rca: "123", comprador: "4893", cliente: "197, 198", icms: "12,5; 7" },
    "travado sempre com o valor da API; vazio não vai; texto aparado");
  const comGa = { ...acessos, filtrosTravados: { ga: "5,6" } };
  eq(pedidoParaEnvio({ ...r01, filtros: { ga: "5,6" } }, comGa).filtros, { ga: "5,6" }, "GA travado com o RCA vazio: vai");
  eq(pedidoParaEnvio({ ...r01, filtros: { ga: "5,6", rca: "17" } }, comGa).filtros, { rca: "17" },
    "GA travado com RCA preenchido: não vai (a 9815 só impõe o GA com o RCA vazio, §10 nº 16)");
  const semVenda = pedidoParaEnvio({ ...r01, situacaoVenda: ["faturado"] }, acessos);
  eq(semVenda.situacaoVenda, [], "situação da venda só vai em VENDA");
  eq(pedidoParaEnvio({ ...r01, fCont: true, ckt: true }, { ...acessos, veCusto: false, veCkt: false }).fCont, false,
    "FCont não vai sem o acesso 15");
  eq(pedidoParaEnvio({ ...r01, fCont: true, ckt: true }, { ...acessos, veCusto: false, veCkt: false }).ckt, false,
    "CKT não vai sem o acesso 48");
}

// ── Travas que mudam com o painel já editado (correção 1, item 8) ────────────────────────
// O `/opcoes` tem staleTime de 1 min: um acesso ganho ou perdido muda os travados com o pedido
// da pessoa já editado. Trava que deixou de existir não pode seguir no pedido como filtro.
{
  const antes = { rca: "123", ga: "5,6" };
  const editado = { ...r01, filtros: { rca: "123", ga: "5,6", cliente: "197" } };
  eq(reconciliarTravas(editado, antes, antes), editado, "travas iguais: o mesmo objeto, nada muda");
  ok(reconciliarTravas(editado, antes, { ...antes }) === editado, "travas com o mesmo conteúdo: o mesmo objeto");
  eq(reconciliarTravas(editado, antes, {}).filtros, { cliente: "197" },
    "ganhou o 22 e o PCLIB 7 total: RCA e GA travados saem; o que a pessoa digitou fica");
  eq(reconciliarTravas(editado, antes, { rca: "456" }).filtros, { rca: "456", cliente: "197" },
    "trava que mudou de valor: o novo valor; trava que sumiu: sai");
  eq(reconciliarTravas({ ...r01, filtros: { cliente: "197" } }, {}, { comprador: "4893" }).filtros,
    { cliente: "197", comprador: "4893" }, "perdeu o 21: o comprador entra travado");
  // E o envio, com a trava antiga ainda no pedido, não a manda de volta à API.
  eq(pedidoParaEnvio(reconciliarTravas(editado, antes, {}), { ...acessos, filtrosTravados: {} }).filtros, { cliente: "197" },
    "o envio depois da reconciliação não leva a trava antiga");
}

// ── Colunas no gráfico (correção 1, item 9) ──────────────────────────────────────────────
eq(limiteDoCampo("12", 10), 12, "número: ele");
eq(limiteDoCampo("", 10), 10, "campo vazio ao sair: o padrão, não zero");
eq(limiteDoCampo("  ", 10), 10, "só espaço: o padrão");
eq(limiteDoCampo("abc", 10), 10, "texto: o padrão");
eq(limiteDoCampo("7,9", 10), 7, "decimal: a parte inteira");
eq(limiteDoCampo("-3", 10), 0, "negativo: zero (a API recusa negativo)");
eq(limiteDoCampo("0", 10), 0, "zero digitado é zero");

// ── Para onde vai o foco quando a apuração termina (correção 1, item 1) ──────────────────
// O Cancelar desmonta ao cancelar ou concluir; o foco que estava nele cairia no <body>.
eq(destinoDoFoco("apurando", "pronto", true, true), "resumo", "concluiu com o foco perdido: o resumo (o painel está recolhido)");
eq(destinoDoFoco("apurando", "parado", true, false), "apurar", "cancelou a primeira (sem grade, painel aberto): o Apurar");
eq(destinoDoFoco("apurando", "falhou", true, false), "apurar", "falhou sem grade: o Apurar");
eq(destinoDoFoco("apurando", "falhou", true, true), "resumo", "falhou com a grade anterior: o resumo");
eq(destinoDoFoco("apurando", "pronto", false, true), null, "o foco estava em outro lugar (editando um filtro): não se rouba");
eq(destinoDoFoco("pronto", "pronto", true, true), null, "sem transição de apurando: nada");
eq(destinoDoFoco("parado", "apurando", true, true), null, "começar a apurar não mexe no foco");

// ── Lupa: acrescentar o código escolhido ao filtro ───────────────────────────────────────
eq(acrescentarCodigo("", "197"), "197", "campo vazio");
eq(acrescentarCodigo("197", "198"), "197, 198", "acrescenta com vírgula");
eq(acrescentarCodigo("197, 198,", "199"), "197, 198, 199", "vírgula sobrando não vira item vazio");
eq(acrescentarCodigo("197, 198", "198"), "197, 198", "código repetido não entra de novo");

// ── Vigia de silêncio antes dos cabeçalhos (carry da revisão da tarefa 19) ───────────────
const fetchOriginal = globalThis.fetch;
const cod = new TextEncoder();
const pedido = r01;
{
  // A API travou antes de mandar o cabeçalho: o fetch só termina se for abortado.
  let sinal = null;
  globalThis.fetch = (url, init) => {
    sinal = init.signal;
    return new Promise((_, rejeitar) =>
      init.signal.addEventListener("abort", () => rejeitar(init.signal.reason ?? new DOMException("aborted", "AbortError")), { once: true }));
  };
  const ctl = new AbortController();
  let erro = null;
  const antes = Date.now();
  try { await resultadoDoFluxo(apurar(pedido, ctl.signal, 40), ctl.signal); } catch (e) { erro = e; }
  ok(erro instanceof ErroDaApuracao, "sem cabeçalho além do limite: ErroDaApuracao, e não 'apurando' para sempre");
  ok(/responder/.test(erro?.message ?? ""), "a razão diz que o servidor não respondeu");
  eq(erro?.status, 0, "status 0 (conexão perdida)");
  ok(sinal.aborted, "o fetch foi abortado (o BFF e a API recebem o cancelamento)");
  ok(Date.now() - antes < 2000, "desistiu no limite, não no tempo do navegador");
}
{
  // Cancelar antes do limite continua sendo cancelamento (null), não silêncio.
  globalThis.fetch = (url, init) =>
    new Promise((_, rejeitar) =>
      init.signal.addEventListener("abort", () => rejeitar(new DOMException("aborted", "AbortError")), { once: true }));
  const ctl = new AbortController();
  const andamento = resultadoDoFluxo(apurar(pedido, ctl.signal, 5000), ctl.signal);
  ctl.abort();
  eq(await andamento, null, "cancelar antes do cabeçalho: null, sem erro");
}
{
  // Depois do cabeçalho o limite do fetch não vale mais: um fluxo que dura mais que ele, com
  // batimentos dentro do prazo, chega ao fim. Se o relógio do fetch sobrevivesse ao cabeçalho,
  // o corpo cairia junto aos 60 ms.
  const resultado = { colunas: [], linhas: [], rodape: [], percentualDespesas: null, estoqueApuradoEm: null, filtroAplicado: pedido, base: { id: "Epoca", rotulo: "Época" } };
  const pacotes = [
    { tipo: "inicio", dados: { base: resultado.base, inicio: "2026-12-22T10:00:00-03:00" } },
    { tipo: "aguarde", dados: { segundos: 15 } },
    { tipo: "aguarde", dados: { segundos: 30 } },
    { tipo: "aguarde", dados: { segundos: 45 } },
    { tipo: "resultado", dados: resultado },
  ];
  globalThis.fetch = async (url, init) => {
    const corpo = new ReadableStream({
      async start(c) {
        for (const p of pacotes) {
          if (init.signal.aborted) return;
          c.enqueue(cod.encode(JSON.stringify(p) + "\n"));
          await new Promise((r) => setTimeout(r, 35));
        }
        c.close();
      },
    });
    return new Response(corpo, { status: 200 });
  };
  const ctl = new AbortController();
  const r = await resultadoDoFluxo(apurar(pedido, ctl.signal, 60), ctl.signal);
  eq(r, resultado, "fluxo mais longo que o limite do cabeçalho, com batimentos: chega ao resultado");
}
globalThis.fetch = fetchOriginal;

console.log(`✓ rt20 passou — ${n} conferências`);
