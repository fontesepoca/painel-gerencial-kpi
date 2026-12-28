/**
 * sp108: o crédito de CBS e IBS da compra é o destacado na nota do fornecedor — sem o ST, sem o IPI e sem o
 * ICMS, o PIS e a COFINS da nota (spec 2026-12-28-simulador-base-do-credito-cbs-ibs; resposta de Ian Barbosa em
 * 28/12/2026). O custo continua com o ST e o IPI: só o crédito diminui.
 *
 * Casos feitos à mão, sem banco e sem rede.
 *
 *   node --experimental-strip-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs \
 *     docs/rotinas/simulador-preco/validacao/sp108_base_do_credito_cbs_ibs.mjs
 */
import { readFileSync } from "node:fs";
import { congelarItem, impostosDoTermo, lerCarrinho } from "@/lib/carrinho.ts";
import { cascataDoPreco } from "@/lib/cascataDoPreco.ts";
import { dicasDosImpostos, impostosDaLinha } from "@/lib/impostosDaLinha.ts";
import { calcularReforma } from "@/lib/precoReforma.ts";
import { reformaDaLinha } from "@/lib/reformaDaLinha.ts";
import { netDaLinha, stEntradaDoNet } from "@/lib/stEntrada.ts";
import { calcular, chaveRtc } from "@/lib/simuladorPreco.ts";

let conferencias = 0;
let falhas = 0;
function eq(obtido, esperado, descricao) {
  conferencias++;
  if (JSON.stringify(obtido) !== JSON.stringify(esperado)) {
    falhas++;
    console.log(`FALHA  ${descricao}\n       esperado ${JSON.stringify(esperado)}, veio ${JSON.stringify(obtido)}`);
  }
}
const ok = (cond, descricao) => eq(!!cond, true, descricao);
/** Igual até a 6ª casa, a do cálculo. A tela mostra 4. */
function perto(obtido, esperado, descricao, tolerancia = 0.000001) {
  conferencias++;
  if (typeof obtido !== "number" || !(Math.abs(obtido - esperado) <= tolerancia)) {
    falhas++;
    console.log(`FALHA  ${descricao}\n       esperado ${esperado}, veio ${obtido}`);
  }
}

const NCM = "33061000";
/** A figura do ST da Colgate na F25: (1 + 58,72%) × 25% − 12% = 27,68%. */
const FIGURA = { percIva: 58.72, percAliqInt: 25, percAliqExt: 12 };
const semNada = { percIpi: 0, percIcmsEnt: 0, percBaseRedEnt: 0, perPis: 0, perCofins: 0, percFreteFob: 0, percCbs: 0.9, margem: 17, percIcmsSaid: 0 };
const comIpi = { percIpi: 5, percIcmsEnt: 18, percBaseRedEnt: 0, perPis: 1.65, perCofins: 7.6, percFreteFob: 0, percCbs: 0.9, margem: 20, percIcmsSaid: 18 };

/** A linha na Reforma, pelo mesmo caminho da tela: o produto leva a figura do ST. */
function reforma({ preco = 6.199905, st = 0, pc = semNada, campos = {}, simples = "N", cenario = "2026", figura = {}, netDigitado } = {}) {
  const t = (nominal) => ({ aliquota: nominal, reducao: 60 });
  const a = { ncm: NCM, cst: "200", cClassTrib: "200035", estado: "CALCULADO", cbs: t(0.9), ibsUf: t(0.1), ibsMun: t(0), fundamento: null, erro: null };
  return reformaDaLinha(
    { produto: { ncm: NCM, cst: "200", cClassTrib: "200035", simplesNacional: simples, ...figura }, linha: calcular(preco, pc, st, netDigitado), percentuais: pc, st, campos },
    { cenario, mudancas: {}, creditoSimples: 20, icmsSobreCbs: false, porChave: new Map([[chaveRtc(NCM, "200", "200035"), a]]), carregando: false, disponivel: true },
  );
}
const conta = (e) => reforma(e).resultado;

