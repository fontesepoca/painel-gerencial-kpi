/**
 * sp109: negociar também em camadas e paletes (spec 2026-12-28-simulador-camadas-e-paletes-design, P1 a P12), pelo modelo da
 * planilha de pedidos da P&G: "digite em um campo", caixas, camadas ou paletes. O que se guarda é sempre a quantidade em
 * UNIDADES. Sem banco e sem a planilha: os exemplos dela estão aqui.
 *
 *   node --experimental-strip-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/simulador-preco/validacao/sp109_camadas_e_paletes.mjs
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

// ── 1. As linhas da planilha: unidades = T×E + U×(E×F) + V×(E×H), e a volta em P, Q e R ──
//   [código, IT/CS, CS/CAM, CS/PAL, paletes digitados, unidades, caixas, camadas]
for (const [cod, caixa, lastro, palete, digitado, unidades, caixas, camadas] of [
  [54815, 24, 13, 52, "5", 6240, 260, 20],
  [41057, 18, 23, 115, "3", 6210, 345, 15],
]) {
  eq(cx.lerEmbalagens(digitado, palete, caixa), unidades, `${cod}: ${digitado} paletes = ${unidades} unidades, como na planilha`);
  eq([cx.embalagensDasUnidades(unidades, 1, caixa), cx.embalagensDasUnidades(unidades, lastro, caixa), cx.embalagensDasUnidades(unidades, palete, caixa)],
    [caixas, camadas, Number(digitado)], `${cod}: a volta em caixas, camadas e paletes`);
  eq(cx.lerEmbalagens(String(camadas), lastro, caixa), unidades, `${cod}: digitar ${camadas} camadas dá o mesmo`);
  eq(cx.lerEmbalagens(String(caixas), 1, caixa), unidades, `${cod}: digitar ${caixas} caixas dá o mesmo`);
}

// ── 2. Fração (P3, P4): aceita quando dá caixa inteira ──
eq([cx.lerEmbalagens("1,5", 52, 24), cx.lerEmbalagens("0,5", 52, 24)], [1872, 624], "1,5 e 0,5 palete de 52: 78 e 26 caixas");
eq(cx.lerEmbalagens("0,5", 13, 24), NaN, "meia camada de 13 são 6,5 caixas: não grava");
eq(cx.lerEmbalagens("0,77", 13, 24), NaN, "0,77 é só o que se mostra: digitado, não dá caixa inteira");
eq(cx.lerEmbalagens("1,1", 10, 6), 66, "conta exata: 1,1 × 10 são 11 caixas (no JavaScript, 11,000000000000002)");
eq(["", "abc", "-1", "0", "1.000"].map((t) => cx.lerEmbalagens(t, 52, 24)), [null, NaN, NaN, 0, 1248000], "vazio apaga; letra e negativo não; 1.000 é mil");
eq([cx.embalagensDasUnidades(240, 13, 24), cx.embalagensDasUnidades(240, 52, 24)], [0.77, 0.19], "10 caixas: 0,77 camada e 0,19 palete");
eq([1, 431, 433].map((c) => cx.embalagensDasUnidades(c * 12, 432, 12)), [0.0023, 0.9977, 1.0023], "1, 431 e 433 caixas num palete de 432: nem zero, nem 1 redondo");
eq([cx.embalagensDasUnidades(null, 13, 24), cx.embalagensDasUnidades(0, 13, 24)], [null, 0], "sem quantidade, vazio; zero é zero");

// ── 3. As caixas de antes não mudam: são o caso de 1 caixa por embalagem ──
for (const t of ["2", "1,5", "", "x", "-1", "0", "1.200"]) eq(cx.lerEmbalagens(t, 1, 24), cx.lerCaixasNegociadas(t, 24), `caixas: "${t}" lido igual`);
for (const u of [48, 25, 10, 0, null]) eq(cx.embalagensDasUnidades(u, 1, 24), cx.caixasDasUnidades(u, 24), `caixas: ${u} unidades mostradas igual`);

// ── 4. A camada e o palete saem da caixa do cadastro (a troca na tela, P8, saiu em 30/12/2026) ──
eq([cx.embalagensDasUnidades(6240, 13, 12), cx.embalagensDasUnidades(6240, 52, 12)], [40, 10], "as mesmas unidades com caixa de 12, e não 24: o dobro de camadas e de paletes");

// ── 5. Quantas caixas em cada um (P5, P6) ──
eq(cx.caixasDoPalete({ lastroPal: 13, alturaPal: 4, qtTotPal: 52 }), { camadas: 13, paletes: 52 }, "do cadastro");
eq(cx.caixasDoPalete({ lastroPal: 11, alturaPal: 4, qtTotPal: 55 }), { camadas: 11, paletes: 55 }, "o palete é o do cadastro, mesmo diferente de lastro × altura (67183 da planilha)");
eq(cx.caixasDoPalete({ lastroPal: 13, alturaPal: 4, qtTotPal: 0 }), { camadas: 13, paletes: 52 }, "sem o palete no cadastro: lastro × altura");
eq(cx.caixasDoPalete({ lastroPal: 0, alturaPal: 0, qtTotPal: 0 }), { camadas: null, paletes: null }, "cadastro zerado (P&G na F25): sem conversão");
eq(cx.caixasDoPalete({ lastroPal: null, alturaPal: null, qtTotPal: null }), { camadas: null, paletes: null }, "sem cadastro: sem conversão");
eq(cx.caixasDoPalete({ lastroPal: null, alturaPal: 4, qtTotPal: 52 }), { camadas: null, paletes: 52 }, "só o palete: a camada fica sem conversão");

// ── 5b. Camada é a ALTURA, e lastro é a quantidade de caixas em cada camada (Gabriel, 28/12/2026) ──
{
  const p = { lastroPal: 13, alturaPal: 4, qtTotPal: 52 };
  const e = cx.caixasDoPalete(p);
  eq(cx.lerEmbalagens("1", e.camadas, 24), 13 * 24, "1 camada = o lastro (13 caixas) × a caixa");
  eq(cx.lerEmbalagens(String(p.alturaPal), e.camadas, 24), cx.lerEmbalagens("1", e.paletes, 24), "tantas camadas quanto a altura = 1 palete");
  // Cada campo preenche os outros três: [caixas, camadas, paletes, unidades].
  const todos = (u) => [cx.embalagensDasUnidades(u, 1, 24), cx.embalagensDasUnidades(u, e.camadas, 24), cx.embalagensDasUnidades(u, e.paletes, 24), u];
  for (const [de, u] of [["104 caixas", cx.lerEmbalagens("104", 1, 24)], ["8 camadas", cx.lerEmbalagens("8", e.camadas, 24)], ["2 paletes", cx.lerEmbalagens("2", e.paletes, 24)], ["2.496 unidades", cx.lerUnidades("2496", 24)]])
    eq(todos(u), [104, 8, 2, 2496], `digitar ${de} preenche os outros três`);
}
// O QTTOTPAL é "NORMALMENTE" a quantidade de caixas por palete: a conta usa, e a tela diz que está em revisão.
eq([[11, 4, 55], [13, 4, 52], [13, 4, 0], [0, 0, 0], [null, null, null], [null, 4, 52]].map(([lastroPal, alturaPal, qtTotPal]) => cx.paleteNaoConfere({ lastroPal, alturaPal, qtTotPal })),
  [44, null, null, null, null, null], "QTTOTPAL diferente de lastro × altura: diz quanto daria; sem um dos três, não há o que comparar");

// ── 6. As colunas: entre as Caixas e a Qtd. negociada, e tudo depois anda duas casas ──
const { COLUNAS_DA_GRADE, GRUPOS_DA_GRADE } = await import("@/lib/colunasDaGrade");
const { GRUPOS_RECOLHIVEIS } = await import("@/lib/gruposRecolhiveis");
eq(COLUNAS_DA_GRADE.filter((c) => c.posicao >= 28 && c.posicao <= 31).map((c) => [c.posicao, c.id, c.rotulo, c.grupo]), [
  [28, "caixasNegociadas", "Caixas negociadas", "compra"], [29, "camadasNegociadas", "Camadas negociadas", "compra"],
  [30, "paletesNegociados", "Paletes negociados", "compra"], [31, "qtdNegociada", "Qtd. negociada", "compra"],
], "posições 28 a 31, na ordem da planilha");
eq(GRUPOS_DA_GRADE.slice(3).map((g) => [g.id, g.primeira, g.ultima]),
  [["compra", 20, 39], ["entrada", 40, 45], ["custo", 46, 49], ["saida", 50, 55], ["reforma", 56, 64], ["preco", 65, 69]], "os grupos depois da Compra (andaram duas casas aqui, e mais três na sp116)");
eq(GRUPOS_RECOLHIVEIS.slice(3).map((g) => [g.id, g.primeira, g.colunas, g.fica]),
  [["compra", 20, 20, 21], ["entrada", 40, 6, "ultima"], ["custo", 46, 4, "ultima"], ["saida", 50, 6, "ultima"], ["reforma", 56, 9, 61], ["preco", 65, 5, "ultima"]], "encolhidos, fica uma coluna de cada (Reforma e Preço mudaram em 29/12/2026, sp110)");
eq([COLUNAS_DA_GRADE.find((c) => c.posicao === 61)?.id, COLUNAS_DA_GRADE.find((c) => c.posicao === 69)?.id], ["aliquotaEfetiva", "precoSugerido"], "a 61 é a Alíquota efetiva, e a 69, a última, o Preço sugerido sistema");
const css = ler("client-new-kpi/app/globals.css");
for (const id of ["entrada", "custo", "saida"]) {
  const g = GRUPOS_DA_GRADE.find((x) => x.id === id);
  eq(css.split(`:nth-child(n + ${g.primeira}):nth-child(-n + ${g.ultima})`).length - 1, 4, `${id}: a faixa ${g.primeira}–${g.ultima}, no cabeçalho e no corpo, nos dois temas`);
}

// ── 7. A tela ──
const tabela = ler("client-new-kpi/components/simulador-preco/TabelaSimulador.tsx");
const cabecalho = tabela.slice(tabela.indexOf('<th className="celula-descricao largura-codigo-e-produto'), tabela.indexOf("<CabecalhoReforma />"));
const ordem = ["Caixas\n", "Camadas\n", "Paletes\n", "Qtd.\n              <br />\n              negociada"].map((t) => cabecalho.indexOf(t));
ok(ordem.every((p, i) => p > (ordem[i - 1] ?? 0)), "no cabeçalho, na mesma ordem", texto(ordem));
for (const nome of ["Cx por\n", "Paletes\n"]) ok(/<EmRevisao \/>/.test(cabecalho.slice(cabecalho.indexOf(nome)).split("</th>")[0]), `"em revisão" escrito no cabeçalho de ${nome.trim()}`);
ok(/function EmRevisao\(\)[\s\S]{0,160}>em revisão</.test(tabela), "a marca é texto à vista, e não só dica");
ok(/cx por camada/.test(cabecalho.slice(cabecalho.indexOf("Lastro\n")).split("</th>")[0]), "o cabeçalho diz o que é o Lastro");
ok(/camadas/.test(cabecalho.slice(cabecalho.indexOf("Altura\n")).split("</th>")[0]), "e a Altura");
ok(/paleteNaoConfere\(p\)/.test(tabela), "a linha em que o cadastro não confere fica marcada");
ok(/\["caixas", 1\],\s*\["camadas", porEmbalagem\.camadas\],\s*\["paletes", porEmbalagem\.paletes\]/.test(tabela), "as três medidas saem do mesmo laço, na ordem da planilha");
const total = tabela.slice(tabela.indexOf("soma(caixasDasUnidades(t.qtdComprada, caixa)"), tabela.indexOf("soma(t.qtdComprada, false"));
eq(total.split("vazia(false, TD_FUNDO_COMPRA)").length - 1, 2, "P10: a linha Total tem as duas células, vazias");
const celulas = ler("client-new-kpi/components/simulador-preco/CelulasDaCaixa.tsx");
ok(!/foraDoTab/.test(celulas.slice(celulas.indexOf("export function CelulaDaEmbalagem"))), "P9: os campos novos ficam no Tab e nas setas");
ok(/porEmbalagem === null/.test(celulas) && /cadastro desta filial/.test(celulas), "P6: sem cadastro, — e o motivo na dica");
ok(!/(local|session)Storage/.test(celulas + ler("client-new-kpi/lib/caixasNegociadas.ts")), "nada guardado no navegador");

// ── "Un. bonificadas" (Gabriel, 29/12/2026; era Qtd. bonificada): o mesmo nome na grade, no painel de colunas e no quadro ──
{
  const ler = (f) => readFileSync("client-new-kpi/" + f, "utf8").replace(/\r\n/g, "\n");
  const grade = ler("components/simulador-preco/TabelaSimulador.tsx");
  const quadro = ler("components/simulador-preco/QuadroSimulacao.tsx");
  ok(/>\s*Un\.\s*<br \/>\s*bonificadas\s*<\/th>/.test(grade), "o título da grade é Un. bonificadas");
  ok(/qtdBonificada: "Unidades bonificadas"/.test(grade), "e o campo diz o mesmo a quem usa leitor de tela");
  ok(quadro.includes('{ campo: "qtdBonificada", rotulo: "Un. bonificadas" }'), "o quadro do produto usa o mesmo nome");
  ok(![grade, quadro, ler("lib/colunasDaGrade.ts")].some((t) => /["`>][^"`\n]*qtd\. bonificada[^"`\n]*["`<]/i.test(t.replace(/\/\/.*|\/\*[\s\S]*?\*\//g, ""))), "o nome antigo não sobrou em nenhum texto da tela");
}

// ── "un epc", em minúsculo, embaixo do título Qtd. negociada (Gabriel, 29/12/2026): na grade e no pré-pedido ──
const embaixo = /negociada\s*<span className="block [^"]*normal-case[^"]*">un epc<\/span>\s*<\/th>/g;
eq(tabela.match(embaixo)?.length, 1, "na grade, só na Qtd. negociada");
eq(ler("client-new-kpi/components/simulador-preco/ItensDoPrePedido.tsx").match(embaixo)?.length, 1, "nos itens do pré-pedido, também");

console.log(`sp109: ${conferencias} conferências, ${falhas} falha(s).`);
if (falhas > 0) process.exit(1);
