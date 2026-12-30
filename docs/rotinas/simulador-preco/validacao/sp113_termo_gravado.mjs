/**
 * sp113: o termo gravado com o pré-pedido, no front e no SQL (spec docs/superpowers/specs/
 * 2026-12-29-simulador-alterar-com-as-escolhas-e-termo-gravado-design.md, etapa B). Sem banco e sem rede. A parte da
 * API (recusas, JSON, rota de impressão) é a sp113_termo_gravado_na_api.cs.
 *
 *   node --experimental-strip-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs \
 *     docs/rotinas/simulador-preco/validacao/sp113_termo_gravado.mjs
 */
import { existsSync, readFileSync } from "node:fs";
import { alteracaoMudou } from "@/lib/alteracaoDoPrePedido.ts";
import { adicionarItens, CARRINHO_VAZIO, chaveDoTermo, lerCarrinho } from "@/lib/carrinho.ts";
import { itemParaOCarrinho, pedidoDaLinha } from "@/lib/carrinhoDaTela.ts";
import { cenariosDaAlteracao, cenariosDoTermo, mudarNaAlteracao } from "@/lib/cenariosDaAlteracao.ts";
import { montarDaConsulta, regiaoParaConsultar } from "@/lib/montagemDaAlteracao.ts";
import { pedidoDeGravacao } from "@/lib/prePedido.ts";
import { chaveDaLinha } from "@/lib/filtroSimulador.ts";
import { chaveRtc } from "@/lib/simuladorPreco.ts";
import { faixaDoTermo, montarTermos, montarTermosGravados } from "@/lib/termoDeNegociacao.ts";
import { termosDoPedido } from "@/lib/termoGravado.ts";

let conferencias = 0;
let falhas = 0;
/** JSON com as chaves em ordem: a ordem dos campos não é conferida. */
const texto = (v) =>
  JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
function eq(obtido, esperado, descricao) {
  conferencias++;
  if (texto(obtido) !== texto(esperado)) {
    falhas++;
    console.log(`FALHA  ${descricao}\n       esperado ${texto(esperado)}\n       veio     ${texto(obtido)}`);
  }
}
const ok = (cond, descricao) => eq(!!cond, true, descricao);
const ler = (f) => (existsSync(f) ? readFileSync(f, "utf8").replace(/\r\n/g, "\n") : "");
const AGORA = new Date(2026, 11, 30, 10, 32);
const NCM = "33061000";

// ── Um banco de mentira: dois produtos em duas filiais, com ST (o 65118) e com IPI (o 65120) ──
const produto = (codProd, codFilial, x = {}) => ({
  codProd, codFilial, descricao: `P${codProd}`, codFornec: 234, codFornecPrinc: 234, fornecedor: "COLGATE", simplesNacional: "N",
  ncm: NCM, cst: "200", cClassTrib: "200035", percIva: 58.72, percAliqInt: 25, percAliqExt: 12, vlUltPCompra: 6.199905, vlSt: 0,
  percIpi: 0, percIcmsEnt: 12, percBaseRedEnt: 0, perPisEnt: 1.65, perCofinsEnt: 7.6, percFreteFobEnt: 0, percCbs: 0.9, margem: 17,
  percIcmsSaid: 18, prFinal: 9, qtUnitCx: 1, ...x,
});
const PRODUTOS = [produto(65118, "7"), produto(65120, "7", { percIpi: 5 }), produto(65118, "27", { vlUltPCompra: 6.5 })];
const REGIOES = [{ codFilial: "7", numRegiao: 1 }, { codFilial: "27", numRegiao: 27 }];
const VINCULOS = [
  { codFilial: "7", numRegiao: 1, nomeRegiao: "MINAS GERAIS", ativa: true },
  { codFilial: "27", numRegiao: 27, nomeRegiao: "BAHIA", ativa: true },
  { codFilial: "99", numRegiao: 5, nomeRegiao: "GOIAS", ativa: true },
];
const t = (nominal) => ({ aliquota: nominal, reducao: 60 });
const ALIQUOTA = { ncm: NCM, cst: "200", cClassTrib: "200035", estado: "CALCULADO", cbs: t(0.9), ibsUf: t(0.1), ibsMun: t(0), fundamento: null, erro: null };
const RTC = { porChave: new Map([[chaveRtc(NCM, "200", "200035"), ALIQUOTA]]), carregando: false, disponivel: true };
const ALIQUOTAS = { 7: RTC, 27: RTC };
/** O comprador, com os Parâmetros DELE: a alteração não pode usá-los no lugar dos gravados, nem mudá-los. */
const COMPRADOR = { mudancas: { 2027: { cbs: 9 }, creditoSimples: 33 } };
const PARAMETROS = { cbs: 10.5, ibsUf: 0.05, ibsMun: 0.05, pisCofinsAtivo: false, fatorIcmsSt: 1 };