// ── 1. O 65118 da F25: custo 6,199905 com ST de 27,68% e sem crédito de ICMS ──
//   ST 1,716134 · NET 4,483771 · ICMS da nota 12% = 0,538053 · base 3,945718 (era 6,199905)
//   2026: 0,36% + 0,04% → crédito 0,015783 (era 0,024800)
{
  const r = conta({ figura: FIGURA });
  perto(r.baseEntrada, 6.199905, "65118 F25: o Totalizador da Entrada não muda, o ST e o IPI são custo");
  perto(r.baseCredito, 3.945718, "65118 F25: a base do crédito é a da nota do fornecedor");
  perto(r.creditoCbs, 3.945718 * 0.0036, "65118 F25: crédito de CBS");
  perto(r.creditoIbs, 3.945718 * 0.0004, "65118 F25: crédito de IBS");
  perto(r.custoNet, 6.199905 - 3.945718 * 0.004, "65118 F25: o custo NET sai do Totalizador menos o crédito novo");
  const n = r.notaDoFornecedor;
  eq([n.net, n.percIcms, n.icms, n.pisCofins, n.frete], [4.483771, 12, 0.538053, 0, 0], "65118 F25: a nota aberta, para a tela explicar");
  const ad = 6.199905 - 3.945718 * 0.004;
  perto(r.precoNovo, ad / 0.83 + Math.round((ad / 0.83) * 36) / 10000 + Math.round((ad / 0.83) * 4) / 10000, "65118 F25: o preço sai do custo novo");
}

// ── 2. Os cenários (B2): a alíquota do ST segue o fator ICMS/ST ──
for (const [cenario, base, credito] of [["2026", 3.945718, 0.004], ["2027", 3.945718, 0.0452], ["2029", 3.9995233, 0.052], ["2033", 4.483771, 0.106]]) {
  const r = conta({ figura: FIGURA, cenario });
  perto(r.baseCredito, base, `${cenario}: a base do crédito`);
  perto(r.creditoCbs + r.creditoIbs, base * credito, `${cenario}: CBS + IBS`);
}

// ── 3. IPI, ICMS, PIS e COFINS sem ST: 10 − 1,8 − 8,2 × 9,25% = 7,4415 (era 7,9415, com o IPI de 0,5) ──
{
  const r = conta({ preco: 10, pc: comIpi });
  perto(r.baseEntrada, 7.9415, "com IPI: o Totalizador continua com ele");
  perto(r.baseCredito, 7.4415, "com IPI: a base do crédito é sem ele");
  perto(conta({ preco: 10, pc: comIpi, cenario: "2027" }).baseCredito, 8.2, "2027: sem PIS e COFINS na nota, só sai o ICMS");
}

// ── 4. ST com crédito de ICMS na linha: vale o ICMS de entrada, e não a alíquota do ST; tudo sobre o NET ──
//   custo 10 · NET 7,232 · ICMS 18% = 1,30176 · PIS/COFINS 9,25% de 5,93024 = 0,548547 · base 5,381693
{
  const r = conta({ preco: 10, pc: { ...comIpi, percIpi: 0 }, figura: FIGURA });
  eq(r.notaDoFornecedor.percIcms, 18, "com crédito de ICMS: a alíquota é a de entrada");
  perto(r.baseCredito, 5.381693, "com crédito de ICMS e ST: a base sai do NET", 0.000002);
}

// ── 5. Bonificação (B4): só a comprada dá crédito, com SIM ou com NÃO ──
{
  const nao = conta({ preco: 10, pc: comIpi, campos: { qtdComprada: 100, qtdBonificada: 25 } });
  const sim = conta({ preco: 10, pc: comIpi, campos: { qtdComprada: 100, qtdBonificada: 25, bonifGeraCredito: true } });
  perto(nao.baseCredito, 7.4415 * 0.8, "bonificação: a base é a da comprada, rateada");
  perto(sim.baseCredito, 7.4415 * 0.8, "bonificação que gera crédito: mexe no ICMS, não na base da CBS");
  ok(sim.creditoIcms > nao.creditoIcms, "e o crédito de ICMS continua mudando com o SIM");
  perto(conta({ preco: 10, pc: comIpi, campos: { qtdComprada: 0, qtdBonificada: 25 } }).baseCredito, 7.4415, "só bonificada, sem comprada: não há rateio");
}

// ── 6. Fornecedor do Simples: sem ICMS da nota, como já era, e com a % do crédito ──
{
  const r = conta({ figura: FIGURA, simples: "S" });
  eq([r.notaDoFornecedor.percIcms, r.notaDoFornecedor.icms], [0, 0], "Simples: sem ICMS da nota");
  perto(r.baseCredito, 4.483771, "Simples: a base é o NET, sem o ST");
  perto(r.creditoCbs, 4.483771 * 0.0036 * 0.2, "Simples: só 20% do crédito");
}

