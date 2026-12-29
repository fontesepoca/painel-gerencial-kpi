/**
 * rt20 — a página da Rentabilidade, sem navegador e sem API (tarefa 20): o `resumo` (a legenda
 * do resultado), os grupos do "Agrupar por" contra o catálogo REAL da API (lido do `.cs`), as
 * regras puras do painel (subopções, situação da venda, travas, o que impede apurar, o pedido que
 * sai) e o vigia de silêncio da apuração antes de os cabeçalhos chegarem.
 *
 * Tarefa 20b (a barra compacta): a cadeia de agrupamento na ordem do catálogo, o rótulo curto e
 * as etiquetas de filtro, o balão de opções alteradas, a busca de dimensões, o `mesmoPedido` do
 * aviso de filtros mudados, o resumo do seletor de filiais e o novo destino do foco.
 *
 * Tarefa 20c (o cabeçalho no padrão da DRE, com os filtros em modais): o menu de modo do Período
 * (compartilhado com a DRE), os atalhos de período em datas de dia,
 * o texto do campo "Agrupar e filtrar" e a posição da lista da lupa dentro do modal.
 *
 *   node --experimental-transform-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/9815-rentabilidade/validacao/rt20_resumo_e_painel.mjs
 *
 * Nunca chama a API nem o Oracle: o `fetch` é trocado por um falso.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fatosDoResumo, nomeCurtoDoPeriodo, resumo } from "../../../../client-new-kpi/lib/rentabilidade/resumo.ts";
import { fatosDoResultado } from "../../../../client-new-kpi/lib/rentabilidade/formato.ts";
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
  cadeiaDeAgrupamento,
  rotuloCurto,
  etiquetasDeFiltro,
  opcoesAlteradas,
  opcoesDiferentes,
  avisoDoExclusivo,
  avisoDosPedidosSemImposto,
  faseDasOpcoes,
  filtrarDimensoes,
  mesmoPedido,
  resumoDoAgrupamento,
  posicaoDaLupa,
  foraDoPadrao,
  botaoAVista,
} from "../../../../client-new-kpi/lib/rentabilidade/painel.ts";
import { resumoDasFiliais, tituloDasFiliais } from "../../../../client-new-kpi/lib/seletorDeFiliais.ts";
import { itensDoMenuDePeriodo } from "../../../../client-new-kpi/lib/menuDePeriodo.ts";
import { MODOS } from "../../../../client-new-kpi/lib/modosDePeriodo.ts";
import { atalhosPeriodo } from "../../../../client-new-kpi/lib/periodos.ts";
import { MODOS_DE_PERIODO, atalhosDaRentabilidade } from "../../../../client-new-kpi/lib/rentabilidade/periodo.ts";
import { apurar, resultadoDoFluxo, ErroDaApuracao } from "../../../../client-new-kpi/lib/rentabilidade/fluxo.ts";
import { comListas, guardado, pacotesDe } from "./_linhas.mjs";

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

// ── A barra do resultado em pares rótulo/valor (fatosDoResumo, fatosDoResultado) ──
const par = (fatos) => fatos.map((x) => `${x.rotulo}=${x.valor}`).join(" | ");
eq(par(fatosDoResumo(r01, opcoes, 33.516, "2026-11-30")),
  "Filial=7 | Período=01/11 a 30/11/2026 | Análise=Faturamento | Agrupado por=RCA | %Despesas=33,516 | Estoque de=30/11/2026",
  "R01 em pares: os mesmos trechos do resumo");
eq(par(fatosDoResumo({ ...r01, filiais: ["7", "12", "25"], agrupamentos: ["produto", "rca", "filial"] }, opcoes, null, null)),
  "Filiais=7, 12 e 25 | Período=01/11 a 30/11/2026 | Análise=Faturamento | Agrupado por=Filial › RCA › Produto",
  "até cinco filiais pelo código; agrupamentos como cadeia, na ordem do catálogo");
eq(fatosDoResumo({ ...r01, filiais: ["1", "2", "3", "4", "5", "6"] }, opcoes, null, null)[0].valor, "6 filiais",
  "mais de cinco filiais: a quantidade");
eq(fatosDoResumo(r01, opcoes, 33.516, "2026-11-30").map((x) => x.texto).join(" · "), resumo(r01, opcoes, 33.516, "2026-11-30"),
  "o resumo é a junção dos textos dos fatos");
eq(par(fatosDoResultado(12086, 69_000)), "Linhas=12.086 | Apurado em=1 min 9 s", "linhas e duração");
eq(par(fatosDoResultado(0, null)), "Linhas=nenhuma", "sem duração conhecida, só as linhas");
eq(par(fatosDoResultado(275, 64_000, 33.516, "2026-11-30T00:00:00")),
  "%Despesas=33,516 | Estoque de=30/11/2026 | Linhas=275 | Apurado em=1 min 4 s",
  "com %Desp e estoque, eles vêm antes das linhas");
eq(par(fatosDoResultado(275, null, 0, null)), "%Despesas=0,000 | Linhas=275", "%Desp zero aparece");
eq(par(fatosDoResultado(286, null, 33.516, "2026-11-30", { percentualDespesas: 31.2, estoqueApuradoEm: "2026-10-31" })),
  "%Despesas=33,516 vs 31,200 | Estoque de=30/11/2026 vs 31/10/2026 | Linhas=286", "comparação: os dois períodos, na ordem da grade");
eq(par(fatosDoResultado(286, null, 33.516, null, { percentualDespesas: null, estoqueApuradoEm: null })),
  "%Despesas=33,516 vs — | Linhas=286", "um lado sem valor: o traço");
eq(par(fatosDoResultado(286, null, null, null, { percentualDespesas: null, estoqueApuradoEm: null })), "Linhas=286",
  "sem o acesso 17 e sem estoque: nada, também na comparação");

// ── O nome curto do período, no cabeçalho da comparação ──
for (const [inicio, fim, esperado] of [
  ["2026-11-01", "2026-11-30", "nov/2026"],
  ["2024-02-01", "2024-02-29", "fev/2024"],
  ["2024-02-01", "2024-02-28", "01/02 a 28/02/2024"],
  ["2026-01-01", "2026-12-31", "2026"],
  ["2026-12-01", "2026-12-22", "01/12 a 22/12/2026"],
  ["2026-07-01", "2026-09-30", "01/07 a 30/09/2026"],
  ["2025-12-15", "2026-01-14", "15/12/2025 a 14/01/2026"],
  ["2026-11-30", "2026-11-30", "30/11/2026"],
]) eq(nomeCurtoDoPeriodo(inicio, fim), esperado, `nome curto de ${inicio} a ${fim}`);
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
{
  // A comparação de períodos: as recusas da API, ditas antes de pedir.
  const vs = (comparacao, mais = {}) => impedimento({ ...r01, inicio: "2026-11-01", fim: "2026-11-30", comparacao, ...mais }, acessos, dimensoes);
  const outubro = { inicio: "2026-10-01", fim: "2026-10-31" };
  eq(vs(outubro), null, "novembro contra outubro: pode apurar");
  eq(vs({ inicio: "2026-11-15", fim: "2026-12-31" }), null, "dias em comum e durações diferentes: pode");
  eq(vs({ inicio: null, fim: null }), "Informe as duas datas do período de comparação.", "o segundo vazio");
  eq(vs({ inicio: "2026-10-01", fim: "" }), "Informe as duas datas do período de comparação.", "uma data só");
  eq(vs({ inicio: "2026-10-31", fim: "2026-10-01" }), "O fim do período de comparação não pode ser anterior ao início.", "invertido");
  eq(vs({ inicio: "2026-11-01", fim: "2026-11-30" }), "Os dois períodos são iguais: escolha outro período para comparar.", "iguais");
  for (const chave of ["data", "pedido", "nf"]) {
    eq(vs(outubro, { agrupamentos: ["rca", chave] }),
      `Na comparação de períodos não há agrupamento por ${porChave[chave].rotulo}: quase nada se repete nos dois períodos. Desmarque-o, ou apure um período só.`,
      `agrupado por ${chave}`);
    eq(vs(null, { agrupamentos: ["rca", chave] }), null, `num período só, por ${chave} apura`);
  }
  eq(vs(outubro, { inicio: null }), "Informe o período.", "falta o primeiro: ele vem antes");
}
{
  const envio = pedidoParaEnvio({ ...r01, comparacao: { inicio: "2026-10-01", fim: "2026-10-31", regra: "mes-anterior" } }, acessos);
  eq(envio.comparacao, { inicio: "2026-10-01", fim: "2026-10-31" }, "para a API vão só as datas do segundo período");
  eq(pedidoParaEnvio(r01, acessos).comparacao, null, "sem comparação: null");
}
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

  // O Exclusivo substitui o filtro do fornecedor principal (na 9815, o texto do campo): o que
  // estava digitado não vai, e continua no pedido editado para voltar quando ele é desligado.
  const comExclusivo = { ...r01, agrupamentos: ["fornecprinc"], fornecedorExclusivo: true, filtros: { fornecprinc: "197", rca: "5" } };
  eq(pedidoParaEnvio(comExclusivo, acessos).filtros, { rca: "5" }, "Exclusivo ligado: o fornecedor principal digitado não vai");
  eq(comExclusivo.filtros.fornecprinc, "197", "… e o pedido editado o guarda");
  eq(pedidoParaEnvio({ ...comExclusivo, fornecedorExclusivo: false }, acessos).filtros, { fornecprinc: "197", rca: "5" },
    "desligado: o digitado volta a valer");

  // A API recusa filtro com mais de 1.000 códigos, e a lista travada pode passar disso (PCLIB 3).
  // Ela impõe a trava de qualquer jeito: a lista grande não vai no pedido.
  const lista = (quantos) => Array.from({ length: quantos }, (_, i) => i + 1).join(",");
  eq(pedidoParaEnvio({ ...r01, filtros: { fornecedor: lista(1001) } }, { ...acessos, filtrosTravados: { fornecedor: lista(1001) } }).filtros, {},
    "trava com 1.001 códigos: não vai (a API a impõe)");
  eq(pedidoParaEnvio(r01, { ...acessos, filtrosTravados: { fornecedor: lista(1000) } }).filtros, { fornecedor: lista(1000) },
    "trava com 1.000: vai, como sempre");
}

// ── O /opcoes que recarrega com a tela em uso (revisão final, I-1) ────────────────────────
// Uma recarga que falha deixa o React Query com erro E com o dado de antes: a tela continua, com o
// resultado, o Exportar e o Cancelar. O cabeçalho travado é só para quando não há dado nenhum.
{
  const dado = { filiais: [] };
  eq(faseDasOpcoes({ data: undefined, isPending: true }), "carregando", "sem dado, a caminho: carregando");
  eq(faseDasOpcoes({ data: undefined, isPending: false }), "erro", "sem dado e com erro: erro");
  eq(faseDasOpcoes({ data: dado, isPending: false }), "pronta", "com dado: pronta");
  eq(faseDasOpcoes({ data: dado, isPending: false, isError: true }), "pronta", "erro na recarga e dado em cache: a tela fica");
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

// ── Para onde vai o foco quando a apuração termina (correção 1, item 1; tarefa 20b) ──────
// O Cancelar desmonta ao cancelar ou concluir; o foco que estava nele cairia no <body>. Desde a
// 20b não há mais o botão do resumo (o painel não recolhe): o destino é sempre o Apurar.
eq(destinoDoFoco("apurando", "pronto", true), "apurar", "concluiu com o foco perdido: o Apurar");
eq(destinoDoFoco("apurando", "parado", true), "apurar", "cancelou a primeira (sem grade): o Apurar");
eq(destinoDoFoco("apurando", "falhou", true), "apurar", "falhou: o Apurar");
eq(destinoDoFoco("apurando", "pronto", false), null, "o foco estava em outro lugar (editando um filtro): não se rouba");
eq(destinoDoFoco("pronto", "pronto", true), null, "sem transição de apurando: nada");
eq(destinoDoFoco("parado", "apurando", true), null, "começar a apurar não mexe no foco");

// ── 20b: a cadeia "Agrupar por", na ordem da 9815 ────────────────────────────────────────
{
  // A ordem de declaração no `.cs` é a da grade Delphi; `posicao` tem de contar a mesma história.
  const naOrdemDoFonte = catalogo.map((d) => d.chave);
  eq([...catalogo].sort((a, b) => a.posicao - b.posicao).map((d) => d.chave), naOrdemDoFonte,
    "no .cs, a ordem de declaração é a de `posicao`");
  const todas = catalogo.map((d) => d.chave);
  eq(cadeiaDeAgrupamento(dimensoes, [...todas].reverse()).map((e) => e.chave), naOrdemDoFonte,
    "todas marcadas, na ordem inversa do clique: a cadeia sai na ordem de `posicao` do catálogo");
  eq(cadeiaDeAgrupamento([...dimensoes].reverse(), todas).map((e) => e.chave), naOrdemDoFonte,
    "a ordem em que o /opcoes manda as dimensões também não importa");
  const a = cadeiaDeAgrupamento(dimensoes, ["produto", "rca", "filial"]);
  const b = cadeiaDeAgrupamento(dimensoes, ["filial", "produto", "rca"]);
  eq(a, b, "a ordem do clique não muda a cadeia");
  eq(a.map((e) => e.rotulo), ["Filial", "RCA", "Produto"], "Filial › RCA › Produto, com o rótulo do catálogo");
  eq(cadeiaDeAgrupamento(dimensoes, ["rca", "cnpj", "cliente", "cpf"]).map((e) => e.chave), ["cliente", "cnpj", "rca", "cpf"],
    "subopções entram na posição delas (CNPJ logo depois do Cliente, CPF logo depois do RCA)");
  eq(cadeiaDeAgrupamento(dimensoes, ["fornecprinc"], true).map((e) => e.rotulo), ["Fornec. princ. (exclusivo)"],
    "fornecedor principal com Exclusivo: 'Fornec. princ. (exclusivo)'");
  eq(cadeiaDeAgrupamento(dimensoes, ["fornecprinc"], false).map((e) => e.rotulo), ["Fornec. princ."], "sem Exclusivo: o rótulo puro");
  eq(cadeiaDeAgrupamento(dimensoes, ["rca"], true).map((e) => e.rotulo), ["RCA"], "o Exclusivo só mexe no fornecedor principal");
  eq(cadeiaDeAgrupamento(dimensoes, ["xyz", "filial"]), [{ chave: "filial", rotulo: "Filial" }, { chave: "xyz", rotulo: "xyz" }],
    "chave fora do catálogo: no fim, com a chave como rótulo (não some)");
  eq(cadeiaDeAgrupamento(dimensoes, []), [], "nenhuma marcada: cadeia vazia");
}

// ── 20b: o rótulo curto das etiquetas de filtro ──────────────────────────────────────────
eq(rotuloCurto("Gerente de área (GA)"), "GA", "a sigla do parêntese final");
eq(rotuloCurto("Gerente geral (GG)"), "GG", "idem para o GG");
eq(rotuloCurto("RCA"), "RCA", "sem parêntese: o rótulo inteiro");
eq(rotuloCurto("Fornec. princ."), "Fornec. princ.", "abreviação com ponto continua");
eq(rotuloCurto("CNPJ/CPF do cliente"), "CNPJ/CPF do cliente", "barra no meio não é parêntese");
eq(catalogo.filter((d) => rotuloCurto(d.rotulo) !== d.rotulo).map((d) => d.chave), ["gg", "ga"],
  "no catálogo real, só os gerentes encurtam");

// ── 20b: as etiquetas de filtro da segunda linha ─────────────────────────────────────────
{
  const comFiltro = new Set(["comprador", "fornecprinc", "fornecedor", "cliente", "ga", "rca", "produto", "icms", "pedido"]);
  const dims = dimensoes.map((d) => ({ ...d, filtro: d.chave === "icms" ? "decimal" : comFiltro.has(d.chave) ? "codigos" : "nenhum" }));
  const semTrava = { ...acessos, filtrosTravados: {} };
  eq(etiquetasDeFiltro(dims, { ...r01, filtros: {} }, semTrava), [], "nenhum filtro: nenhuma etiqueta");
  eq(etiquetasDeFiltro(dims, { ...r01, filtros: { produto: "   ", cliente: "" } }, semTrava), [], "filtro vazio ou só espaço não vira etiqueta");

  const travaGa = { ...acessos, filtrosTravados: { ga: "12" } };
  const et = etiquetasDeFiltro(dims, { ...r01, filtros: { rca: " 197, 198 ", ga: "12", produto: "5" } }, travaGa);
  eq(et.map((e) => [e.tipo, e.chave, e.rotulo, e.valor]),
    [["travado", "ga", "GA", "12"], ["digitado", "rca", "RCA", "197, 198"], ["digitado", "produto", "Produto", "5"]],
    "na ordem do catálogo; travado com o rótulo curto; digitado aparado");
  eq(et[0].motivo, motivoDaTrava("ga", "12"), "o travado leva a razão (motivoDaTrava)");
  eq(etiquetasDeFiltro(dims, { ...r01, filtros: { ga: "99" } }, travaGa)[0].valor, "12",
    "travado mostra o valor da API, não o que estiver no pedido");

  const semForn = etiquetasDeFiltro(dims, { ...r01, filtros: { fornecedor: "" } }, { ...acessos, filtrosTravados: { fornecedor: "" } });
  eq(semForn.map((e) => [e.tipo, e.chave]), [["sem-fornecedor", "fornecedor"]], "fornecedor travado vazio: a etiqueta própria");
  ok(/nenhum fornecedor/i.test(semForn[0].motivo), "… com a razão de não haver fornecedor liberado");

  eq(etiquetasDeFiltro(dims, { ...r01, filtros: { xyz: "1", rca: "2" } }, semTrava).map((e) => [e.chave, e.rotulo]),
    [["rca", "RCA"], ["xyz", "xyz"]], "filtro de chave desconhecida: no fim, com a chave (ele vai à API, então aparece)");
}

// ── 20b: o balão de opções alteradas ─────────────────────────────────────────────────────
{
  const padrao = { ...r01, situacaoVenda: [], tiposCliente: ["F", "J"], tiposVenda: [1, 3, 5, 6, 8] };
  eq(opcoesAlteradas(padrao, padrao), 0, "o padrão: zero");
  eq(opcoesAlteradas({ ...padrao, tiposVenda: [8, 6, 5, 3, 1], tiposCliente: ["J", "F"] }, padrao), 0,
    "o mesmo conjunto em outra ordem não conta");
  eq(opcoesAlteradas({ ...padrao, filiais: ["9"], inicio: "2026-01-01", tipoAnalise: "venda", agrupamentos: ["rca"], filtros: { rca: "1" } }, padrao), 0,
    "o que está à vista na barra (filial, período, análise, agrupamentos, filtros) não conta");
  const mudancas = {
    "situação da venda": { situacaoVenda: ["faturado"] },
    "cliente especial": { clienteEspecial: "sim" },
    FCont: { fCont: true },
    "deduzir devolução": { deduzirDevolucao: false },
    CKT: { ckt: true },
    "tipos de cliente": { tiposCliente: ["F"] },
    "tipos de venda": { tiposVenda: [1, 3] },
    "colunas no gráfico": { limiteGrafico: 25 },
  };
  for (const [nome, m] of Object.entries(mudancas)) eq(opcoesAlteradas({ ...padrao, ...m }, padrao), 1, `${nome}: conta 1`);
  eq(opcoesAlteradas({ ...padrao, ...Object.assign({}, ...Object.values(mudancas)) }, padrao), 6,
    "todas mudadas: 6 das 8 (com o FCont ligado, cliente especial e tipos de venda não valem)");
  // O FCont tira da consulta o cliente especial e os tipos de venda, em todos os ramos
  // (MontadorRentabilidade.cs): mudados, não mexem em número nenhum. O resto continua valendo.
  eq(opcoesDiferentes({ ...padrao, fCont: true, clienteEspecial: "apenas", tiposVenda: [] }, padrao), ["FCont: Sim"],
    "FCont ligado: só ele aparece");
  eq(opcoesDiferentes({ ...padrao, clienteEspecial: "apenas", tiposVenda: [1] }, padrao), ["Cliente especial: Apenas", "Tipos de venda: 1"],
    "FCont desligado: os dois aparecem");
  eq(opcoesDiferentes({ ...padrao, fCont: true, deduzirDevolucao: false, ckt: true, tiposCliente: ["J"], situacaoVenda: ["faturado"] }, padrao).length, 5,
    "com o FCont, deduzir devolução, CKT, tipo de cliente e situação da venda continuam contando");
  eq(opcoesAlteradas({ ...padrao, tiposVenda: [1, 3, 5, 6, 8, 9] }, padrao), 1, "um tipo de venda a mais conta como o campo, uma vez");

  // Decisão do controlador (20b, rodada 2): o balão compara o SIGNIFICADO. Onde vazio quer dizer
  // todos (tipos de cliente F/J e situação da venda), vazio e completo valem igual — a API não
  // filtra em nenhum dos dois, e a tela diz "(todos)" nos dois.
  eq(opcoesAlteradas({ ...padrao, tiposCliente: [] }, padrao), 0, "tipos de cliente: nenhum marcado = todos = o padrão F, J");
  eq(opcoesAlteradas({ ...padrao, tiposCliente: ["J", "F"] }, { ...padrao, tiposCliente: [] }), 0, "… e o inverso: completo = padrão vazio");
  eq(opcoesAlteradas({ ...padrao, tiposCliente: ["J"] }, padrao), 1, "só CNPJ continua sendo mudança");
  eq(opcoesAlteradas({ ...padrao, tiposCliente: ["F"] }, { ...padrao, tiposCliente: [] }), 1, "só CPF contra padrão vazio: mudança");
  eq(opcoesAlteradas({ ...padrao, situacaoVenda: ["nao-faturado", "faturado"] }, padrao), 0,
    "situação da venda: as duas marcadas = nenhuma = todos");
  eq(opcoesAlteradas({ ...padrao, situacaoVenda: ["nao-faturado"] }, padrao), 1, "só não faturado continua sendo mudança");
  eq(opcoesAlteradas({ ...padrao, tiposVenda: [] }, padrao), 1,
    "tipos de venda [] (os 15) continua diferente do padrão 1, 3, 5, 6, 8");
  eq(opcoesAlteradas({ ...padrao, tiposVenda: [], tiposCliente: [], situacaoVenda: ["faturado", "nao-faturado"] }, padrao), 1,
    "juntos: só os tipos de venda contam");
}

// ── 20b: a busca do painel de dimensões ──────────────────────────────────────────────────
{
  const chaves = (termo) => filtrarDimensoes(dimensoes, termo).map((d) => d.chave);
  eq(chaves("praca"), ["praca"], "'praca' acha 'Praça' (sem acento)");
  eq(chaves("PRAÇA"), ["praca"], "maiúsculas e acento não importam");
  eq(chaves("17"), ["rca", "cpf"], "'17' acha o RCA pelo código (e a subopção vem com o pai)");
  eq(chaves("gerente"), ["gg", "ga"], "pedaço do rótulo");
  eq(chaves(""), dimensoes.map((d) => d.chave), "termo vazio devolve tudo, na mesma ordem");
  eq(chaves("   "), dimensoes.map((d) => d.chave), "só espaço também");
  eq(chaves("cnpj"), ["cliente", "cnpj"], "a subopção achada traz o pai junto: não aparece sem ele");
  eq(chaves("nada disso"), [], "nada encontrado: lista vazia");
  for (const termo of ["cpf", "categoria", "cliente", "rca", "do"]) {
    const achadas = filtrarDimensoes(dimensoes, termo);
    const presentes = new Set(achadas.map((d) => d.chave));
    ok(achadas.every((d) => d.pai === null || presentes.has(d.pai)), `'${termo}': nenhuma subopção sem o pai`);
  }
}

// ── 20b: mesmoPedido (o aviso "os filtros mudaram") ──────────────────────────────────────
{
  const base = { ...r01, filiais: ["7", "12"], agrupamentos: ["rca", "filial"], tiposCliente: ["F", "J"], situacaoVenda: ["faturado", "nao-faturado"], filtros: { rca: "197" } };
  ok(mesmoPedido(base, { ...base }), "iguais");
  ok(mesmoPedido(base, {
    ...base,
    filiais: ["12", "7"],
    agrupamentos: ["filial", "rca"],
    tiposVenda: [8, 6, 5, 3, 1],
    tiposCliente: ["J", "F"],
    situacaoVenda: ["nao-faturado", "faturado"],
  }), "listas que são conjuntos: a ordem não importa");
  ok(mesmoPedido(base, { ...base, filtros: { rca: "197", produto: "" } }), "filtro vazio = ausente");
  ok(mesmoPedido(base, { ...base, filtros: { rca: "197", produto: "   " } }), "filtro só com espaço = ausente");
  ok(mesmoPedido(base, { ...base, filtros: { rca: " 197 " } }), "o texto do filtro é comparado aparado");
  ok(!mesmoPedido(base, { ...base, filtros: { rca: "198" } }), "filtro com outro valor: mudou");
  ok(!mesmoPedido(base, { ...base, filtros: {} }), "filtro tirado: mudou");
  ok(!mesmoPedido(base, { ...base, filiais: ["7"] }), "uma filial a menos: mudou");
  ok(!mesmoPedido(base, { ...base, agrupamentos: ["rca", "filial", "produto"] }), "um agrupamento a mais: mudou");
  ok(!mesmoPedido(base, { ...base, tiposVenda: [1, 3] }), "tipos de venda diferentes: mudou");
  const escalares = {
    inicio: "2026-11-02", fim: "2026-11-29", tipoAnalise: "venda", clienteEspecial: "sim", fCont: true,
    deduzirDevolucao: false, ckt: true, fornecedorExclusivo: true,
  };
  for (const [campo, valor] of Object.entries(escalares)) ok(!mesmoPedido(base, { ...base, [campo]: valor }), `${campo} diferente: mudou`);
  // O gráfico é desenhado na tela, com o limite de agora: mudar o limite não pede nova apuração.
  ok(mesmoPedido(base, { ...base, limiteGrafico: 25 }), "colunas no gráfico: não é mudança de apuração");
  const vs = { ...base, comparacao: { inicio: "2026-10-01", fim: "2026-10-31", regra: "mes-anterior" } };
  ok(!mesmoPedido(base, vs) && !mesmoPedido(vs, base), "ligar ou desligar a comparação: mudou");
  ok(mesmoPedido(vs, { ...vs, comparacao: { inicio: "2026-10-01", fim: "2026-10-31" } }), "as mesmas datas, vindas de outra regra: não mudou");
  ok(!mesmoPedido(vs, { ...vs, comparacao: { ...vs.comparacao, fim: "2026-10-30" } }), "outra data no segundo período: mudou");
  ok(mesmoPedido({ ...base, comparacao: null }, { ...base, comparacao: undefined }), "null e ausente são o mesmo");

  // Correção da 20c (M-3): o aviso compara o significado, como o balão das opções. Nos tipos de
  // cliente e na situação da venda, nenhum marcado e todos marcados são o mesmo filtro — desmarcar
  // CPF e CNPJ depois de apurar com os dois não muda a apuração e não acende o aviso.
  ok(mesmoPedido(base, { ...base, tiposCliente: [] }), "tipos de cliente: todos = nenhum (não mudou)");
  ok(mesmoPedido({ ...base, tiposCliente: [] }, base), "… nos dois sentidos");
  ok(mesmoPedido(base, { ...base, situacaoVenda: [] }), "situação da venda: todas = nenhuma (não mudou)");
  ok(!mesmoPedido(base, { ...base, tiposCliente: ["F"] }), "só CPF contra os dois: mudou");
  ok(!mesmoPedido({ ...base, tiposCliente: [] }, { ...base, tiposCliente: ["J"] }), "nenhum contra só CNPJ: mudou");
  ok(!mesmoPedido(base, { ...base, situacaoVenda: ["faturado"] }), "só faturado contra as duas: mudou");
  ok(!mesmoPedido({ ...base, tiposVenda: [] }, { ...base, tiposVenda: [1, 3, 5, 6, 8] }),
    "tipos de venda não seguem a regra: [] são os 15, e diferem de 1, 3, 5, 6, 8");
}

// ── 20b: o resumo do seletor de filiais (o mesmo da DRE) ─────────────────────────────────
{
  // Na ordem do cadastro, que não é a numérica.
  const filiais = [
    { codFilial: "7", label: "Época Matriz" },
    { codFilial: "12", label: "Época Uberlândia" },
    { codFilial: "25", label: "Época Contagem" },
    { codFilial: "1", label: "Época Antiga" },
    { codFilial: "30", label: "Época Nova" },
  ];
  eq(resumoDasFiliais(filiais, ["7"], true), "Carregando…", "carregando");
  eq(resumoDasFiliais(filiais, [], false), "Nenhuma", "nenhuma");
  eq(resumoDasFiliais(filiais, ["30", "1", "25", "12", "7"], false), "Todas (5)", "todas, em qualquer ordem");
  eq(resumoDasFiliais(filiais, ["12", "7"], false), "7, 12", "até três: os números, na ordem do cadastro (não a do clique)");
  eq(resumoDasFiliais(filiais, ["1", "25", "7"], false), "7, 25, 1", "três: ainda os números, ordem do cadastro");
  eq(resumoDasFiliais(filiais, ["1", "25", "7", "12"], false), "4 filiais", "passou de três: a contagem (número truncado mente)");
  eq(resumoDasFiliais([], [], false), "Nenhuma", "lista vazia e nada escolhido: Nenhuma");
  eq(tituloDasFiliais(filiais, ["12", "7"]), "7 — Época Matriz\n12 — Época Uberlândia", "o title leva os nomes, na ordem do cadastro");
  eq(tituloDasFiliais(filiais, []), "Nenhuma filial selecionada", "o title sem filial");
}

// ── 20c: o menu de modo do Período, compartilhado com a DRE ──────────────────────────────
{
  // A DRE: os três modos prontos, com os rótulos de sempre — nada muda lá.
  const dre = itensDoMenuDePeriodo(MODOS, "anos");
  eq(dre.map((i) => i.rotulo), MODOS.map((m) => m.rotulo), "DRE: os rótulos saem como estão, sem sufixo");
  eq(dre.map((i) => i.explicacao), MODOS.map((m) => m.explicacao), "DRE: as explicações também");
  eq(dre.map((i) => i.desabilitado), [false, false, false], "DRE: nenhum modo desabilitado");
  eq(dre.map((i) => i.marcado), [false, true, false], "DRE: marcado só o modo atual");

  // Um modo que ainda não está pronto: o sufixo da DRE ("— em breve", como nas análises) e
  // desabilitado. A explicação continua a mesma: é ela que diz o que vem.
  const lista = [
    { valor: "a", rotulo: "Pronto", explicacao: "Já existe." },
    { valor: "b", rotulo: "Depois", explicacao: "Ainda não.", pronto: false },
    { valor: "c", rotulo: "Explícito", explicacao: "Pronto escrito.", pronto: true },
  ];
  eq(itensDoMenuDePeriodo(lista, "a"), [
    { valor: "a", rotulo: "Pronto", explicacao: "Já existe.", marcado: true, desabilitado: false },
    { valor: "b", rotulo: "Depois — em breve", explicacao: "Ainda não.", marcado: false, desabilitado: true },
    { valor: "c", rotulo: "Explícito", explicacao: "Pronto escrito.", marcado: false, desabilitado: false },
  ], "modo não pronto: '— em breve' e desabilitado; sem `pronto` vale pronto");
}

// ── 20c: o menu de modo do Período na Rentabilidade ──────────────────────────────────────
// "Comparar períodos" esteve "em breve" até a fatia do comparativo (23/12/2026).
{
  const itens = itensDoMenuDePeriodo(MODOS_DE_PERIODO, "periodo");
  eq(itens, [
    { valor: "periodo", rotulo: "Período", explicacao: "Um intervalo de datas, como na 9815.", marcado: true, desabilitado: false },
    {
      valor: "comparar",
      rotulo: "Comparar períodos",
      explicacao: "Dois períodos lado a lado, com a variação entre eles.",
      marcado: false,
      desabilitado: false,
    },
  ], "os dois modos, com o atual marcado");
}

// ── 20c: os atalhos de período, em datas de dia ──────────────────────────────────────────
// A lista e os nomes são os da DRE. A diferença é o "Mês atual": a Rentabilidade apura em
// Tempo Real (DIVERGENCIAS nº 1), e o dia de hoje tem venda — o mês vai do dia 1 até HOJE (na
// DRE, até ontem, porque lá o dia corrente está pela metade nos lançamentos).
{
  const intervalos = (hoje) => Object.fromEntries(atalhosDaRentabilidade(hoje).map((a) => [a.id, `${a.dataInicio}..${a.dataFim}`]));
  const hoje = new Date(2026, 11, 22, 10, 0);
  eq(atalhosDaRentabilidade(hoje).map((a) => [a.id, a.rotulo]), atalhosPeriodo(hoje).map((a) => [a.id, a.rotulo]),
    "a mesma lista da DRE, na mesma ordem e com os mesmos nomes");
  eq(intervalos(hoje), {
    ontem: "2026-12-21..2026-12-21",
    "mes-atual": "2026-12-01..2026-12-22",
    "mes-passado": "2026-11-01..2026-11-30",
    "tres-meses": "2026-09-01..2026-11-30",
    "ano-passado": "2025-01-01..2025-12-31",
  }, "22/12/2026: ontem; o mês do dia 1 até hoje; o mês passado inteiro; três meses fechados; o ano passado");
  eq(intervalos(new Date(2026, 11, 1, 9, 0))["mes-atual"], "2026-12-01..2026-12-01",
    "dia 1: o mês atual é o próprio dia (não vira o mês passado, como na DRE)");
  eq(intervalos(new Date(2027, 0, 1, 9, 0)), {
    ontem: "2026-12-31..2026-12-31",
    "mes-atual": "2027-01-01..2027-01-01",
    "mes-passado": "2026-12-01..2026-12-31",
    "tres-meses": "2026-10-01..2026-12-31",
    "ano-passado": "2026-01-01..2026-12-31",
  }, "1º de janeiro: a virada do ano em todos");
  eq(intervalos(new Date(2028, 2, 31, 9, 0))["mes-passado"], "2028-02-01..2028-02-29", "fevereiro de ano bissexto");
  eq(intervalos(new Date(2026, 7, 31, 21, 30))["mes-atual"], "2026-08-01..2026-08-31",
    "às 21h30 de 31/08 ainda é 31/08 (data local, não UTC — UTC−3 já seria 01/09)");
  for (const d of [hoje, new Date(2026, 11, 1), new Date(2027, 0, 1), new Date(2028, 1, 29)]) {
    ok(atalhosDaRentabilidade(d).every((a) => a.dataInicio <= a.dataFim), `${d.toDateString()}: nenhum atalho invertido`);
  }
}

// ── 20c: o texto do campo "Agrupar e filtrar" ────────────────────────────────────────────
{
  const comFiltro = new Set(["comprador", "fornecprinc", "fornecedor", "cliente", "ga", "rca", "produto", "icms", "pedido"]);
  const dims = dimensoes.map((d) => ({ ...d, filtro: d.chave === "icms" ? "decimal" : comFiltro.has(d.chave) ? "codigos" : "nenhum" }));
  const semTrava = { ...acessos, filtrosTravados: {} };

  const vazio = resumoDoAgrupamento(dims, { ...r01, agrupamentos: [], filtros: {} }, semTrava);
  eq([vazio.texto, vazio.vazio, vazio.filtrosAlterados, vazio.travas, vazio.semFornecedor], ["Escolha as dimensões", true, 0, [], false],
    "sem dimensão: 'Escolha as dimensões' (esmaecido), sem balão, sem cadeado");
  eq(vazio.titulo, "Nenhuma dimensão marcada", "o title sem dimensão");

  const tres = resumoDoAgrupamento(dims, { ...r01, agrupamentos: ["produto", "rca", "filial"], filtros: {} }, semTrava);
  eq([tres.texto, tres.vazio, tres.filtrosAlterados], ["Filial › RCA › Produto", false, 0],
    "a cadeia na ordem da 9815; dimensão marcada não entra no balão (a cadeia já a mostra)");
  eq(tres.titulo, "Filial › RCA › Produto", "o title: a cadeia inteira (o campo a trunca)");

  const exclusivo = resumoDoAgrupamento(dims, { ...r01, agrupamentos: ["fornecprinc"], fornecedorExclusivo: true, filtros: {} }, semTrava);
  eq(exclusivo.texto, "Fornec. princ. (exclusivo)", "o Exclusivo aparece na cadeia");
  const digitado = { ...r01, agrupamentos: ["fornecprinc"], fornecedorExclusivo: true, filtros: { fornecprinc: "197", rca: "5" } };
  const comDigitado = resumoDoAgrupamento(dims, digitado, semTrava);
  eq([comDigitado.filtrosAlterados, comDigitado.titulo], [1, "Fornec. princ. (exclusivo)\nFiltros: RCA 5"],
    "com o Exclusivo, o fornecedor principal digitado não conta no balão nem no title");
  eq(resumoDoAgrupamento(dims, { ...digitado, fornecedorExclusivo: false }, semTrava).filtrosAlterados, 2, "desligado, volta a contar");

  // O aviso do resultado: o Exclusivo sem nenhum fornecedor cadastrado não filtra nada (R27 = R26).
  eq(avisoDoExclusivo({ ...digitado, filtros: { fornecprinc: "12,34" } }), null, "o Exclusivo achou fornecedores: sem aviso");
  eq(avisoDoExclusivo({ ...r01, filtros: {} }), null, "sem o Exclusivo: sem aviso");
  const aviso = avisoDoExclusivo({ ...digitado, filtros: { rca: "5" } });
  ok(/nenhum fornecedor exclusivo/i.test(aviso) && /todos/.test(aviso), "Exclusivo sem código no resultado: diz que não há cadastro e que saíram todos");

  // O aviso da análise por Venda: os pedidos não têm a CBS nem o IBS (DIVERGENCIAS nº 10).
  const dePedidos = (cbs, ibs, mudancas = {}) => ({
    ...guardado({
    colunas: ["CODRCA", "RECEITA_LIQUIDA", "VLCBS_LIQ", "VLIBS_LIQ"].map((chave, i) => ({ chave, rotulo: chave, tipo: i === 0 ? "texto" : "valor", casas: 2 })),
    linhas: mudancas.linhas ?? [[1, 100, cbs, ibs]], rodape: [null, 100, cbs, ibs], filtroAplicado: { ...r01, tipoAnalise: "venda" },
    }),
    comparacao: mudancas.comparacao ?? null,
    ...(mudancas.filtroAplicado && { filtroAplicado: mudancas.filtroAplicado }),
  });
  const semImposto = "Os pedidos ainda não têm CBS nem IBS: só as notas os descontam.";
  eq(avisoDosPedidosSemImposto(dePedidos(0, 0)), semImposto, "por Venda, com os dois zerados: avisa");
  eq(avisoDosPedidosSemImposto(dePedidos(null, null)), semImposto, "… e vazio é zero");
  eq(avisoDosPedidosSemImposto(dePedidos(9, 1)), null, "os pedidos passaram a ter: o aviso some sozinho");
  eq(avisoDosPedidosSemImposto(dePedidos(9, 0)), null, "basta um dos dois");
  eq(avisoDosPedidosSemImposto(dePedidos(0, 0, { filtroAplicado: { ...r01, tipoAnalise: "faturamento" } })), null, "por Faturamento: sem aviso");
  eq(avisoDosPedidosSemImposto(dePedidos(0, 0, { linhas: [] })), null, "nenhuma linha: sem aviso");
  const daBaseSemARegra = dePedidos(0, 0);
  eq(avisoDosPedidosSemImposto({ ...daBaseSemARegra, colunas: daBaseSemARegra.colunas.slice(0, 2) }), null, "a base que não desconta: sem aviso");
  // Na comparação o total do outro período só traz as métricas, sem as colunas de texto.
  eq(avisoDosPedidosSemImposto(dePedidos(9, 1, { comparacao: { rodape: [100, 0, 0] } })), semImposto, "um dos dois períodos sem o imposto: avisa");
  eq(avisoDosPedidosSemImposto(dePedidos(9, 1, { comparacao: { rodape: [100, 8, 1] } })), null, "os dois com ele: sem aviso");

  const um = resumoDoAgrupamento(dims, { ...r01, agrupamentos: ["rca"], filtros: { rca: " 197, 198 ", produto: "  " } }, semTrava);
  eq([um.filtrosAlterados, um.travas], [1, []], "um filtro digitado (o só com espaço não conta): balão 1, sem cadeado");
  eq(um.titulo, "RCA\nFiltros: RCA 197, 198", "o title lista os filtros com o valor");

  const doisTravado = resumoDoAgrupamento(dims, { ...r01, agrupamentos: ["rca"], filtros: { rca: "197", ga: "12" } }, { ...acessos, filtrosTravados: { ga: "12" } });
  eq(doisTravado.filtrosAlterados, 1, "o travado não é alteração (é o padrão, e o cadeado o mostra): balão 1, do digitado");
  eq(doisTravado.travas, [motivoDaTrava("ga", "12")], "o cadeado leva a razão da trava");
  eq(doisTravado.semFornecedor, false, "trava comum: o cadeado na cor de aviso");
  eq(doisTravado.titulo, "RCA\nFiltros: GA 12 (travado) · RCA 197", "no title, o travado marcado, na ordem do catálogo");

  const semForn = resumoDoAgrupamento(dims, { ...r01, filtros: {} }, { ...acessos, filtrosTravados: { fornecedor: "" } });
  eq([semForn.filtrosAlterados, semForn.semFornecedor], [0, true], "fornecedor travado e vazio: sem balão, o cadeado na cor negativa");
  const doisDigitados = resumoDoAgrupamento(dims, { ...r01, agrupamentos: [], filtros: { rca: "197", icms: "12,5", cliente: "" } }, semTrava);
  eq(doisDigitados.filtrosAlterados, 2, "dois filtros digitados, mesmo sem dimensão marcada (o filtro vale desmarcado): balão 2");
  ok(/nenhum fornecedor/i.test(semForn.travas[0] ?? ""), "… com a razão de não haver fornecedor liberado");
  eq(semForn.titulo, "RCA\nFiltros: Fornecedor: nenhum liberado (travado)", "no title, sem valor a mostrar");
}

// ── 20c: o limpar só se habilita com algo fora do padrão ──────────────────────────────────
// Pedido do Gabriel (22/12/2026): "habilite somente quando tiver algum filtro fora do default, se
// a pessoa não tiver marcado nada deixe desabilitado". Compara o significado, como o balão das
// opções: o que apura igual ao padrão não habilita.
{
  const padrao = { ...r01, filiais: [], inicio: null, fim: null, agrupamentos: [], fornecedorExclusivo: false,
    situacaoVenda: [], tiposCliente: [], tiposVenda: [1, 3, 5, 6, 8], filtros: { ga: "12" } };
  eq(foraDoPadrao(padrao, padrao), false, "o padrão: limpar desabilitado");
  eq(foraDoPadrao({ ...padrao, filtros: { ga: "12", rca: "  " } }, padrao), false, "filtro só com espaço não é filtro");
  eq(foraDoPadrao({ ...padrao, tiposCliente: ["J", "F"], tiposVenda: [8, 6, 5, 3, 1] }, padrao), false,
    "todos os tipos de cliente = nenhum; tipos de venda em outra ordem: o mesmo pedido");
  eq(foraDoPadrao({ ...padrao, inicio: "", fim: "" }, padrao), false, "data apagada = sem data");
  const mudancas = {
    filial: { filiais: ["7"] },
    "data inicial": { inicio: "2026-11-01" },
    "data final": { fim: "2026-11-30" },
    "tipo de análise": { tipoAnalise: "venda" },
    dimensão: { agrupamentos: ["rca"] },
    exclusivo: { fornecedorExclusivo: true },
    "filtro digitado": { filtros: { ga: "12", rca: "197" } },
    "situação da venda": { situacaoVenda: ["faturado"] },
    "cliente especial": { clienteEspecial: "sim" },
    FCont: { fCont: true },
    "deduzir devolução": { deduzirDevolucao: !padrao.deduzirDevolucao },
    CKT: { ckt: true },
    "tipo de cliente": { tiposCliente: ["F"] },
    "tipos de venda": { tiposVenda: [1, 3] },
    "colunas no gráfico": { limiteGrafico: 25 },
  };
  for (const [oque, mudanca] of Object.entries(mudancas)) {
    eq(foraDoPadrao({ ...padrao, ...mudanca }, padrao), true, `${oque} fora do padrão: limpar habilitado`);
  }
}

// ── A espera e o Cancelar com a grade em tela cheia (revisão final, M-2) ──────────────────
// A tela cheia é uma sobreposição da página (z-index 50), e a espera é irmã dela. Sem navegador só dá
// para provar a regra: na tela cheia a espera é `fixed`, por cima, e a página usa a classe.
{
  const css = readFileSync(path.resolve(aqui, "../../../../client-new-kpi/app/globals.css"), "utf8");
  const pagina = readFileSync(path.resolve(aqui, "../../../../client-new-kpi/app/rentabilidade/page.tsx"), "utf8");
  const z = (regra) => Number(/z-index:\s*(\d+)/.exec(regra ?? "")?.[1] ?? NaN);
  const cheia = /^\.tabela-expandida \{([^}]*)\}/m.exec(css)?.[1];
  const espera = /^\.tabela-expandida ~ \.espera-da-apuracao \{([^}]*)\}/m.exec(css)?.[1];
  ok(espera !== undefined && /position:\s*fixed/.test(espera), "na tela cheia, a espera é fixa na janela");
  ok(z(espera) > z(cheia), "… e fica por cima da grade");
  ok(/<AreaDoResultado[\s\S]*?\/>\s*\{apurando && !previa && \(\s*<div className="espera-da-apuracao /.test(pagina),
    "a espera é irmã da área do resultado, depois dela, e sai quando a prévia entra");
}

// ── 20c: a lista da lupa dentro do modal ─────────────────────────────────────────────────
// O corpo do modal rola, e uma lista `absolute` seria cortada por ele: a lista vai `fixed`, na
// janela, abaixo do botão quando cabe; senão acima; senão do lado com mais espaço, com a altura
// presa ao espaço. Alinhada pela direita do botão, sem passar da borda esquerda.
{
  const janela = { largura: 1366, altura: 768 };
  const lista = { largura: 384, altura: 400 };
  eq(posicaoDaLupa({ top: 200, bottom: 232, right: 900 }, lista, janela), { top: 236, bottom: null, right: 466, alturaMaxima: null },
    "cabe abaixo: abre para baixo, 4px abaixo do botão, alinhada pela direita");
  eq(posicaoDaLupa({ top: 600, bottom: 632, right: 900 }, lista, janela), { top: null, bottom: 172, right: 466, alturaMaxima: null },
    "perto da borda de baixo (a última linha visível do modal): abre para cima");
  eq(posicaoDaLupa({ top: 300, bottom: 348, right: 900 }, lista, janela).top, 352,
    "348 + 4 + 400 = 752, dentro dos 760 (8px de margem): ainda abre para baixo");
  eq(posicaoDaLupa({ top: 420, bottom: 452, right: 900 }, lista, janela).bottom, 352,
    "452 + 4 + 400 passa dos 760, e acima há 408: abre para cima, 4px acima do botão");
  eq(posicaoDaLupa({ top: 200, bottom: 232, right: 300 }, lista, janela).right, 974,
    "botão perto da esquerda: a lista encosta na margem esquerda em vez de sair da janela");
  eq(posicaoDaLupa({ top: 200, bottom: 232, right: 360 }, { largura: 337, altura: 400 }, { largura: 375, altura: 500 }),
    { top: 236, bottom: null, right: 15, alturaMaxima: 256 },
    "celular: não cabe em nenhum lado — abre do lado maior (baixo, 256px) com a altura presa a ele");
  eq(posicaoDaLupa({ top: 300, bottom: 332, right: 360 }, { largura: 337, altura: 400 }, { largura: 375, altura: 500 }),
    { top: null, bottom: 204, right: 15, alturaMaxima: 288 }, "… e para cima quando o lado maior é o de cima");

  // Correção da 20c (M-4): quando o corpo do modal rola e o botão sai da área visível dele, a
  // lista fecha — senão seguiria o botão por cima do cabeçalho, do rodapé ou do fundo.
  const corpo = { top: 120, bottom: 600 };
  eq(botaoAVista({ top: 300, bottom: 332 }, corpo), true, "no meio do corpo: à vista");
  eq(botaoAVista({ top: 120, bottom: 152 }, corpo), true, "encostado no alto do corpo: ainda à vista");
  eq(botaoAVista({ top: 568, bottom: 600 }, corpo), true, "encostado no pé do corpo: ainda à vista");
  eq(botaoAVista({ top: 110, bottom: 142 }, corpo), false, "entrando sob o cabeçalho: fecha");
  eq(botaoAVista({ top: 590, bottom: 622 }, corpo), false, "entrando sob o rodapé: fecha");
  eq(botaoAVista({ top: 40, bottom: 72 }, corpo), false, "rolado para fora, acima: fecha");
  eq(botaoAVista({ top: 700, bottom: 732 }, corpo), false, "rolado para fora, abaixo: fecha");
  eq(botaoAVista({ top: 119.6, bottom: 151.6 }, corpo), true, "frações de pixel da rolagem não fecham");
}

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
  const resultado = { colunas: [], linhas: [], rodape: [], percentualDespesas: null, estoqueApuradoEm: null, filtroAplicado: pedido, base: { id: "Epoca", rotulo: "Época" }, comparacao: null };
  const pacotes = [
    { tipo: "inicio", dados: { base: resultado.base, inicio: "2026-12-22T10:00:00-03:00" } },
    { tipo: "aguarde", dados: { segundos: 15 } },
    { tipo: "aguarde", dados: { segundos: 30 } },
    { tipo: "aguarde", dados: { segundos: 45 } },
    ...pacotesDe(resultado),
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
  eq(comListas(r), resultado, "fluxo mais longo que o limite do cabeçalho, com batimentos: chega ao resultado");
}
globalThis.fetch = fetchOriginal;

console.log(`✓ rt20 passou — ${n} conferências`);