/** O item como a grade o põe no carrinho. */
function doCarrinho({ codProd, codFilial, ajuste, cenario = "2026", parametros = {}, creditoSimples = 20, icms = false, numRegiao }) {
  const p = PRODUTOS.find((x) => x.codProd === codProd && x.codFilial === codFilial);
  const regiao = numRegiao ?? REGIOES.find((r) => r.codFilial === codFilial).numRegiao;
  const contexto = { cenario, mudancas: { [cenario]: parametros }, creditoSimples, icmsSobreCbs: icms, ...RTC };
  const pedido = pedidoDaLinha({ chave: `${codFilial}|${regiao}@${chaveDaLinha(p)}`, produto: p, ajuste, campos: ajuste.reforma, contexto });
  const rotulo = { 2026: "2026 Oficial RFB", 2027: "2027 Ref. TCU" }[cenario];
  return itemParaOCarrinho({
    ...pedido, cenario: { id: cenario, rotulo }, numRegiao: regiao, nomeRegiao: VINCULOS.find((v) => v.numRegiao === regiao).nomeRegiao, agora: AGORA,
  }).item;
}
const AJUSTE_65118 = {
  preco: "4,4", precoNet: true, percentuais: { percIcmsEnt: 7, margem: 15, percCbs: 1 }, st: 0.5,
  reforma: { qtdComprada: 1000, qtdBonificada: 250.5, bonifGeraCredito: true, verbaPct: 5, sellInPct: 2, sellOutPct: 1, baseVerba: "GROSS", verbaFixa: 0.1, familia: 234 },
};
const A = doCarrinho({ codProd: 65118, codFilial: "7", ajuste: AJUSTE_65118, cenario: "2027", parametros: PARAMETROS, creditoSimples: 15, icms: true });
const B = doCarrinho({ codProd: 65120, codFilial: "7", ajuste: { reforma: { qtdComprada: 24 } } });
const C = doCarrinho({ codProd: 65118, codFilial: "27", ajuste: { reforma: { qtdComprada: 10, verbaFixa: 0.2 } }, cenario: "2027", parametros: PARAMETROS, creditoSimples: 15, icms: true });
const CONDICOES = { representante: "MARIA", prazo: "28/35/42 dias", freteEntrega: "CIF", validadeInicio: "2026-12-30", validadeFim: "2026-12-31" };
const CARRINHO = { ...adicionarItens(CARRINHO_VAZIO, [A, B, C]).carrinho, condicoes: { [chaveDoTermo(A)]: CONDICOES } };

// ── 1. O carrinho guarda o que foi digitado, e só isso (T2) ──
{
  eq(A.escolhas, { percentuais: { percIcmsEnt: 7, margem: 15 }, stSaida: 0.5 }, "as escolhas: os percentuais trocados (o CBS % não é escolha) e o ST de saída");
  eq(B.escolhas, {}, "sem nada trocado: escolhas vazias, e não ausentes");
  eq([A.cenario.parametros, A.cenario.creditoSimples], [PARAMETROS, 15], "o cenário com os parâmetros usados");
  eq([B.cenario.parametros, B.cenario.creditoSimples], [undefined, 20], "2026: sem parâmetros (vêm da calculadora)");
  const volta = (itens) => lerCarrinho(JSON.stringify({ versao: 1, itens, condicoes: {} })).itens;
  eq(volta([A, B, C]), [A, B, C], "o item volta do navegador inteiro");
  const { escolhas: _e, ...velho } = A;
  eq(volta([{ ...velho, cenario: { id: "2027", rotulo: "x" } }]).length, 1, "item de antes, sem os campos novos: vale");
  const { sellInPct: _i, sellOutPct: _o, ...semPartes } = A;
  eq([A.sellInPct, A.sellOutPct, volta([semPartes]).length, termosDoPedido([semPartes], {}, AGORA)[0].itens[0].sellInPct], [2, 1, 1, 0], "item de antes do sell in e do sell out: vale, e grava zero");
  for (const [nome, ruim] of [
    ["escolhas que não são objeto", { ...A, escolhas: "x" }],
    ["percentual que não é número", { ...A, escolhas: { percentuais: { margem: "15" } } }],
    ["ST que não é número", { ...A, escolhas: { stSaida: null } }],
    ["sell in que não é número", { ...A, sellInPct: "2" }],
    ["parâmetros incompletos", { ...A, cenario: { ...A.cenario, parametros: { cbs: 1 } } }],
  ]) eq(volta([ruim]).length, 0, `${nome}: o item não entra`);
}

