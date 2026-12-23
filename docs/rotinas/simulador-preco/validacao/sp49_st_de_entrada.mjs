/**
 * sp49: o custo digitado é NET sem ST, e o ST de entrada sai da conta da 9815 com o IVA e as
 * alíquotas da ÚLTIMA ENTRADA (PCEST da filial; gestor, 10/12/2026). Spec
 * docs/superpowers/specs/2026-12-10-simulador-custo-net-e-st-entrada-design.md.
 *
 *   ST entrada (custo C do SQL, já com ST) = C × (1 + IVA) × int − C × ext;   NET = C − ST
 *   ST entrada (NET N digitado)            = (N + IPI) × (1 + IVA) × int − N × ext;   custo = N + ST
 *
 * Prova do gestor: 65120, filial 25 — 4,420719 × 27,68% = 1,223655. Sem banco e sem rede:
 *
 *   node --experimental-strip-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs \
 *     docs/rotinas/simulador-preco/validacao/sp49_st_de_entrada.mjs
 */
import { readFileSync } from "node:fs";
import { compraDaLinha, percentualStEntrada, stEntradaDoCusto, stEntradaDoNet, textoDoNet } from "@/lib/stEntrada.ts";
import { COLUNAS_DA_GRADE } from "@/lib/colunasDaGrade.ts";
import { calcular, linhaCalculada, linhaSimulada, precoEfetivo } from "@/lib/simuladorPreco.ts";
import { lerCarrinho, totaisDoTermo } from "@/lib/carrinho.ts";

let conferencias = 0;
let falhas = 0;
function eq(obtido, esperado, descricao) {
  conferencias++;
  const a = JSON.stringify(obtido);
  const b = JSON.stringify(esperado);
  if (a !== b) {
    falhas++;
    console.log(`FALHA  ${descricao}\n       esperado ${b}, veio ${a}`);
  }
}

// ── A conta ──
const f = { percIva: 58.72, percAliqInt: 25, percAliqExt: 12 }; // 65120 F25, PCEST (sp48 bloco 8)
const semSt = { percIva: null, percAliqInt: null, percAliqExt: null };
eq(stEntradaDoCusto(4.420719, f), 1.223655, "65120 F25 não editado: o ST do gestor (4,420719 × 27,68%)");
eq(stEntradaDoNet(10, 10, f), 3.1648, "digitado: (N + IPI) × (1+IVA) × int − N × ext");
eq(stEntradaDoNet(10, null, f), 2.768, "digitado sem IPI: N × 27,68%");
eq(stEntradaDoCusto(100, semSt), 0, "sem ST no PCEST: zero, sem NaN");
eq(stEntradaDoNet(100, 10, semSt), 0, "sem ST no PCEST, digitado: zero");

// ── A linha ──
const p65120 = {
  codProd: 65120, codFilial: "25", vlUltPCompra: 4.420719, vlSt: 0,
  percIpi: 0, percIcmsEnt: 0, percBaseRedEnt: 0, perPisEnt: 0, perCofinsEnt: 0,
  percFreteFobEnt: 0, percCbs: 0, margem: 0, percIcmsSaid: 0, ...f,
};
eq(compraDaLinha(p65120, undefined), { custo: 4.420719, net: 3.197064, stEntrada: 1.223655, netDigitado: false },
  "não editado: custo de hoje (com ST); NET = custo − ST");
eq(compraDaLinha({ ...p65120, percIpi: 10 }, { preco: "10", precoNet: true }),
  { custo: 13.1648, net: 10, stEntrada: 3.1648, netDigitado: true }, "digitado NET");
eq(compraDaLinha(p65120, { preco: "25" }).custo, 25, "simulação salva antes (sem precoNet): o digitado é custo com ST");
eq(compraDaLinha(p65120, { preco: "25" }).netDigitado, false, "simulação salva antes: não é NET digitado");
eq(compraDaLinha(p65120, { preco: "10", precoNet: true, percentuais: { percIpi: 10 } }).stEntrada, 3.1648,
  "IPI trocado no quadro entra na conta");
eq(compraDaLinha(p65120, { preco: "", precoNet: true }), compraDaLinha(p65120, undefined), "campo vazio volta ao SQL");
eq(compraDaLinha({ ...p65120, percIpi: 10 }, { preco: "3,197064", precoNet: true }), compraDaLinha({ ...p65120, percIpi: 10 }, undefined),
  "o mesmo NET do SQL é a linha do SQL (com IPI, NET + ST do NET não daria o custo)");
eq(compraDaLinha(p65120, { preco: "abc", precoNet: true }).custo, 4.420719, "digitação inválida volta ao SQL");
eq(compraDaLinha({ ...p65120, percIva: null, percAliqInt: null, percAliqExt: null, vlUltPCompra: null }, undefined),
  { custo: 0, net: 0, stEntrada: 0, netDigitado: false }, "produto novo / sem custo: tudo zero, sem NaN");

