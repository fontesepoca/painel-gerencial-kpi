/**
 * sp116: Sell in, Sell out e Verba total (spec docs/superpowers/specs/2026-12-30-simulador-sell-in-e-sell-out-design.md).
 * Sem banco e sem rede. Números feitos à mão sobre a linha base da sp21 (preço 10, custo NET 7,8056):
 *   1. a soma dos três percentuais e a base obrigatória;
 *   2. a conta do preço: sell in e sell out SEMPRE no NET, a verba na base escolhida;
 *   3. a cascata, com uma linha por parte;
 *   4. os textos do carrinho, do termo e das dicas;
 *   5. a grade, o papel e o navegador.
 * O caminho até o banco e de volta é da sp113; a planilha, da sp115; as posições da grade, das sp31 e sp32.
 *
 *   node --experimental-strip-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs \
 *     docs/rotinas/simulador-preco/validacao/sp116_sell_in_e_sell_out.mjs
 */
import { existsSync, readFileSync } from "node:fs";
import { textoDaVerba } from "@/lib/carrinho.ts";
import { cascataDoPreco } from "@/lib/cascataDoPreco.ts";
import { gravarCampoDaCompra, travaDaCompra } from "@/lib/edicaoDaCompra.ts";
import { impostosDaLinha } from "@/lib/impostosDaLinha.ts";
import { calcularReforma } from "@/lib/precoReforma.ts";
import { chaveRtcDoProduto, reformaDaLinha } from "@/lib/reformaDaLinha.ts";
import { ajusteVazio, calcular, reformaPadrao } from "@/lib/simuladorPreco.ts";

let conferencias = 0;
let falhas = 0;
function eq(obtido, esperado, descricao) {
  conferencias++;
  const [a, b] = [JSON.stringify(obtido), JSON.stringify(esperado)];
  if (a !== b) {
    falhas++;
    console.log(`FALHA  ${descricao}\n       esperado ${b}, veio ${a}`);
  }
}
const ok = (condicao, descricao) => eq(!!condicao, true, descricao);
const perto = (obtido, esperado, descricao) =>
  ok(typeof obtido === "number" && Math.abs(obtido - esperado) < 1e-9, `${descricao} (esperado ${esperado}, veio ${obtido})`);
function fim() {
  console.log(falhas === 0 ? `sp116: ${conferencias} conferências, todas passaram.` : `sp116: ${falhas} de ${conferencias} conferências FALHARAM.`);
  process.exit(falhas === 0 ? 0 : 1);
}
const raiz = new URL("../../../../", import.meta.url);
const ler = (f) => (existsSync(new URL(f, raiz)) ? readFileSync(new URL(f, raiz), "utf8").replace(/\r\n/g, "\n") : "");
const N = "\u00a0";

const lib = await import("@/lib/verbaTotal.ts").catch((e) => ({ erro: e }));
ok(!lib.erro, `lib/verbaTotal.ts existe ${String(lib.erro ?? "").slice(0, 160)}`);
if (lib.erro) fim();
const { baseDaVerbaEmTexto, explicacaoDaVerba, faltaBaseDaVerba, verbaTotalPct } = lib;

// ── 1. A soma e a base obrigatória ──
{
  eq(verbaTotalPct({ verbaPct: 3, sellInPct: 2, sellOutPct: 0 }), 5, "o exemplo do Gabriel: 3 + 2 + 0 = 5");
  eq(verbaTotalPct({ verbaPct: 3, sellInPct: 2, sellOutPct: 1.5 }), 6.5, "os três");
  eq(verbaTotalPct({ verbaPct: 0.1, sellInPct: 0.2 }), 0.3, "decimal exato: 0,1 + 0,2 = 0,3");
  eq([verbaTotalPct({}), verbaTotalPct(undefined)], [0, 0], "nada digitado: zero");
  eq(verbaTotalPct({ verbaPct: 5, verbaFixa: 1 }), 5, "a Verba (R$/un) fica fora: é só porcentagem (S7)");

  eq(faltaBaseDaVerba({ verbaPct: 3 }), true, "verba % sem base: falta");
  eq(faltaBaseDaVerba({ sellOutPct: 1 }), false, "só sell out: a base não é pedida (S4: sempre no NET)");
  eq(faltaBaseDaVerba({ sellInPct: 2 }), false, "só sell in: a base não é pedida (S6)");
  eq(faltaBaseDaVerba({ verbaPct: 3, sellInPct: 2, baseVerba: "GROSS" }), false, "com a base: não falta");
  eq([faltaBaseDaVerba({}), faltaBaseDaVerba(undefined)], [false, false], "nada digitado: não falta");
}