// ── 2. O pedido de gravação leva os termos ──
const enviados = termosDoPedido(CARRINHO.itens, CARRINHO.condicoes, AGORA);
{
  eq(enviados.map((x) => [x.codFilial, x.cenario.id, x.itens.map((i) => i.codProd)]),
    [["7", "2026", [65120]], ["7", "2027", [65118]], ["27", "2027", [65118]]], "um termo por filial, região e cenário, na ordem do termo impresso");
  const [semCond, doA, doC] = enviados;
  eq(doA.condicoes, CONDICOES, "as condições escritas no carrinho");
  eq([semCond.condicoes.validadeInicio, semCond.condicoes.validadeFim], ["2026-12-30", "2026-12-31"], "termo sem condições: as que o papel mostraria hoje");
  eq(doA.cenario, { id: "2027", rotulo: "2027 Ref. TCU", icmsSobreCbs: true, parametros: PARAMETROS, creditoSimples: 15 }, "o cenário do termo");
  eq(doA.regiao, { numero: 1, nome: "MINAS GERAIS" }, "a região do termo");
  eq(doA.itens[0].escolhas, { netDigitado: true, percentuais: { percIcmsEnt: 7, margem: 15 }, stSaida: 0.5 }, "as escolhas do item");
  eq(semCond.itens[0].escolhas, { netDigitado: false, percentuais: null, stSaida: null }, "sem escolhas: o NET não é digitado");
  ok(!("parametros" in doC.itens[0]), "item com os parâmetros do termo: não os repete");

  const { escolhas: _e, ...velho } = B;
  eq(termosDoPedido([velho], {}, AGORA)[0].itens[0].escolhas, null, "item de antes: escolhas nulas (não dá para saber)");

  const outro = { ...PARAMETROS, cbs: 12 };
  const C2 = { ...A, chave: "x", codProd: 9, cenario: { ...A.cenario, parametros: outro } };
  const doisParametros = termosDoPedido([A, C2], {}, AGORA)[0].itens;
  eq([doisParametros[0].parametros, doisParametros[1].parametros], [undefined, outro], "item calculado com outros parâmetros: leva os dele");

  const pedido = pedidoDeGravacao("Epoca", CARRINHO.itens, 234, [], ["", "", ""], enviados);
  eq(pedido.termos, enviados, "pedidoDeGravacao manda os termos");
}