// ── O preço que entra na conta do preço de venda ──
eq(precoEfetivo(p65120, undefined), 4.420719, "não editado: o mesmo custo de hoje");
eq(precoEfetivo(p65120, { preco: "10", precoNet: true }), 12.768, "NET digitado: NET + ST entrada (10 + 2,768)");
eq(precoEfetivo(p65120, { preco: "25" }), 25, "simulação salva antes: o digitado, como antes");

// ── Linha simulada ──
eq(linhaSimulada(p65120, { preco: "3,197064", precoNet: true }), false, "digitar o mesmo NET não simula");
eq(linhaSimulada(p65120, { preco: "2", precoNet: true }), true, "NET diferente simula");
eq(linhaSimulada(p65120, { preco: "", precoNet: true }), false, "campo vazio não simula");
eq(linhaSimulada(p65120, { preco: "4,420719" }), false, "salva antes: o mesmo custo não simula, como antes");

// ── Carrinho e termo (Tarefa 4): os dois STs, detalhados ──
// Item congelado como a tela mostra (o mesmo esqueleto do sp34). `vlSt` é o ST de SAÍDA; o de
// entrada é `vlStEntrada`, opcional como o `icmsUnit`: item de antes desta etapa não o tem.
const itemBase = {
  chave: "25|1|65120", codProd: 65120, descricao: "PRODUTO 65120", codFilial: "25", numRegiao: 1,
  nomeRegiao: "MINAS GERAIS", codFornec: 1, fornecedor: "FORNECEDOR", regimeSimples: false,
  cenario: { id: "2026", rotulo: "Reforma – 2026" }, adicionadoEm: "2026-12-10T10:00:00.000Z",
  qtdComprada: 0, qtdBonificada: 0, bonifGeraCredito: false, custoCompra: 4.420719, percFreteFob: 0,
  verbaPct: 0, baseVerba: null, verbaFixa: 0, verbaUnit: 0, ncm: "33061000", cst: "200", cClassTrib: "200035",
  situacaoRfb: "", percIpi: 0, vlIpi: 0, percIcmsEnt: 0, percBaseRedEnt: 0, vlSt: 0, perPis: 0, perCofins: 0,
  efetivaCbs: 0, efetivaIbsUf: 0, efetivaIbsMun: 0, custoNet: 0, creditoUnit: 0,
};
const itemNovo = { ...itemBase, qtdComprada: 50, vlSt: 0.5, custoSemSt: 3.197064, vlStEntrada: 1.223655, percIva: 58.72, percAliqInt: 25, percAliqExt: 12 };
eq(totaisDoTermo([itemNovo]).totalStEntrada, 61.18275, "50 × 1,223655");
eq(totaisDoTermo([itemNovo]).totalSt, 25, "o ST de saída continua no totalSt: 50 × 0,5");
eq(totaisDoTermo([itemNovo]).totalNfe, totaisDoTermo([{ ...itemNovo, vlStEntrada: 0 }]).totalNfe, "o total da NF-e não muda");
const antigo = { ...itemBase, qtdComprada: 50 };
const lido = lerCarrinho(JSON.stringify({ versao: 1, itens: [antigo], condicoes: {} }));
eq(lido.itens.length, 1, "item antigo (sem os campos novos) continua no carrinho");
eq(totaisDoTermo(lido.itens).totalStEntrada, 0, "item antigo soma 0 de ST entrada");
eq(lerCarrinho(JSON.stringify({ versao: 1, itens: [itemNovo], condicoes: {} })).itens, [itemNovo], "ida e volta com os campos novos");
eq(lerCarrinho(JSON.stringify({ versao: 1, itens: [{ ...itemNovo, vlStEntrada: "x" }], condicoes: {} })).itens.length, 0,
  "ST entrada que não é número: o item sai, como os outros campos tortos");

// ── Revisão final (10/12/2026) ──
// C1: o IPI que está sendo digitado no quadro ("6,", "-") é NaN; a conta usa o do SQL, sem quebrar.
eq(compraDaLinha(p65120, { preco: "10", precoNet: true, percentuais: { percIpi: Number.NaN } }).stEntrada, 2.768,
  "IPI inválido no quadro: o ST usa o IPI do SQL, sem exceção");