// ── 2. A conta do preço ──
const PC = {
  percIpi: 0, percIcmsEnt: 12, percBaseRedEnt: 0, perPis: 0, perCofins: 0, percFreteFob: 0, percCbs: 0.9, margem: 21.5, percIcmsSaid: 12,
};
const PRODUTO = { ncm: "33051000", cst: "000", cClassTrib: "000001", simplesNacional: "N" };
const t = (aliquota) => ({ aliquota, reducao: 0 });
const ALIQUOTA = {
  ncm: "33051000", cst: "000", cClassTrib: "000001", estado: "CALCULADO", cbs: t(0.9), ibsUf: t(0.1), ibsMun: t(0), fundamento: null, erro: null,
};
const conta = (campos) =>
  calcularReforma({
    linha: calcular(10, PC, 0), percentuais: PC, st: 0, campos: { qtdComprada: 100, ...campos }, simplesNacional: "N", cst: "000",
    aliquota: ALIQUOTA, cenario: { cbs: 11.2, ibsUf: 0.05, ibsMun: 0.05, pisCofinsAtivo: false, fatorIcmsSt: 1 }, creditoSimples: 20,
  });
{
  eq(conta({}).custoNet, 7.8056, "a linha base: custo NET 7,8056");
  const net = conta({ verbaPct: 3, sellInPct: 2, baseVerba: "NET" });
  eq(net.verba, 0.39028, "base NET: 7,8056 × 3% + 7,8056 × 2% = 0,39028");
  eq(net.precoNovo, conta({ verbaPct: 5, baseVerba: "NET" }).precoNovo, "e o preço é o de 5% de verba no NET");
  const gross = conta({ verbaPct: 3, sellInPct: 2, baseVerba: "GROSS" });
  eq(gross.verba, 0.456112, "base GROSS: 10 × 3% + 7,8056 × 2% = 0,456112 (o sell in continua no NET)");
  eq(gross.custoLiquido, 7.349488, "o custo líquido desconta as duas partes");

  const so = conta({ sellInPct: 2 });
  eq([so.verba, so.semPrecoPor], [0.156112, null], "só sell in, sem base: 7,8056 × 2%, com preço");
  eq(conta({ sellInPct: 2, baseVerba: "GROSS" }).verba, 0.156112, "a base escolhida não muda o sell in");

  const soOut = conta({ sellOutPct: 1 });
  eq([soOut.verba, soOut.semPrecoPor], [0.078056, null], "só sell out, sem base: 7,8056 × 1%, com preço");
  for (const baseVerba of ["NET", "GROSS"]) eq(conta({ sellOutPct: 1, baseVerba }).verba, 0.078056, `a base ${baseVerba} não muda o sell out`);
  eq(conta({ sellOutPct: 2 }).precoNovo, so.precoNovo, "2% de sell out dão o mesmo preço de 2% de sell in");
  eq(conta({ verbaPct: 3, sellInPct: 2, sellOutPct: 1, verbaFixa: 0.05, baseVerba: "GROSS" }).verba, 0.584168, "tudo: 10 × 3% + 7,8056 × (2% + 1%) + 0,05");
  eq([conta({ verbaPct: 3, sellOutPct: 1 }).precoNovo, conta({ verbaPct: 3, sellOutPct: 1 }).semPrecoPor], [null, "baseVerba"], "verba % sem base continua sem preço, com ou sem sell out");

  const bonificado = conta({ qtdBonificada: 20, sellInPct: 2 });
  eq([bonificado.custoNet, bonificado.verba], [6.5046666667, 0.1300933333], "com bonificação, o sell in segue o NET já diluído");
  const passa = conta({ verbaPct: 60, sellInPct: 50, baseVerba: "NET" });
  eq([passa.verbaPassaDoCusto, passa.custoLiquido], [true, 0.01], "as partes juntas passam do custo: o aviso e o piso de hoje");
  for (const campos of [{}, { verbaPct: 5, baseVerba: "NET" }, { verbaPct: 5, baseVerba: "GROSS", verbaFixa: 0.1 }, { verbaFixa: 0.5 }, { verbaPct: 5 }]) {
    eq(conta({ ...campos, sellInPct: 0, sellOutPct: 0 }), conta(campos), `zerados, a conta inteira é a de hoje: ${JSON.stringify(campos)}`);
  }
}