// ── 3. O que a tela manda é o que a API espera: os nomes dos campos dos DTOs ──
{
  const dtos = ler("api-new-kpi/Application/Features/SimuladorPreco/Dtos/TermoGravadoDtos.cs");
  const camel = (s) => s[0].toLowerCase() + s.slice(1);
  const propriedades = (nome) => {
    const corpo = dtos.match(new RegExp(`record ${nome}\\b[^{;]*\\{([\\s\\S]*?)\\n\\}`))?.[1] ?? "";
    return [...corpo.matchAll(/public [\w<>?]+ (\w+) \{ get; init; \}/g)].map((m) => camel(m[1]));
  };
  const parametros = (nome) => [...(dtos.match(new RegExp(`record ${nome}\\(([\\s\\S]*?)\\);`))?.[1] ?? "").matchAll(/(\w+)\s*(?=,|$)/g)].map((m) => camel(m[1]));
  const base = propriedades("ItemDoTermoDto");
  ok(base.length > 30, "leu os campos do ItemDoTermoDto");
  const item = enviados[1].itens[0];
  const { escolhas, ...papel } = item;
  eq(Object.keys(papel).sort(), [...base].sort(), "o item manda exatamente os campos do ItemDoTermoDto");
  eq(Object.keys(enviados[1]).sort(), parametros("TermoDoPedidoDto").sort(), "o termo: os campos do TermoDoPedidoDto");
  eq(Object.keys(enviados[1].cenario).sort(), parametros("CenarioDoTermoDto").sort(), "o cenário: os campos do DTO");
  eq(Object.keys(enviados[1].cenario.parametros).sort(), parametros("ParametrosDoCenarioDto").sort(), "os parâmetros: os campos do DTO");
  eq(Object.keys(enviados[1].condicoes).sort(), parametros("CondicoesDoTermoDto").sort(), "as condições: os campos do DTO");
  eq(Object.keys(escolhas).sort(), parametros("EscolhasDoItemDto").sort(), "as escolhas: os campos do DTO");
  const trocaveis = propriedades("PercentuaisTrocadosDto");
  eq([trocaveis.length, trocaveis.includes("percCbs")], [8, false], "os percentuais trocáveis: os 8, sem o CBS %");
}

// ── 4. Ida e volta: gravar e abrir em Alterar devolve o mesmo carrinho (T1) ──
/** O que a API devolve: os itens com os 6 e 4 decimais da tabela, e os termos do JSON. */
const doBanco = (itens, termos) => ({
  codPrePedido: 44272, posicao: "L", codFornec: 234, fornecedor: "COLGATE", codPlPag: 156, obs: ["", "", ""], impedimentosDeAlterar: [], prazos: [],
  itens: itens.map((i) => ({
    codFilial: i.codFilial, codProd: i.codProd, descricao: i.descricao, qtPedida: i.qtdComprada, prCompra: i.custoCompra + i.vlIpi, prFinal: i.custoCompra + i.vlIpi,
    prNet: i.custoSemSt, vlSt: Number(i.vlStEntrada.toFixed(4)), vlIpi: Number(i.vlIpi.toFixed(4)), percIva: i.percIva, percAliqInt: i.percAliqInt, percAliqExt: i.percAliqExt,
  })),
  termos: JSON.parse(JSON.stringify(termos)),
});
const montar = (prePedido, x = {}) =>
  montarDaConsulta({ prePedido, produtos: PRODUTOS, regioes: REGIOES, aliquotas: ALIQUOTAS, comprador: COMPRADOR, vinculos: VINCULOS, agora: AGORA, ...x });
const porChave = (itens) => Object.fromEntries(itens.map((i) => [i.chave, i]));
{
  const m = montar(doBanco(CARRINHO.itens, enviados));
  eq(porChave(m.carrinho.itens), porChave(CARRINHO.itens), "os três itens voltam iguais, campo a campo");
  eq(m.carrinho.condicoes[chaveDoTermo(A)], CONDICOES, "as condições do termo voltam");
  eq(m.ajustes["7|1"]["65118|-"], { ...AJUSTE_65118, percentuais: { percIcmsEnt: 7, margem: 15 } }, "a grade volta com tudo o que foi digitado, já dividido (T9)");
  eq(m.ajustes["7|1"]["65120|-"], { reforma: { qtdComprada: 24, familia: 234 } }, "o que não foi digitado não vira edição (T2)");
  eq([m.semNegociacao, m.regioesTrocadas, m.precos.map((x) => [x.codProd, x.codFilial, x.ficou])], [false, [], [[65118, "7", "gravado"]]], "com registro: sem o aviso, e o preço digitado é dito");
  eq(m.cenarios.cenario, "2026", "a tela abre no cenário do primeiro termo");
  const antes = enviados.map((x) => ({ ...x, itens: x.itens.map((i) => ({ ...i, sellInPct: 0, sellOutPct: 0 })) }));
  const { sellInPct: _i, sellOutPct: _o, ...reformaAntes } = AJUSTE_65118.reforma;
  eq(montar(doBanco(CARRINHO.itens, antes)).ajustes["7|1"]["65118|-"].reforma, reformaAntes, "pré-pedido gravado antes do sell in: a verba volta inteira, e os campos novos, vazios");

  const soQtd = { ...doBanco(CARRINHO.itens, enviados) };
  soQtd.itens = soQtd.itens.map((i) => (i.codProd === 65118 && i.codFilial === "7" ? { ...i, qtPedida: 1200 } : i));
  const q = montar(soQtd).carrinho.itens.find((i) => i.codProd === 65118 && i.codFilial === "7");
  eq([q.qtdComprada, q.qtdBonificada, q.custoSemSt, q.netDigitado], [1200, 250.5, 4.4, true], "a quantidade é sempre a do pré-pedido");
}