// ── 7. NET digitado: a base parte dele, e não do NET tirado do custo ──
{
  const net = 5;
  const custo = net + stEntradaDoNet(net, 5, FIGURA);
  const pc = { ...semNada, percIpi: 5 };
  const r = conta({ preco: custo, pc, figura: FIGURA, netDigitado: net });
  perto(r.baseCredito, 4.4, "NET 5 digitado: 5 − 12% = 4,40");
  eq(netDaLinha({ vlUltPCompra: custo, baseIpi: net }, FIGURA), 5, "netDaLinha: o digitado");
  eq(netDaLinha({ vlUltPCompra: 6.199905 }, FIGURA), 4.483771, "netDaLinha: o do custo, sem o ST");
}

// ── 8. B6: sem ST, sem IPI e sem bonificação que gera crédito, nada muda. A base é o Totalizador, exato ──
{
  const NEGOCIACOES = [{}, { qtdComprada: 72000, qtdBonificada: 10 }, { qtdComprada: 7, qtdBonificada: 3, verbaPct: 5, baseVerba: "NET", verbaFixa: 0.1 }];
  const LINHAS = [
    ["ICMS", { ...semNada, percIcmsEnt: 12, percIcmsSaid: 12 }],
    ["tudo menos IPI", { ...comIpi, percIpi: 0, percFreteFob: 2 }],
    ["redução de base", { ...comIpi, percIpi: 0, percBaseRedEnt: 61.11 }],
  ];
  for (const [nome, pc] of LINHAS)
    for (const cenario of ["2026", "2027", "2029", "2033"])
      for (const simples of ["N", "S"])
        for (const campos of NEGOCIACOES) {
          const r = conta({ preco: 7.219839, pc, cenario, simples, campos });
          eq(r.baseCredito, r.baseEntrada, `não muda: ${nome} · ${cenario} · ${simples} · ${JSON.stringify(campos)}`);
        }
}

// ── 9. Chamada direta, sem os dados da nota (testes antigos): o custo é o NET ──
{
  const t = { aliquota: 0.9, reducao: 0 };
  const r = calcularReforma({
    linha: calcular(10, { ...semNada, percIcmsEnt: 12 }, 0), percentuais: { ...semNada, percIcmsEnt: 12 }, st: 0, campos: {}, simplesNacional: "N", cst: "000",
    aliquota: { ncm: NCM, cst: "000", cClassTrib: "000001", estado: "CALCULADO", cbs: t, ibsUf: t, ibsMun: t, fundamento: null, erro: null },
    cenario: { cbs: 11.2, ibsUf: 0.05, ibsMun: 0.05, pisCofinsAtivo: false, fatorIcmsSt: 1 }, creditoSimples: 20,
  });
  eq([r.baseCredito, r.baseEntrada], [8.8, 8.8], "sem a figura do ST: base = 10 − 1,2");
}

// ── 10. A grade: a célula sabe a base, e a dica não diz mais que ela é o Totalizador ──
{
  const i = impostosDaLinha(reforma({ figura: FIGURA }));
  perto(i.custo.base, 3.945718, "impostosDaLinha leva a base do crédito");
  perto(i.entrada.total - i.custo.cbs.valor - i.custo.ibs.valor - i.custo.verba.valor, i.custo.total, "o Custo continua fechando a partir do Totalizador da Entrada");
  const dicas = dicasDosImpostos("2026 Oficial RFB");
  ok(!/base do crédito/i.test(dicas.totalEntrada), "a dica do Totalizador não se diz base do crédito");
  for (const id of ["cbs", "ibsCredito"]) ok(/nota do fornecedor/.test(dicas[id]) && !/total da entrada ×/.test(dicas[id]), `${id}: a dica fala da nota do fornecedor`);
}

// ── 11. O quadro: a linha "Base da nota" aparece quando a base não é o subtotal de cima ──
{
  const ids = (e) => cascataDoPreco(reforma(e)).linhas.map((l) => l.id);
  const c = cascataDoPreco(reforma({ figura: FIGURA })).linhas;
  const pos = (id) => c.findIndex((l) => l.id === id);
  ok(pos("baseNota") > pos("custoSemIcms") && pos("baseNota") === pos("credCbsIbs") - 1, "com ST: a base vem logo antes do crédito");
  const nota = c[pos("baseNota")];
  eq([nota?.rotulo, nota?.sinal, nota?.valor], ["Base da nota do fornecedor", "", 3.945718], "a linha é informativa: não soma na cascata");
  eq(c[pos("credCbsIbs")].base, 3.945718, "o crédito parte dela");
  ok(nota?.passos?.some((p) => /4,4838/.test(p)) && nota.passos.some((p) => /0,5381/.test(p)), "os passos abrem o NET e o ICMS da nota");
  ok(ids({ preco: 10, pc: comIpi }).includes("baseNota"), "com IPI: também");
  ok(!ids({ preco: 7.219839, pc: { ...semNada, percIcmsEnt: 12 } }).includes("baseNota"), "sem ST e sem IPI: o quadro fica como era");
}