// ── 3. A cascata e os impostos da grade ──
const linha = (campos) => {
  const r = reformaDaLinha(
    { produto: PRODUTO, linha: calcular(10, PC, 0), percentuais: PC, st: 0, campos: { qtdComprada: 100, ...campos } },
    { cenario: "2027", mudancas: {}, creditoSimples: 20, icmsSobreCbs: false, porChave: new Map([[chaveRtcDoProduto(PRODUTO), ALIQUOTA]]), carregando: false, disponivel: true },
  );
  if (r.caso !== "calculado") throw new Error(`não calculou: ${r.caso}`);
  return r;
};
{
  const r = linha({ verbaPct: 3, sellInPct: 2, sellOutPct: 1, verbaFixa: 0.05, baseVerba: "GROSS" });
  const linhas = cascataDoPreco(r).linhas;
  const i = linhas.findIndex((l) => l.id === "verba");
  eq(linhas.slice(i - 1, i + 4).map((l) => l.id), ["custoNet", "verba", "sellIn", "sellOut", "custoLiquido"], "uma linha por parte, entre o custo NET e o custo líquido");
  const [verba, sellIn, sellOut] = linhas.slice(i, i + 3);
  eq([verba, sellIn, sellOut].map((l) => l.rotulo), ["Verba (base GROSS)", "Sell in (base NET)", "Sell out (base NET)"], "cada parte diz a base dela");
  eq([verba, sellIn, sellOut].map((l) => l.base), [10, r.resultado.custoNet, r.resultado.custoNet], "e parte do valor dela");
  perto(verba.valor, -0.35, "a verba: 10 × 3% + 0,05");
  perto(sellIn.valor, -r.resultado.custoNet * 0.02, "o sell in: custo NET × 2%");
  perto(sellOut.valor, -r.resultado.custoNet * 0.01, "o sell out: custo NET × 1%");
  perto(verba.valor + sellIn.valor + sellOut.valor, -r.resultado.verba, "as três somam a verba da conta");
  for (const l of [verba, sellIn, sellOut]) ok(l.conta?.includes("=") && l.descricao.length > 0 && l.sinal === "−", `${l.id}: a conta e a descrição no hover`);
  eq(sellIn.taxas.map((x) => [x.op, x.valor, x.unidade, x.tipo, x.etiqueta]), [["×", 2, "%", "comercial", "sell in"]], "a etiqueta da taxa");

  eq(cascataDoPreco(linha({ verbaPct: 5, baseVerba: "NET" })).linhas.filter((l) => /^sell/.test(l.id)), [], "sem sell in e sem sell out: as linhas de hoje");
  const soSellIn = cascataDoPreco(linha({ sellInPct: 2 })).linhas;
  eq(soSellIn.filter((l) => ["verba", "sellIn", "sellOut"].includes(l.id)).map((l) => [l.id, l.rotulo, l.taxas.length]), [["verba", "Verba", 0], ["sellIn", "Sell in (base NET)", 1]], "só sell in: a verba fica zerada");
  const soSellOut = linha({ sellOutPct: 1 });
  eq(cascataDoPreco(soSellOut).linhas.filter((l) => l.id === "sellOut").map((l) => [l.rotulo, l.base, l.valor !== null]), [["Sell out (base NET)", soSellOut.resultado.custoNet, true]], "só sell out, sem base: com valor, no NET");

  eq(impostosDaLinha(r).custo.verba.pct, 6, "Custo › Verba na grade: o % é a Verba total");
  eq(impostosDaLinha(r).custo.verba.valor, r.resultado.verba, "e o R$, o das três partes");
}