// ── 5. O preço pelo registro, e não pela dedução ──
{
  // O sistema mudou de 6,199905 para 7,5 desde a gravação.
  const mudou = PRODUTOS.map((p) => (p.codFilial === "7" ? { ...p, vlUltPCompra: 7.5 } : p));
  const pp = doBanco(CARRINHO.itens, enviados);
  const m = montar(pp, { produtos: mudou });
  eq(m.precos.map((x) => [x.codProd, x.ficou]), [[65118, "gravado"], [65120, "hoje"]], "digitado volta; o do sistema é o de hoje, com aviso (T2, T3)");
  // Produto sem ST: a dedução sozinha diria "digitado"; o registro diz que não foi.
  const semSt = (ps) => ps.map((p) => ({ ...p, percIva: 0, percAliqInt: 0, percAliqExt: 0 }));
  const itemSemSt = { ...pp.itens[1], vlSt: 0, percIva: 0, percAliqInt: 0, percAliqExt: 0 };
  const termoSemSt = { ...enviados[0], itens: [{ ...enviados[0].itens[0], custoSemSt: itemSemSt.prNet }] };
  const umItem = { ...pp, itens: [itemSemSt], termos: [termoSemSt] };
  eq(montar(umItem, { produtos: semSt(mudou) }).precos.map((x) => x.ficou), ["hoje"], "sem ST: vale o registro");
  eq(montar({ ...umItem, termos: [] }, { produtos: semSt(mudou) }).precos.map((x) => x.ficou), ["gravado"], "sem registro: a dedução da etapa A (T4)");
  // A 9815 mudou o preço do pré-pedido depois: o registro não fala mais deste preço.
  const naNoveMil = { ...umItem, itens: [{ ...itemSemSt, prNet: 3.2 }] };
  const r = montar(naNoveMil, { produtos: semSt(mudou) });
  eq([r.precos[0].ficou, r.carrinho.itens[0].custoSemSt], ["gravado", 3.2], "preço mudado na 9815: volta o do pré-pedido, pela dedução");
}

// ── 6. O cenário e os parâmetros da alteração (T10) ──
{
  const m = montar(doBanco([A], [enviados[1]]));
  const antes = JSON.stringify(COMPRADOR);
  const c = cenariosDaAlteracao(COMPRADOR.mudancas, m.cenarios);
  eq([c.cenario, c.mudancas[2027], c.creditoSimples], ["2027", { cbs: 10.5 }, 15], "a tela abre com os parâmetros gravados, e não com os do comprador");
  eq(c.icmsSobreCbs, true, "a flag da lei como estava");
  let x = mudarNaAlteracao.alterar(COMPRADOR.mudancas, m.cenarios, "2027", { cbs: 11.2 });
  eq(cenariosDaAlteracao(COMPRADOR.mudancas, x).mudancas, { creditoSimples: 15 }, "de volta ao padrão: nem o gravado nem o do comprador");
  x = mudarNaAlteracao.creditoSimples(x, 20);
  eq(cenariosDaAlteracao(COMPRADOR.mudancas, x).creditoSimples, 20, "o Simples no padrão, mesmo com o do comprador em 33");
  x = mudarNaAlteracao.voltarAoPadrao(mudarNaAlteracao.icmsSobreCbs(m.cenarios, "2027", false), "2027");
  const padrao = cenariosDaAlteracao(COMPRADOR.mudancas, x);
  eq([padrao.mudancas[2027], padrao.icmsSobreCbs], [undefined, true], "o ↺ volta o cenário e religa a flag");
  eq(mudarNaAlteracao.escolher(m.cenarios, "2033").cenario, "2033", "trocar de cenário na alteração");
  eq(JSON.stringify(COMPRADOR), antes, "nada disso muda os Parâmetros do comprador");

  const semLei = { ...enviados[1], cenario: { ...enviados[1].cenario, icmsSobreCbs: false } };
  eq(cenariosDaAlteracao({}, cenariosDoTermo([semLei])).icmsSobreCbs, false, "sem o ICMS sobre a CBS: a flag volta desligada");
  const pleno = { ...semLei, cenario: { id: "2033", rotulo: "x", icmsSobreCbs: false, parametros: null, creditoSimples: null } };
  eq(cenariosDaAlteracao({}, cenariosDoTermo([pleno])).icmsSobreCbs, true, "2033 não tem ICMS: a flag gravada desligada não quer dizer nada");
  const antigo = { ...semLei, itens: [], cenario: { ...semLei.cenario, id: "2050" } };
  eq(cenariosDoTermo([antigo]).cenario, "2026", "cenário que a tela não conhece mais: o padrão");
}

