/**
 * sp105: as caixas negociadas e a conversão entre caixa e unidade (spec 2026-12-28-simulador-caixas-negociadas-design,
 * C1 a C19; Gabriel, 28/12/2026: "não poderemos adicionar 25 unidades, pois a caixa tem 24"). A quantidade guardada é
 * sempre a de UNIDADES. A caixa é SEMPRE a do cadastro: a troca na tela (C3 a C5, C15, C16, C18) saiu em 30/12/2026, a
 * pedido do Gabriel ("deixe o QTUNITCX como fixo"). Sem banco.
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

// ── 1. A caixa que vale: a do cadastro, sempre (30/12/2026) ──
eq(cx.caixaQueVale(24), 24, "a do cadastro");
eq(cx.caixaQueVale(24, 12), 24, "não há segundo valor que a troque");
eq([null, 0, -3].map((v) => cx.caixaQueVale(v)), [1, 1, 1], "vazia ou menor que 1 no cadastro conta 1");
eq(["trocarCaixa", "lerCaixa", "SEM_CAIXAS"].filter((n) => n in cx), [], "a regra não tem mais como trocar a caixa");

// ── 2. A conversão, nos dois sentidos (C1) ──
eq(cx.caixasDasUnidades(48, 24), 2, "48 unidades, caixa de 24: 2 caixas");
eq(cx.lerCaixasNegociadas("2", 24), 48, "2 caixas de 24: 48 unidades");
eq(cx.caixasDasUnidades(48, 12), 4, "48 unidades, caixa de 12: 4 caixas");
eq(cx.caixasDasUnidades(48, 36), 1.33, "48 com caixa de 36 (a do cadastro mudou depois do pré-pedido): 1,33, que não fecha");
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
eq(cx.textoDasSugestoes(48, 36), "36 ou 72", "48 com caixa de 36: 36 ou 72");
eq(cx.textoDasSugestoes(1000, 24), "984 ou 1008", "sem ponto de milhar: é o que se digita");
eq(cx.dicaDaCaixa(25, 24), "A caixa tem 24: use 24 ou 48.", "a dica inteira, sem mandar trocar a caixa");

// ── 5. Sair do campo com um valor recusado (C13) ──
eq(cx.aoSairDoCampo(NaN, 24, null), null, "digitou 245: o 24 passou no caminho, e o campo volta a vazio");
eq(cx.aoSairDoCampo(NaN, 24, 48), 48, "o mesmo, com 48 antes: volta a 48");
eq(cx.aoSairDoCampo(NaN, 48, 48), undefined, "nada foi gravado no caminho: nada a desfazer");
eq(cx.aoSairDoCampo(240, 240, 48), undefined, "valor aceito: fica");

// ── 6. O que cada campo aceita (C14) ──
eq(["1,5", "-1", "x", "", "0"].map((t) => cx.lerCaixasNegociadas(t, 24)), [NaN, NaN, NaN, null, 0], "caixas: só inteiro; vazio apaga");

// ── 7. A Qt unid. cx é só leitura na grade (30/12/2026) ──
{
  const tabela = ler("client-new-kpi/components/simulador-preco/TabelaSimulador.tsx");
  const celulas = ler("client-new-kpi/components/simulador-preco/CelulasDaCaixa.tsx");
  ok(!/CelulaDaCaixa\b/.test(tabela) && !/function CelulaDaCaixa\b/.test(celulas), "sem campo para digitar a caixa");
  ok(/\{novo \? "—" : quantidade\(caixa\)\}/.test(tabela), "a célula mostra a mesma caixa da conta; no produto novo, —");
  ok(!/onCaixa|caixaTrocada|CaixasTrocadas/.test(tabela), "a grade não recebe caixa trocada");
}

// ── 8. O carrinho (C6, C10, C19) ──
const { motivoParaNaoEntrar } = await import("@/lib/carrinho");
const { itemParaOCarrinho } = await import("@/lib/carrinhoDaTela");
const calculado = { caso: "calculado", resultado: { precoNovo: 12.5 } };
eq(motivoParaNaoEntrar({ qtdComprada: 48 }, calculado, 24), null, "48 com caixa de 24: entra");
eq(motivoParaNaoEntrar({ qtdComprada: 48 }, calculado, 36), "A caixa tem 36: use 36 ou 72.", "48 com caixa de 36: não entra, e diz por quê");
eq(motivoParaNaoEntrar({ qtdComprada: 36 }, calculado), null, "C10: sem a caixa (pré-pedido reaberto), a quantidade gravada entra como estava");
eq(motivoParaNaoEntrar({ qtdComprada: 48, qtdBonificada: 5 }, calculado, 24), null, "C7: a bonificada é livre");
eq(itemParaOCarrinho({ campos: { qtdComprada: 25 }, reforma: calculado, caixa: 24 }).motivo, "A caixa tem 24: use 24 ou 48.", "a mesma trava ao congelar o item");
const alteracao = ler("client-new-kpi/hooks/useAlteracaoDoPrePedido.ts");
ok(!/caixa/i.test(alteracao), "o pré-pedido reaberto não informa a caixa");
const daTela = ler("client-new-kpi/lib/carrinhoDaTela.ts");
ok(/motivoParaNaoEntrar\(e\.campos, reforma, e\.caixa\)/.test(daTela), "a linha da grade informa a caixa");

// ── 9. A coluna: à esquerda da Qtd. negociada (C1), com o Total (C9) ──
const { COLUNAS_DA_GRADE, GRUPOS_DA_GRADE } = await import("@/lib/colunasDaGrade");
const { GRUPOS_RECOLHIVEIS } = await import("@/lib/gruposRecolhiveis");
eq(COLUNAS_DA_GRADE.filter((c) => [27, 28, 31].includes(c.posicao)).map((c) => [c.id, c.rotulo, c.grupo]),
  [["alturaPal", "Altura", "compra"], ["caixasNegociadas", "Caixas negociadas", "compra"], ["qtdNegociada", "Qtd. negociada", "compra"]], "posições 27, 28 e 31 (na 29 e na 30, as Camadas e os Paletes, sp109)");
eq(GRUPOS_RECOLHIVEIS.find((g) => g.id === "compra"), { id: "compra", primeira: 20, colunas: 20, fica: 21 }, "encolhida, a Compra continua só com o custo de compra");
const css = ler("client-new-kpi/app/globals.css");
for (const id of ["entrada", "custo", "saida"]) {
  const g = GRUPOS_DA_GRADE.find((x) => x.id === id);
  eq(css.split(`:nth-child(n + ${g.primeira}):nth-child(-n + ${g.ultima})`).length - 1, 4, `${id}: a faixa ${g.primeira}–${g.ultima}, no cabeçalho e no corpo, nos dois temas`);
}
const tabela = ler("client-new-kpi/components/simulador-preco/TabelaSimulador.tsx");
const cabecalho = tabela.slice(tabela.indexOf('<th className="celula-descricao largura-codigo-e-produto'), tabela.indexOf("<CabecalhoReforma />"));
const ordem = ["Altura\n", "Caixas\n", "Qtd.\n              <br />\n              negociada"].map((t) => cabecalho.indexOf(t));
ok(ordem.every((p, i) => p > (ordem[i - 1] ?? 0)), "no cabeçalho, na mesma ordem", texto(ordem));
const [cCaixa, cPalete, cCaixas, cUnidades, cBonif] = ['{novo ? "—" : quantidade(caixa)}', '(["qtTotPal", "lastroPal", "alturaPal"] as const)', '["caixas", 1]', "<CelulaDaQuantidade", '(["qtdBonificada", "verbaPct", "sellInPct", "sellOutPct", "verbaTotalPct", "baseVerba", "verbaFixa"] as const)'].map((t) => tabela.indexOf(t));
ok(cCaixa > 0 && cPalete > cCaixa && cCaixas > cPalete && cUnidades > cCaixas && cBonif > cUnidades, "as células na ordem do cabeçalho", texto([cCaixa, cPalete, cCaixas, cUnidades, cBonif]));
ok(/soma\(caixasDasUnidades\(t\.qtdComprada, caixa\)/.test(tabela), "C9: o Total mostra as caixas, unidades somadas ÷ caixa");
const celulas = ler("client-new-kpi/components/simulador-preco/CelulasDaCaixa.tsx");
ok(!/tabIndex|foraDoTab/.test(celulas), "C16: as caixas, as camadas, os paletes e as unidades ficam no Tab");

// ── 10. A página: nenhuma caixa guardada (30/12/2026) ──
const pagina = ler("client-new-kpi/app/simulador-preco/page.tsx");
ok(!/setCaixas|CaixasTrocadas|SEM_CAIXAS|mudarCaixa/.test(pagina), "a página não guarda caixa trocada");
ok(!/caixas trocadas/i.test(pagina), "e o Desfazer não fala mais delas");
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
ok(/caixa=\{caixaQueVale\(linhaDoQuadro\.produto\.qtUnitCx\)\}/.test(pagina), "o quadro recebe a mesma caixa da grade");
ok(!/se troca na grade/.test(quadro), "a dica do quadro não manda trocar a caixa");

console.log(`sp105: ${conferencias} conferências, ${falhas} falha(s).`);
if (falhas > 0) process.exit(1);