// ── 4. Os textos ──
{
  const f = { pct: (n) => `${n.toFixed(2).replace(".", ",")}%`, fixa: (n) => `R$${N}${n.toFixed(4).replace(".", ",")}`, nenhuma: "0,00%" };
  const texto = (v) => textoDaVerba({ verbaPct: 0, verbaFixa: 0, ...v }, f);
  eq(texto({ verbaPct: 3, sellInPct: 2 }), `5,00% (verba${N}3,00% +${N}sell${N}in${N}2,00%)`, "verba e sell in");
  eq(texto({ verbaPct: 3, sellInPct: 2, sellOutPct: 1 }), `6,00% (verba${N}3,00% +${N}sell${N}in${N}2,00% +${N}sell${N}out${N}1,00%)`, "os três");
  eq(texto({ sellInPct: 2, sellOutPct: 1 }), `3,00% (sell${N}in${N}2,00% +${N}sell${N}out${N}1,00%)`, "sem a verba própria");
  eq(texto({ sellInPct: 2 }), `2,00% (sell${N}in)`, "só sell in");
  eq(texto({ sellOutPct: 1 }), `1,00% (sell${N}out)`, "só sell out");
  eq(texto({ verbaPct: 3 }), "3,00%", "só a verba: igual a hoje");
  eq(texto({ verbaPct: 3, sellInPct: 2, verbaFixa: 0.05 }), `5,00% (verba${N}3,00% +${N}sell${N}in${N}2,00%) +${N}R$${N}0,0500`, "com a verba por unidade");
  eq(texto({}), "0,00%", "nenhuma: igual a hoje");
  eq(textoDaVerba({ verbaPct: 5, verbaFixa: 0 }, f), "5,00%", "item de carrinho antigo, sem os campos novos");

  eq(baseDaVerbaEmTexto({ verbaPct: 3, sellInPct: 2, baseVerba: "GROSS" }), "GROSS (sell in: NET)", "a base com o sell in noutra");
  eq(baseDaVerbaEmTexto({ verbaPct: 3, sellOutPct: 1, baseVerba: "GROSS" }), "GROSS (sell out: NET)", "com o sell out noutra");
  eq(baseDaVerbaEmTexto({ verbaPct: 3, sellInPct: 2, sellOutPct: 1, baseVerba: "GROSS" }), "GROSS (sell in/out: NET)", "com os dois noutra");
  eq([baseDaVerbaEmTexto({ sellOutPct: 1, baseVerba: null }), baseDaVerbaEmTexto({ sellInPct: 2, sellOutPct: 1, baseVerba: "GROSS" })], ["NET", "NET"], "sem a verba %: NET, mesmo com o GROSS escolhido");
  eq(baseDaVerbaEmTexto({ verbaPct: 3, sellInPct: 2, baseVerba: "NET" }), "NET", "tudo no NET: uma palavra só");
  eq([baseDaVerbaEmTexto({ sellInPct: 2, baseVerba: null }), baseDaVerbaEmTexto({ sellInPct: 2, baseVerba: "GROSS" })], ["NET", "NET"], "só sell in: NET");
  eq([baseDaVerbaEmTexto({ verbaPct: 3, baseVerba: "GROSS" }), baseDaVerbaEmTexto({ verbaPct: 0, baseVerba: "NET" }), baseDaVerbaEmTexto({ verbaPct: 3, baseVerba: null })], ["GROSS", "—", "—"], "sem as partes novas: igual a hoje");

  eq(explicacaoDaVerba({ verbaPct: 3, sellInPct: 2, sellOutPct: 1, verbaFixa: 0.05, baseVerba: "GROSS" }),
    "Verba: 3,00% sobre o GROSS + sell in 2,00% sobre o NET + sell out 1,00% sobre o NET + R$ 0,0500 por unidade", "a dica diz cada parte e a base dela");
  eq(explicacaoDaVerba({ verbaPct: 5, baseVerba: "NET" }), "Verba: 5,00% sobre o NET", "só a verba: igual a hoje");
  eq([explicacaoDaVerba({ sellInPct: 2 }), explicacaoDaVerba({ sellOutPct: 1 })], ["Verba: sell in 2,00% sobre o NET", "Verba: sell out 1,00% sobre o NET"], "só sell in, só sell out");
  eq([explicacaoDaVerba({}), explicacaoDaVerba(undefined)], [undefined, undefined], "nada: sem dica");
}