// ── 7. Sem registro: etapa A no preço, o resto no padrão, e a faixa diz ──
{
  const m = montar(doBanco([A, B], []));
  const i = m.carrinho.itens.find((x) => x.codProd === 65118);
  eq([m.semNegociacao, i.custoSemSt, i.qtdBonificada, i.verbaPct, i.cenario.id], [true, 4.4, 0, 0, "2026"], "sem registro");
  const faixa = ler("client-new-kpi/components/simulador-preco/FaixaDaAlteracao.tsx");
  ok(faixa.includes("Este pré-pedido não tem a negociação gravada: verba, bonificação e cenário abrem no padrão."), "o texto da faixa (seção 8)");
}

// ── 8. A região (T11) ──
{
  const na = (numero, codFilial = "7") => ({ codFilial, regiao: { numero, nome: "X" } });
  const itens = (...f) => f.map((codFilial) => ({ codFilial }));
  eq(regiaoParaConsultar({ itens: itens("7", "7"), termos: [na(5)] }, VINCULOS), 5, "uma filial: a região gravada, se o comprador a tem");
  eq(regiaoParaConsultar({ itens: itens("7"), termos: [na(1)] }, VINCULOS), null, "a do vínculo: nula, como o seletor manda");
  eq(regiaoParaConsultar({ itens: itens("7"), termos: [na(80)] }, VINCULOS), null, "região que o comprador não tem: a do vínculo");
  eq(regiaoParaConsultar({ itens: itens("7", "27"), termos: [na(5)] }, VINCULOS), null, "duas filiais: a API não aceita escolha");
  eq(regiaoParaConsultar({ itens: itens("7"), termos: [] }, VINCULOS), null, "sem registro: a do vínculo");
  const outra = { ...enviados[1], regiao: { numero: 5, nome: "GOIAS" } };
  const m = montar(doBanco([A], [outra]));
  eq(m.regioesTrocadas, [{ codFilial: "7", gravada: "5 - GOIAS", atual: "1 - MINAS GERAIS" }], "a região gravada não valeu: a tela diz qual era e qual é");
  eq(m.carrinho.condicoes[chaveDoTermo(m.carrinho.itens[0])], CONDICOES, "e as condições acompanham o termo na região nova");
}

// ── 9. A alteração mudou? Condição ou cenário também contam (D12) ──
{
  const cond = { k: CONDICOES };
  eq(alteracaoMudou([A], [A], false, cond, cond), false, "nada mexido");
  eq(alteracaoMudou([A], [{ ...A, adicionadoEm: "2027-01-01T00:00:00.000Z" }], false, cond, cond), false, "adicionado de novo sem mudar nada");
  eq(alteracaoMudou([A], [{ ...A, cenario: { ...A.cenario, id: "2033" } }], false, cond, cond), true, "a mesma quantidade em outro cenário");
  eq(alteracaoMudou([A], [A], false, cond, { k: { ...CONDICOES, representante: "JOÃO" } }), true, "o representante");
  eq(alteracaoMudou([A], [A], false, {}, { k: { ...CONDICOES, representante: "", freteEntrega: "" } }), false, "o prazo do cadastro, posto pela tela, não conta");
  eq(alteracaoMudou([A], [A], false, {}, { k: { ...CONDICOES, freteEntrega: "" } }), true, "sem registro: o representante escrito conta");
}