// ── 12. O carrinho e o termo: a mesma base, por unidade comprada ──
{
  const produto = { codProd: 65118, descricao: "CD COLGATE", codFilial: "25", codFornec: 1, fornecedor: "COLGATE", simplesNacional: "N", ncm: NCM, cst: "200", cClassTrib: "200035", ...FIGURA };
  // A última coluna é a base de ANTES, por unidade comprada: custo + IPI − ICMS − PIS − COFINS, com o ST dentro.
  for (const [nome, preco, pc, figura, campos, baseDeAntes] of [
    ["com ST e bonificação", 6.199905, semNada, FIGURA, { qtdComprada: 1000, qtdBonificada: 250 }, 6.199905],
    ["com IPI", 10, comIpi, {}, { qtdComprada: 1000, qtdBonificada: 0 }, 7.9415],
    ["bonificação que gera crédito", 10, comIpi, {}, { qtdComprada: 1000, qtdBonificada: 250, bonifGeraCredito: true }, 7.9415],
  ]) {
    const r = reforma({ preco, pc, figura, campos });
    const item = congelarItem({
      chave: "x", produto, linha: r.linha, percentuais: pc, campos, reforma: r, cenario: { id: "2026", rotulo: "2026" }, compra: { net: 1, stEntrada: 0 },
      numRegiao: 1, nomeRegiao: "MG", situacaoRfb: "ok", agora: new Date("2026-12-28T12:00:00Z"),
    });
    const recebidas = campos.qtdComprada + campos.qtdBonificada;
    const termo = impostosDoTermo([item]);
    perto(termo.cbs, r.resultado.creditoCbs * recebidas, `termo ${nome}: a CBS da nota é o crédito do quadro`, 0.001);
    perto(termo.ibsUf + termo.ibsMun, r.resultado.creditoIbs * recebidas, `termo ${nome}: e o IBS também`, 0.001);
    eq(lerCarrinho(JSON.stringify({ versao: 1, itens: [item], condicoes: {} })).itens.length, 1, `termo ${nome}: o item volta do navegador`);
    eq(lerCarrinho(JSON.stringify({ versao: 1, itens: [{ ...item, baseCreditoUnit: "3" }], condicoes: {} })).itens.length, 0, `termo ${nome}: base que não é número não entra`);
    // B7: o item que já estava no carrinho guarda os números de quando entrou, inclusive a CBS e o IBS do termo.
    const { baseCreditoUnit, ...antigo } = item;
    ok(typeof baseCreditoUnit === "number", `termo ${nome}: o item guarda a base`);
    const t = impostosDoTermo([antigo]);
    perto(t.cbs, baseDeAntes * 0.0036 * 1000, `termo ${nome}: item antigo, a CBS de quando entrou`, 0.001);
    perto(t.ibsUf, baseDeAntes * 0.0004 * 1000, `termo ${nome}: item antigo, o IBS de quando entrou`, 0.001);
    eq([t.icms, t.pis, t.cofins, t.semDecomposicao], [termo.icms, termo.pis, termo.cofins, 0], `termo ${nome}: item antigo, os outros impostos não mudam nem somem`);
    // B1: no item novo, a base é a guardada; o termo não a refaz com o IPI e o frete.
    eq(impostosDoTermo([{ ...item, percIpi: 50, percFreteFob: 50 }]).cbs, termo.cbs, `termo ${nome}: item novo, a base não é refeita`);
  }
}

// ── 13. Uma conta só (B1): ninguém refaz a base fora do calcularReforma ──
{
  const semComentarios = (arquivo) => readFileSync(arquivo, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const carrinho = semComentarios("client-new-kpi/lib/carrinho.ts");
  ok(/baseCreditoUnit/.test(carrinho), "o termo lê a base guardada no item");
  const grade = semComentarios("client-new-kpi/components/simulador-preco/TabelaSimulador.tsx");
  ok(!/o Totalizador da Entrada/.test(grade), "a dica da célula não chama mais o Totalizador de base");
  ok(/baseCredito|custo\?\.base/.test(grade), "a dica da célula usa a base do crédito");
  ok(/baseCredito|custo\.base/.test(semComentarios("client-new-kpi/components/simulador-preco/MemoriaReforma.tsx")), "o Modo auditoria mostra a base do crédito");
}

console.log(falhas === 0 ? `OK: ${conferencias} conferências` : `${falhas} falha(s) em ${conferencias} conferências`);
process.exit(falhas === 0 ? 0 : 1);