// ── 5. A grade, o papel e o navegador ──
{
  const a = gravarCampoDaCompra(gravarCampoDaCompra(undefined, "sellInPct", 2, 815), "verbaPct", 3, 815);
  eq(a.reforma, { sellInPct: 2, verbaPct: 3 }, "cada campo guarda só o que foi digitado nele, em qualquer ordem");
  eq(gravarCampoDaCompra(a, "sellInPct", null, 815).reforma, { verbaPct: 3 }, "apagar o sell in não mexe na verba");
  eq(ajusteVazio({ reforma: { sellInPct: 2 } }), false, "linha só com sell in é simulação");
  eq(reformaPadrao({ sellOutPct: 1 }), false, "só com sell out também");
  eq(reformaPadrao({ sellInPct: 0, sellOutPct: 0 }), true, "zerados: não é");
  const ajustes = { B: { reforma: { qtdComprada: 50, familia: 815, sellInPct: 2 } } };
  eq([travaDaCompra("sellInPct", "B", ajustes, { 815: { verba: 300 } }), travaDaCompra("sellOutPct", "B", ajustes, { 815: { verba: 300 } })], [null, null],
    "a verba total da negociação (R$) nunca trava os percentuais");

  const grade = ler("client-new-kpi/components/simulador-preco/TabelaSimulador.tsx");
  ok(grade.includes('(["qtdBonificada", "verbaPct", "sellInPct", "sellOutPct", "verbaTotalPct", "baseVerba", "verbaFixa"] as const)'), "a ordem das células na grade");
  ok(grade.includes("falta={faltaBaseDaVerba(ajuste?.reforma)}"), "a base fica vermelha pela regra única");
  const quadro = ler("client-new-kpi/components/simulador-preco/QuadroSimulacao.tsx");
  ok(quadro.includes("faltaBaseDaVerba("), "o quadro usa a mesma regra");
  // Nenhuma explicação diz que o sell out segue a base escolhida (Gabriel, 30/12/2026: sempre pelo NET).
  const telas = ["components/simulador-preco/TabelaSimulador.tsx", "components/simulador-preco/QuadroSimulacao.tsx", "components/simulador-preco/MemoriaReforma.tsx", "lib/impostosDaLinha.ts", "lib/gabaritoDoRelatorio.ts", "lib/cascataDoPreco.ts"];
  for (const f of telas) ok(!/sell out[^,."`]{0,40}(sobre a base|Base da verba|base escolhida|sem base)|sellOutPct[^\n]{0,60}baseVerba !== undefined/i.test(ler(`client-new-kpi/${f}`)), `${f}: não liga o sell out à base escolhida`);
  ok(ler("client-new-kpi/components/simulador-preco/MemoriaReforma.tsx").includes('"− Sell out (AC, NET)"'), "a memória diz que o sell out é no NET");
  ok(ler("client-new-kpi/lib/relatorioPreCompra.ts").includes("pct: positivo(verbaTotalPct(campos))"), "o papel da grade mostra a Verba total (S10)");
  for (const f of ["components/simulador-preco/Carrinho.tsx", "lib/termoDeNegociacao.ts"]) ok(ler(`client-new-kpi/${f}`).includes("baseDaVerbaEmTexto(i)"), `${f}: a coluna da base`);
}

fim();