// ── 10. O papel pela consulta: o mesmo termo do carrinho (seção 9, T7) ──
const PARTES = {
  comprador: { codigo: "7", razaoSocial: "EPOCA", cnpj: "12345678000190", ie: "1", endereco: "RUA A", numero: "100", bairro: "CENTRO", cep: "32000000", cidade: "CONTAGEM", uf: "MG", prazoPagamento: null },
  fornecedor: { codigo: "234", razaoSocial: "COLGATE", cnpj: "61073752000100", ie: null, endereco: null, numero: null, bairro: null, cep: null, cidade: null, uf: null, prazoPagamento: "28/35" },
};
{
  // Como a rota de impressão devolve: sem escolhas nem parâmetros (T12).
  const impressos = enviados.map((x) => ({
    codFilial: x.codFilial, cenario: { id: x.cenario.id, rotulo: x.cenario.rotulo, icmsSobreCbs: x.cenario.icmsSobreCbs }, regiao: x.regiao, condicoes: x.condicoes,
    partes: { ...PARTES, nome: "PEDRO VB" }, itens: x.itens.map(({ escolhas: _e, parametros: _p, creditoSimples: _c, ...i }) => i),
  }));
  const resposta = { codPrePedido: 44272, posicao: "L", dtLanc: "2026-12-30T10:32:00", motivo: null, termos: impressos };
  const gravados = montarTermosGravados(resposta);
  eq(gravados.map((x) => x.numero), ["44272-F7", "44272-F7-2", "44272-F27"], "o número: pré-pedido + filial, com -2 no segundo da filial");
  const doCarrinhoHoje = montarTermos(CARRINHO, { filiais: [PARTES.comprador, { ...PARTES.comprador, codigo: "27" }], fornecedores: [PARTES.fornecedor] }, "PEDRO VB", AGORA);
  const semNumero = (lista) => lista.map(({ numero: _n, chave: _c, ...x }) => x);
  eq(semNumero(gravados), semNumero(doCarrinhoHoje), "o papel do banco é igual ao do carrinho, fora o número");
  const semNulos = JSON.parse(JSON.stringify(resposta));
  for (const x of semNulos.termos) for (const i of x.itens) for (const k of ["icmsUnit", "pisUnit", "cofinsUnit", "baseCreditoUnit"]) i[k] = null;
  ok(montarTermosGravados(semNulos)[0].resumo.length === 9, "item de antes, com os impostos nulos: imprime");
  eq(montarTermosGravados({ ...resposta, termos: [{ ...impressos[0], partes: { comprador: null, fornecedor: null, nome: null } }] })[0].fornecedor.razaoSocial, "[ ]", "parte sem cadastro: [ ]");
  eq(["L", "E", "A", "C", "D"].map(faixaDoTermo), [null, null, null, "PRÉ-PEDIDO CANCELADO", "PRÉ-PEDIDO EM DIGITAÇÃO"], "a faixa do cancelado e do em digitação (T14)");
  eq(montarTermosGravados({ ...resposta, dtLanc: null })[0].dataEmissao, "[ ]", "sem data de lançamento: [ ], e não a de hoje");
}