// I1: o campo NET da grade numa simulação salva antes (o digitado era custo com ST) mostra o NET.
eq(textoDoNet(p65120, { preco: "25" }), "18,08", "salva antes: o campo mostra o NET (25 − 25 × 27,68%)");
eq(textoDoNet(p65120, { preco: "10", precoNet: true }), "10", "NET digitado: como foi digitado");
eq(textoDoNet(p65120, { preco: "1,2,3", precoNet: true }), "1,2,3", "NET inválido: o texto fica, para a tela avisar");
eq(textoDoNet(p65120, undefined), "", "sem digitado: vazio (o placeholder mostra o NET do SQL)");
// C2: a linha "Total · N filiais" tem as mesmas células que o cabeçalho (47 = 46 colunas + a do produto).
{
  const fonte = readFileSync(new URL("../../../../client-new-kpi/components/simulador-preco/TabelaSimulador.tsx", import.meta.url), "utf8");
  const ini = fonte.indexOf('<tr className="linha-de-total');
  const trecho = fonte.slice(ini, fonte.indexOf("</tr>", ini));
  // 1 = a do produto; o Array.from da Identificação conta pelo length dele, e sai do resto da contagem.
  const doArray = Number(trecho.match(/Array\.from\(\{ length: (\d+) \}/)?.[1] ?? 0);
  const bloco = trecho.replace(/\{Array\.from\([^\n]*/, "");
  // Os <td> escritos direto (o G. Mês e as duas coberturas, 17/12/2026) também contam; o primeiro <td>
  // do trecho é a célula do produto, já contada no "1".
  const diretas = (bloco.match(/<td\b/g) ?? []).length - 1;
  const celulas = 1 + doArray + diretas + (bloco.match(/\{soma\(/g) ?? []).length + (bloco.match(/\{vazia\(/g) ?? []).length +
    [...bloco.matchAll(/\{vazias\((\d+)/g)].reduce((s, m) => s + Number(m[1]), 0);
  eq(celulas, COLUNAS_DA_GRADE.length + 1, "linha de total: uma célula por coluna da grade");
}

// ── O % do ST de entrada (Gabriel, 10/12/2026: "o comprador tem que saber de tudo") ──
eq(percentualStEntrada(f), 27.68, "65120 F25: (1 + 58,72%) × 25% − 12% = 27,68%");
eq(percentualStEntrada(semSt), 0, "sem ST no PCEST: 0%");
eq(percentualStEntrada({ percIva: 51.19, percAliqInt: 18, percAliqExt: 12 }), 15.2142, "IVA 51,19 · 18 · 12 = 15,2142%");

// ── D19 (spec 2026-12-11): o IPI do NET digitado é sobre o NET ──
// 64951 F7, pré-pedido 44608 (sp50 bloco 6): NET 18 digitado, IPI 5% → VLIPI 0,9 (sobre o NET, não NET + ST).
{
  const PC_SEM_NADA = { percIpi: 0, percIcmsEnt: 0, percBaseRedEnt: 0, perPis: 0, perCofins: 0, percFreteFob: 0 };
  eq(calcular(18 + 2.9835, { ...PC_SEM_NADA, percIpi: 5 }, 0, 18).vlIpi, 0.9, "D19: IPI do NET digitado = NET × 5%");
  eq(calcular(10, { ...PC_SEM_NADA, percIpi: 5 }, 0).vlIpi, 0.5, "sem baseIpi: sobre o preço, como antes");
  const p = { ...p65120, percIpi: 5 };
  eq(linhaCalculada(p, { preco: "3", precoNet: true }).vlIpi, 0.15, "linha com NET 3 digitado: IPI sobre o NET");
  eq(linhaCalculada(p, undefined).vlIpi, 0.221036, "linha não editada: IPI sobre o custo com ST (4,420719 × 5%), como a 9815");
  eq(linhaCalculada(p, { preco: "3,197064", precoNet: true }).vlIpi, 0.221036, "o mesmo NET do SQL: caminho do SQL");
}

// Gabriel, 18/12/2026: o título diz de onde vem o ST do custo, o da última entrada.
{
  const tabela = readFileSync(new URL("../../../../client-new-kpi/components/simulador-preco/TabelaSimulador.tsx", import.meta.url), "utf8");
  eq(/Custo de compra\s*<span[^>]*>com ST ult\. ent\.<\/span>/.test(tabela), true, "o título da coluna diz: Custo de compra com ST ult. ent.");
  // Gabriel, 23/12/2026: a dica da ST de saída (grupo Preço) dizia o % do cadastro (PERCST), que contradizia
  // o % da coluna ST entrada. Agora os dois saem da mesma conta.
  eq(/p\.percSt\b/.test(tabela), false, "a grade não mostra mais o PERCST do cadastro");
  eq(/: percentualStEntrada\(p\) !== 0\s*\? `ST de saída, da tabela de preço\. O ST de entrada é outro: \$\{formatarPercentualLivre\(percentualStEntrada\(p\)\)\}%/.test(tabela), true,
    "a dica da ST de saída usa o % da coluna ST entrada");
}

console.log(`${conferencias - falhas}/${conferencias} conferências${falhas ? ` — ${falhas} FALHA(S)` : " OK"}`);
if (falhas) process.exit(1);
