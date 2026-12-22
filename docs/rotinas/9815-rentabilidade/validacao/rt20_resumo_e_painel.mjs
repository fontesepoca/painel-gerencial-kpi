/**
 * rt20 — a página da Rentabilidade, sem navegador e sem API (tarefa 20): o `resumo` (a legenda
 * do resultado), os grupos do "Agrupar por" contra o catálogo REAL da API (lido do `.cs`), as
 * regras puras do painel (subopções, situação da venda, travas, o que impede apurar, o pedido que
 * sai) e o vigia de silêncio da apuração antes de os cabeçalhos chegarem.
 *
 * Tarefa 20b (a barra compacta): a cadeia de agrupamento na ordem do catálogo, o rótulo curto e
 * as etiquetas de filtro, o selo de opções alteradas, a busca de dimensões, o `mesmoPedido` do
 * aviso de filtros mudados, o resumo do seletor de filiais e o novo destino do foco.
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
  cadeiaDeAgrupamento,
  rotuloCurto,
  etiquetasDeFiltro,
  opcoesAlteradas,
  filtrarDimensoes,
  mesmoPedido,
  fechaOsPaineis,
} from "../../../../client-new-kpi/lib/rentabilidade/painel.ts";
import { resumoDasFiliais, tituloDasFiliais } from "../../../../client-new-kpi/lib/seletorDeFiliais.ts";
import { itensDoMenuDePeriodo } from "../../../../client-new-kpi/lib/menuDePeriodo.ts";
import { MODOS } from "../../../../client-new-kpi/lib/modosDePeriodo.ts";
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

// ── Para onde vai o foco quando a apuração termina (correção 1, item 1; tarefa 20b) ──────
// O Cancelar desmonta ao cancelar ou concluir; o foco que estava nele cairia no <body>. Desde a
// 20b não há mais o botão do resumo (o painel não recolhe): o destino é sempre o Apurar.
eq(destinoDoFoco("apurando", "pronto", true), "apurar", "concluiu com o foco perdido: o Apurar");
eq(destinoDoFoco("apurando", "parado", true), "apurar", "cancelou a primeira (sem grade): o Apurar");
eq(destinoDoFoco("apurando", "falhou", true), "apurar", "falhou: o Apurar");
eq(destinoDoFoco("apurando", "pronto", false), null, "o foco estava em outro lugar (editando um filtro): não se rouba");
eq(destinoDoFoco("pronto", "pronto", true), null, "sem transição de apurando: nada");
eq(destinoDoFoco("parado", "apurando", true), null, "começar a apurar não mexe no foco");

// ── 20b, rodada 2: os painéis fecham quando a apuração é disparada ───────────────────────
// Só na passagem para "apurando" (pelo Apurar ou pela confirmação do pedido pesado): um painel
// reaberto durante a apuração fica aberto, e o fim da apuração não mexe neles.
eq(fechaOsPaineis(false, true), true, "a apuração começou: fecham");
eq(fechaOsPaineis(true, true), false, "apurando, reaberto pela pessoa: fica");
eq(fechaOsPaineis(true, false), false, "a apuração terminou: não mexe");
eq(fechaOsPaineis(false, false), false, "parado: não mexe");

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

// ── 20b: o selo "N alteradas" do Mais opções ─────────────────────────────────────────────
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
  eq(opcoesAlteradas({ ...padrao, ...Object.assign({}, ...Object.values(mudancas)) }, padrao), 8, "todas mudadas: 8");
  eq(opcoesAlteradas({ ...padrao, tiposVenda: [1, 3, 5, 6, 8, 9] }, padrao), 1, "um tipo de venda a mais conta como o campo, uma vez");

  // Decisão do controlador (20b, rodada 2): o selo compara o SIGNIFICADO. Onde vazio quer dizer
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
    deduzirDevolucao: false, ckt: true, limiteGrafico: 25, fornecedorExclusivo: true,
  };
  for (const [campo, valor] of Object.entries(escalares)) ok(!mesmoPedido(base, { ...base, [campo]: valor }), `${campo} diferente: mudou`);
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