// ── 11. O SQL: só INSERT na tabela nova, dentro da transação ──
{
  const sql = ler("api-new-kpi/Infrastructure/Persistence/Queries/PrePedidoQueries.cs");
  const usos = [...sql.matchAll(/\b(INSERT INTO|UPDATE|DELETE FROM|DELETE|MERGE INTO|FROM|JOIN)\s+TAB_PRE_PEDIDO_TERMO\b/gi)].map((m) => m[1].toUpperCase());
  eq(usos.sort(), ["FROM", "INSERT INTO"], "a tabela do termo: um INSERT e um SELECT");
  const repo = ler("api-new-kpi/Infrastructure/Persistence/Repositories/PrePedidoRepository.cs");
  const gravar = repo.slice(repo.indexOf("Task<ResultadoDaGravacao?> GravarAsync("), repo.indexOf("Task<ResultadoDaGravacao?> GravarAsync(") + 9000);
  const pos = (x) => gravar.indexOf(x);
  ok(pos("PrePedidoQueries.InserirPrazo") > 0 && pos("PrePedidoQueries.InserirPrazo") < pos("PrePedidoQueries.InserirTermo") && pos("PrePedidoQueries.InserirTermo") < pos("PrePedidoQueries.ChamarStp"), "na gravação: prazos, termos e só então a STP");
  ok(/InserirTermo, p, transacao, cancellationToken\)\) != 1\)/.test(gravar), "na transação, conferindo a linha");
  const ordem = [...gravar.slice(0, pos("PrePedidoQueries.InserirTermo")).matchAll(/\.Add\("(p\w+)"/g)].slice(-4).map((m) => m[1]);
  eq(ordem, ["pNum", "pNroTermo", "pFilial", "pDados"], "os binds na ordem do SQL");
  ok(/VALUES \(:pNum, :pNroTermo, :pFilial, :pDados\)/.test(sql), "e o SQL na mesma ordem");
  const lista = sql.slice(sql.indexOf("public const string Lista"), sql.indexOf("// ── Etapa 4"));
  ok(!/TAB_PRE_PEDIDO_TERMO/.test(lista), "a lista de pré-pedidos não lê a tabela nova");
  const ctrl = ler("api-new-kpi/Controllers/SimuladorPrecoController.cs");
  const rota = ctrl.slice(ctrl.indexOf('pre-pedidos/{numero:long}/termo'), ctrl.indexOf('pre-pedidos/{numero:long}/termo') + 1200);
  ok(/PodeAbrir\(\)/.test(rota) && /GeradorDeToken\.ClaimFilial/.test(rota), "a rota do termo confere o acesso e as filiais do JWT");
}

// ── 12. A tela ──
{
  const hook = ler("client-new-kpi/hooks/useAlteracaoDoPrePedido.ts");
  ok(!/localStorage|sessionStorage|apiClient\.post<[^>]*>\("\/api\/preferencias/.test(hook + ler("client-new-kpi/lib/cenariosDaAlteracao.ts")), "a alteração não grava parâmetros em lugar nenhum (T10)");
  const pagina = ler("client-new-kpi/app/simulador-preco/page.tsx");
  ok(/const cenarios = modoAlteracao \? alteracao\.cenarios : cenariosDoComprador/.test(pagina), "na alteração, a tela usa os cenários dela");
  const menu = ler("client-new-kpi/components/simulador-preco/MenuImprimirPrePedido.tsx");
  ok(/useTermoDoPrePedido/.test(menu) && /\/simulador-preco\/pre-pedidos\/termo\?numero=/.test(menu), "o menu abre o termo gravado");
  const papel = ler("client-new-kpi/app/simulador-preco/pre-pedidos/termo/page.tsx");
  ok(/montarTermosGravados/.test(papel) && /TermoDeNegociacao/.test(papel) && !/useCarrinho/.test(papel), "a página do termo gravado usa o mesmo desenho, sem o carrinho");
  // As 13 colunas da tabela 4 passavam 14 mm dos 174 mm úteis e entravam na margem (visto em 30/12/2026): os valores
  // duplos ("0,050% + 0,050%") quebram no espaço.
  ok(/TRIBUTOS NEGOCIADOS[\s\S]*?<table className="termo-tabela termo-fiscal">/.test(ler("client-new-kpi/components/simulador-preco/TermoDeNegociacao.tsx")) &&
    /\.termo-tabela\.termo-fiscal \.termo-num \{\s*white-space: normal;/.test(ler("client-new-kpi/app/globals.css")), "a tabela fiscal cabe na folha");
  const quadro = ler("client-new-kpi/components/simulador-preco/QuadroPrePedido.tsx");
  ok(!/Emita o termo antes/.test(quadro), "o quadro de gravar não manda mais emitir o termo antes");
  const carrinho = ler("client-new-kpi/components/simulador-preco/Carrinho.tsx");
  eq([...carrinho.matchAll(/<CampoDeTexto rotulo="([^"]+)" maximo=\{(\d+)\}/g)].map((m) => [m[1], Number(m[2])]),
    [["Representante", 100], ["Prazo de pagamento", 60], ["Frete / entrega", 100]], "os limites dos textos são os da API");
}

console.log(falhas === 0 ? `${conferencias}/${conferencias} conferências OK` : `${conferencias - falhas}/${conferencias} conferências — ${falhas} FALHA(S)`);
process.exit(falhas === 0 ? 0 : 1);
