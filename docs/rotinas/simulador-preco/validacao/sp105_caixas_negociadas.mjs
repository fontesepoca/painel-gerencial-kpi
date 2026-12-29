/**
 * sp105: as caixas negociadas e a conversão entre caixa e unidade (spec 2026-12-28-simulador-caixas-negociadas-design,
 * C1 a C19; Gabriel, 28/12/2026: "não poderemos adicionar 25 unidades, pois a caixa tem 24"). A quantidade guardada é
 * sempre a de UNIDADES; a caixa trocada é do produto e vive só na tela. Sem banco.
 *
 *   node --experimental-strip-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/simulador-preco/validacao/sp105_caixas_negociadas.mjs
 */
import { readFileSync } from "node:fs";

const ler = (c) => readFileSync(c, "utf8").replace(/\r\n/g, "\n");
let conferencias = 0;
let falhas = 0;
function ok(condicao, descricao, detalhe = "") {
  conferencias++;
  if (!condicao) {
    falhas++;
    console.log(`FALHA  ${descricao}${detalhe ? `\n       ${detalhe}` : ""}`);
  }
}
const texto = (v) => JSON.stringify(v, (_, x) => (typeof x === "number" && Number.isNaN(x) ? "NaN" : x === undefined ? "indefinido" : x)) ?? "indefinido";
const eq = (a, b, d) => ok(texto(a) === texto(b), d, `esperado ${texto(b)}, veio ${texto(a)}`);

const cx = await import("@/lib/caixasNegociadas");

// ── 1. A caixa que vale: a trocada, senão a do cadastro (C3) ──
eq(cx.caixaQueVale(24, undefined), 24, "sem troca, a do cadastro");
eq(cx.caixaQueVale(24, 12), 12, "trocada na tela, a trocada");
eq([cx.caixaQueVale(null, undefined), cx.caixaQueVale(0, undefined), cx.caixaQueVale(-3, undefined)], [1, 1, 1], "vazia ou menor que 1 no cadastro conta 1");

// ── 2. A conversão, nos dois sentidos (C1) ──
eq(cx.caixasDasUnidades(48, 24), 2, "48 unidades, caixa de 24: 2 caixas");
eq(cx.lerCaixasNegociadas("2", 24), 48, "2 caixas de 24: 48 unidades");
eq(cx.caixasDasUnidades(48, 12), 4, "C4: a caixa passa a 12 e as 48 unidades viram 4 caixas");
eq(cx.caixasDasUnidades(48, 36), 1.33, "48 com caixa de 36: 1,33, que não fecha");
eq(cx.caixasDasUnidades(null, 24), null, "sem quantidade, sem caixas");
eq(cx.caixasDasUnidades(7, 1), 7, "caixa 1: caixas e unidades são o mesmo número");

// ── 3. Só fecha o múltiplo da caixa (C2) ──
eq([24, 48, 240, 0].map((u) => cx.fechaCaixa(u, 24)), [true, true, true, true], "múltiplos de 24 fecham; zero também");
eq([25, 245, 10, 1, 24.5].map((u) => cx.fechaCaixa(u, 24)), [false, false, false, false, false], "o resto não fecha");
eq([cx.fechaCaixa(5, 1), cx.fechaCaixa(5.5, 1)], [true, false], "caixa 1: qualquer inteiro; fração não");
eq(cx.fechaCaixa(0.3, 0.1), true, "conta exata: 0,3 com caixa de 0,1 fecha (0.3 % 0.1 no JavaScript não dá zero)");
eq([cx.lerUnidades("48", 24), cx.lerUnidades("25", 24), cx.lerUnidades("", 24), cx.lerUnidades("abc", 24)], [48, NaN, null, NaN], "o campo das unidades: aceita 48, recusa 25; vazio apaga");
eq(cx.lerUnidades("1.200", 24), 1200, "1.200 é mil e duzentos, e não 1,2");

// ── 4. As duas saídas (C12) ──
eq(cx.textoDasSugestoes(25, 24), "24 ou 48", "25: 24 ou 48");
eq(cx.textoDasSugestoes(245, 24), "240 ou 264", "245: 240 ou 264");
eq(cx.textoDasSugestoes(10, 24), "24", "abaixo de uma caixa, só a de cima");
eq(cx.textoDasSugestoes(48, 36), "36 ou 72", "a caixa passou a 36: 36 ou 72");
eq(cx.textoDasSugestoes(1000, 24), "984 ou 1008", "sem ponto de milhar: é o que se digita");
eq(cx.dicaDaCaixa(25, 24), "A caixa tem 24: use 24 ou 48, ou troque a Qt unid. cx.", "a dica inteira");

// ── 5. Sair do campo com um valor recusado (C13) ──
eq(cx.aoSairDoCampo(NaN, 24, null), null, "digitou 245: o 24 passou no caminho, e o campo volta a vazio");
eq(cx.aoSairDoCampo(NaN, 24, 48), 48, "o mesmo, com 48 antes: volta a 48");
eq(cx.aoSairDoCampo(NaN, 48, 48), undefined, "nada foi gravado no caminho: nada a desfazer");
eq(cx.aoSairDoCampo(240, 240, 48), undefined, "valor aceito: fica");

// ── 6. O que cada campo aceita (C14) ──
eq(["1,5", "-1", "x", "", "0"].map((t) => cx.lerCaixasNegociadas(t, 24)), [NaN, NaN, NaN, null, 0], "caixas: só inteiro; vazio apaga");
eq(["12", "0", "1,5", "", "1.000"].map(cx.lerCaixa), [12, NaN, NaN, null, 1000], "a Qt unid. cx: inteiro de 1 para cima; vazio volta ao cadastro");

// ── 7. A caixa trocada é do PRODUTO (C5, C15) ──
eq(cx.trocarCaixa({}, 66633, 12, 24), { 66633: 12 }, "uma troca por produto: vale em todas as filiais");
eq(cx.trocarCaixa({ 66633: 12, 5: 6 }, 66633, null, 24), { 5: 6 }, "apagar volta ao cadastro, e não mexe nos outros");
eq(cx.trocarCaixa({ 66633: 12 }, 66633, 24, 24), {}, "digitar a do cadastro é voltar a ela");
const antes = Object.freeze({ 1: 2 });
eq([cx.trocarCaixa(antes, 9, 3, 4), antes], [{ 1: 2, 9: 3 }, { 1: 2 }], "não muda o objeto de entrada (é estado do React)");

// ── 8. O carrinho (C6, C10, C19) ──
const { motivoParaNaoEntrar } = await import("@/lib/carrinho");
const { itemParaOCarrinho } = await import("@/lib/carrinhoDaTela");
const calculado = { caso: "calculado", resultado: { precoNovo: 12.5 } };
eq(motivoParaNaoEntrar({ qtdComprada: 48 }, calculado, 24), null, "48 com caixa de 24: entra");
eq(motivoParaNaoEntrar({ qtdComprada: 48 }, calculado, 36), "A caixa tem 36: use 36 ou 72, ou troque a Qt unid. cx.", "a caixa passou a 36: não entra, e diz por quê");
eq(motivoParaNaoEntrar({ qtdComprada: 36 }, calculado), null, "C10: sem a caixa (pré-pedido reaberto), a quantidade gravada entra como estava");
eq(motivoParaNaoEntrar({ qtdComprada: 48, qtdBonificada: 5 }, calculado, 24), null, "C7: a bonificada é livre");
eq(itemParaOCarrinho({ campos: { qtdComprada: 25 }, reforma: calculado, caixa: 24 }).motivo, "A caixa tem 24: use 24 ou 48, ou troque a Qt unid. cx.", "a mesma trava ao congelar o item");
const alteracao = ler("client-new-kpi/hooks/useAlteracaoDoPrePedido.ts");
ok(!/caixa/i.test(alteracao), "o pré-pedido reaberto não informa a caixa");
const daTela = ler("client-new-kpi/lib/carrinhoDaTela.ts");
ok(/motivoParaNaoEntrar\(e\.campos, reforma, e\.caixa\)/.test(daTela), "a linha da grade informa a caixa");

// ── 9. A coluna: à esquerda da Qtd. negociada (C1), com o Total (C9) ──
const { COLUNAS_DA_GRADE, GRUPOS_DA_GRADE } = await import("@/lib/colunasDaGrade");
const { GRUPOS_RECOLHIVEIS } = await import("@/lib/gruposRecolhiveis");
eq(COLUNAS_DA_GRADE.filter((c) => [27, 28, 31].includes(c.posicao)).map((c) => [c.id, c.rotulo, c.grupo]),
  [["alturaPal", "Altura", "compra"], ["caixasNegociadas", "Caixas negociadas", "compra"], ["qtdNegociada", "Qtd. negociada", "compra"]], "posições 27, 28 e 31 (na 29 e na 30, as Camadas e os Paletes, sp109)");
eq(GRUPOS_RECOLHIVEIS.find((g) => g.id === "compra"), { id: "compra", primeira: 20, colunas: 17, fica: "primeira" }, "encolhida, a Compra continua só com o custo de compra");
const css = ler("client-new-kpi/app/globals.css");
for (const id of ["entrada", "custo", "saida"]) {
  const g = GRUPOS_DA_GRADE.find((x) => x.id === id);
  eq(css.split(`:nth-child(n + ${g.primeira}):nth-child(-n + ${g.ultima})`).length - 1, 4, `${id}: a faixa ${g.primeira}–${g.ultima}, no cabeçalho e no corpo, nos dois temas`);
}
const tabela = ler("client-new-kpi/components/simulador-preco/TabelaSimulador.tsx");
const cabecalho = tabela.slice(tabela.indexOf('<th className="celula-descricao largura-codigo-e-produto'), tabela.indexOf("<CabecalhoReforma />"));
const ordem = ["Altura\n", "Caixas\n", "Qtd.\n              <br />\n              negociada"].map((t) => cabecalho.indexOf(t));
ok(ordem.every((p, i) => p > (ordem[i - 1] ?? 0)), "no cabeçalho, na mesma ordem", texto(ordem));
const [cCaixa, cPalete, cCaixas, cUnidades, cBonif] = ["<CelulaDaCaixa", '(["qtTotPal", "lastroPal", "alturaPal"] as const)', '["caixas", 1]', "<CelulaDaQuantidade", '(["qtdBonificada", "verbaPct", "baseVerba", "verbaFixa"] as const)'].map((t) => tabela.indexOf(t));
ok(cCaixa > 0 && cPalete > cCaixa && cCaixas > cPalete && cUnidades > cCaixas && cBonif > cUnidades, "as células na ordem do cabeçalho", texto([cCaixa, cPalete, cCaixas, cUnidades, cBonif]));
ok(/soma\(caixasDasUnidades\(t\.qtdComprada, caixa\)/.test(tabela), "C9: o Total mostra as caixas, unidades somadas ÷ caixa");
const celulas = ler("client-new-kpi/components/simulador-preco/CelulasDaCaixa.tsx");
ok(/tabIndex=\{foraDoTab \? -1 : undefined\}/.test(celulas), "o campo sabe ficar fora do Tab");
const soDaCaixa = celulas.slice(celulas.indexOf("export function CelulaDaCaixa"), celulas.indexOf("type Medida"));
ok(/\n      foraDoTab\n/.test(soDaCaixa) && !/campo=/.test(soDaCaixa), "C16: a Qt unid. cx fica fora do Tab e das setas");
ok(!/foraDoTab/.test(celulas.slice(celulas.indexOf("export function CelulaDaEmbalagem"))), "C16: as caixas e as unidades ficam no Tab");
ok(/Cadastro: /.test(celulas), "C15: a dica mostra a caixa do cadastro");

// ── 10. A página: um estado só, na memória, que se limpa com os outros (C3, C18) ──
const pagina = ler("client-new-kpi/app/simulador-preco/page.tsx");
ok(/useState<CaixasTrocadas>\(SEM_CAIXAS\)/.test(pagina), "as caixas trocadas no estado da página");
eq(pagina.split("setCaixas(SEM_CAIXAS)").length - 1, 4, "limpas ao entrar e sair da alteração, no Descartar edições e no Desfazer");
ok(/window\.confirm\([\s\S]{0,600}As caixas trocadas voltam às do cadastro\./.test(pagina), "o Desfazer avisa que as caixas também voltam");
ok(/const temEdicoes = [^;]*Object\.keys\(caixas\)\.length/.test(pagina), "contam no Descartar edições");
ok(/contarPendencias\(NADA, rascunhoTotais\) \+ novosNaTela\.length \+ Object\.keys\(caixas\)\.length/.test(pagina), "contam no aviso ao sair");
for (const [nome, t] of [["a página", pagina], ["a regra", ler("client-new-kpi/lib/caixasNegociadas.ts")], ["as células", celulas]]) {
  ok(!/(local|session)Storage/.test(t), `${nome} não guarda nada no navegador`);
}

// ── 11. O quadro do produto (C8, C17) ──
const quadro = ler("client-new-kpi/components/simulador-preco/QuadroSimulacao.tsx");
ok(/motivoParaNaoEntrar\(camposQueValem, reformaDoQuadro, caixa\)/.test(quadro), "o carrinho do quadro confere a caixa");
ok(/const podeConfirmar =[^;]*!quantidadeRecusada/.test(quadro), "quantidade que não fecha trava o Confirmar");
ok(/cx de /.test(quadro), 'mostra "2 cx de 24" embaixo da quantidade');
ok(/textoAlterado=\{daCaixa \? textoDaCaixa : "Padrão 0"\}/.test(quadro), 'no lugar do "Padrão 0": os dois juntos não cabem embaixo do campo');
ok(/atencao=\{daCaixa && naoFecha\}/.test(quadro) && /text-\[var\(--warning\)\]/.test(quadro), "a quantidade gravada que não fecha avisa em âmbar");
ok(/caixa=\{caixaQueVale\(linhaDoQuadro\.produto\.qtUnitCx, caixas\[linhaDoQuadro\.produto\.codProd\]\)\}/.test(pagina), "o quadro recebe a caixa que vale na grade");

console.log(`sp105: ${conferencias} conferências, ${falhas} falha(s).`);
if (falhas > 0) process.exit(1);
