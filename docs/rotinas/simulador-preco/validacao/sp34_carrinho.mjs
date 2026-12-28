/**
 * sp34: o carrinho da pré-compra (spec 2026-12-03-pre-compra-carrinho-e-termo) —
 * `client-new-kpi/lib/carrinho.ts`.
 *
 * Congelar o item, substituir, agrupar em termos (fornecedor + filial + região + cenário), os
 * totais do termo e a leitura do que está guardado no navegador. Os números são os do modelo do
 * Termo de Negociação que o Gabriel mandou em 03/12/2026. Sem banco e sem rede:
 *
 *   node --experimental-strip-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs \
 *     docs/rotinas/simulador-preco/validacao/sp34_carrinho.mjs
 */
import { readFileSync } from "node:fs";
import {
  CARRINHO_VAZIO,
  adicionarItens,
  agruparEmTermos,
  chaveDoTermo,
  cenarioDoTermo,
  condicoesPadrao,
  congelarItem,
  esvaziar,
  lerCarrinho,
  motivoParaNaoEntrar,
  numeroProvisorio,
  removerItem,
  removerTermo,
  resumoDoCarrinho,
  totaisDoTermo,
} from "@/lib/carrinho.ts";
import { itemParaOCarrinho, regraDaReforma } from "@/lib/carrinhoDaTela.ts";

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
const perto = (v, alvo) => Math.abs(v - alvo) < 1e-9;
function ok(condicao, descricao) {
  eq(Boolean(condicao), true, descricao);
}

/** Um item congelado com o mínimo: os campos que os testes não olham ficam zerados. */
function item(s = {}) {
  return {
    chave: "7|1|65118",
    codProd: 65118,
    descricao: "CD COLGATE ANTI-CARIES 1X180GR",
    codFilial: "7",
    numRegiao: 1,
    nomeRegiao: "MINAS GERAIS",
    codFornec: 815,
    fornecedor: "COLGATE",
    regimeSimples: false,
    cenario: { id: "2026", rotulo: "Reforma – 2026" },
    adicionadoEm: "2026-12-03T14:05:00.000Z",
    qtdComprada: 0,
    qtdBonificada: 0,
    bonifGeraCredito: false,
    custoCompra: 0,
    percFreteFob: 0,
    verbaPct: 0,
    baseVerba: null,
    verbaFixa: 0,
    verbaUnit: 0,
    ncm: "33061000",
    cst: "200",
    cClassTrib: "200035",
    situacaoRfb: "",
    percIpi: 0,
    vlIpi: 0,
    percIcmsEnt: 0,
    percBaseRedEnt: 0,
    vlSt: 0,
    perPis: 0,
    perCofins: 0,
    efetivaCbs: 0,
    efetivaIbsUf: 0,
    efetivaIbsMun: 0,
    custoNet: 0,
    creditoUnit: 0,
    ...s,
  };
}

// Os três itens do modelo do termo.
const MODELO = [
  item({ chave: "7|1|65118", codProd: 65118, qtdComprada: 1000, custoCompra: 7.2205, vlSt: 1.5976 }),
  item({ chave: "7|1|65120", codProd: 65120, qtdComprada: 2000, custoCompra: 3.687, vlSt: 0.815 }),
  item({ chave: "7|1|55044", codProd: 55044, qtdComprada: 500, custoCompra: 21.5449, vlSt: 0.8709 }),
];

// ── 1. Quem pode entrar no carrinho ──
const calculado = (precoNovo) => ({ caso: "calculado", resultado: { precoNovo } });
ok(motivoParaNaoEntrar(undefined, calculado(10))?.includes("qtd. negociada"), "sem campos: falta a qtd. negociada");
ok(motivoParaNaoEntrar({ qtdComprada: 0 }, calculado(10))?.includes("qtd. negociada"), "qtd. zero: não entra");
ok(motivoParaNaoEntrar({ qtdComprada: 10 }, { caso: "carregando" })?.includes("preço novo"), "sem cálculo da Reforma: não entra");
ok(motivoParaNaoEntrar({ qtdComprada: 10 }, calculado(null))?.includes("preço novo"), "preço novo nulo: não entra");
eq(motivoParaNaoEntrar({ qtdComprada: 10 }, calculado(12.5)), null, "qtd. e preço novo: entra");

// ── 2. Os totais do termo (o modelo) ──
const t = totaisDoTermo(MODELO);
ok(perto(t.totalBruto, 25366.95), `total bruto 25.366,95 (veio ${t.totalBruto})`);
ok(perto(t.totalSt, 3663.05), `ST estimada 3.663,05 (veio ${t.totalSt})`);
ok(perto(t.totalNfe, 29030), `total da NF-e 29.030,00 (veio ${t.totalNfe})`);
eq(t.skus, 3, "3 SKUs");
eq(t.qtdComprada, 3500, "3.500 unidades compradas");

// Verba 2% NET sobre o custo NET 5,1211, sem bonificação: 1.000 × 0,102422 = 102,422.
const v = totaisDoTermo([item({ qtdComprada: 1000, custoNet: 5.1211, verbaPct: 2, baseVerba: "NET", verbaUnit: 0.102422 })]);
ok(perto(v.verbas, 102.422), `verbas 102,42 (veio ${v.verbas})`);

// Bonificação: o valor equivalente é a bonificada × custo; o que é por unidade MÉDIA usa comprada + bonificada.
const b = totaisDoTermo([item({ qtdComprada: 1000, qtdBonificada: 50, custoCompra: 7.2205, creditoUnit: 1, verbaUnit: 0.1 })]);
ok(perto(b.bonificacaoValor, 361.025), `bonificação 50 × 7,2205 = 361,025 (veio ${b.bonificacaoValor})`);
ok(perto(b.creditos, 1050), "créditos × (comprada + bonificada) = 1.050");
ok(perto(b.verbas, 105), "verba × (comprada + bonificada) = 105");
eq(b.qtdBonificada, 50, "50 bonificadas");
const vazio = totaisDoTermo([item()]);
ok(Object.values(vazio).every((x) => !Number.isNaN(x)), "item zerado: nenhum total NaN");

// ── 3. Adicionar, substituir, remover ──
const c1 = adicionarItens(CARRINHO_VAZIO, [item({ qtdComprada: 100 })]);
eq(c1.substituidos, 0, "primeira vez: nada substituído");
const c2 = adicionarItens(c1.carrinho, [item({ qtdComprada: 300 })]);
eq(c2.substituidos, 1, "mesma chave: substitui");
eq(c2.carrinho.itens.map((i) => i.qtdComprada), [300], "um item só, com a qtd. nova");
const c3 = adicionarItens(c2.carrinho, [item({ chave: "7|1|65118#2", qtdComprada: 5 })]);
eq(c3.carrinho.itens.length, 2, "a ocorrência #2 do mesmo produto na mesma filial convive");
eq(removerItem(c3.carrinho, "7|1|65118#2").itens.length, 1, "remover um item");
eq(CARRINHO_VAZIO.itens.length, 0, "o carrinho vazio não muda (estado do React)");
eq(esvaziar().itens.length, 0, "esvaziar");

// ── 4. Agrupar em termos ──
const varios = adicionarItens(CARRINHO_VAZIO, [
  item({ chave: "7|1|1", codFornec: 815 }),
  item({ chave: "7|1|2", codFornec: 902, fornecedor: "P&G" }),
  item({ chave: "12|1|1", codFilial: "12", codFornec: 815 }),
]).carrinho;
const termos = agruparEmTermos(varios, new Date(2026, 11, 3));
eq(termos.length, 3, "dois fornecedores em F7 + um em F12: 3 termos");
eq(termos.map((g) => g.chave), ["815|7|1|2026", "815|12|1|2026", "902|7|1|2026"], "ordem: fornecedor, depois filial (numérica: 7 antes de 12)");
eq(termos[0].condicoes, condicoesPadrao(new Date(2026, 11, 3)), "termo sem condições salvas: as padrão");
const doisCenarios = adicionarItens(CARRINHO_VAZIO, [
  item({ chave: "7|1|1" }),
  item({ chave: "7|1|2", cenario: { id: "2027", rotulo: "Reforma – 2027" } }),
]).carrinho;
eq(agruparEmTermos(doisCenarios, new Date()).length, 2, "mesmo fornecedor e filial, cenários diferentes: 2 termos");
eq(chaveDoTermo(item()), "815|7|1|2026", "chave do termo");
const comCondicao = { ...varios, condicoes: { "815|7|1|2026": { ...condicoesPadrao(new Date(2026, 11, 3)), prazo: "28 dias" } } };
const semTermo = removerTermo(comCondicao, "815|7|1|2026");
eq(semTermo.itens.map((i) => i.chave), ["7|1|2", "12|1|1"], "remover o termo tira só os itens dele");
eq(Object.keys(semTermo.condicoes), [], "e as condições dele");

// ── 5. Resumo, número e validade ──
eq(resumoDoCarrinho(adicionarItens(CARRINHO_VAZIO, MODELO).carrinho).itens, 3, "3 itens");
// O total do cabeçalho é o A PAGAR, com impostos (Gabriel, 03/12/2026: "a ideia central é ver o total do
// pedido a pagar com impostos"); a discriminação fica embaixo dos itens, na tela do carrinho.
ok(perto(resumoDoCarrinho(adicionarItens(CARRINHO_VAZIO, MODELO).carrinho).total, 29030), "total do carrinho = a pagar com impostos (bruto + ST + IPI)");
eq(resumoDoCarrinho(CARRINHO_VAZIO), { itens: 0, total: 0 }, "vazio");
eq(numeroProvisorio(new Date(2026, 11, 3, 14, 5), "7", 815), "20261203-1405-F7-815", "número provisório");
eq(condicoesPadrao(new Date(2026, 11, 3)), {
  representante: "", prazo: "", freteEntrega: "", validadeInicio: "2026-12-03", validadeFim: "2026-12-31",
}, "validade padrão: hoje até o fim do mês");
eq(condicoesPadrao(new Date(2027, 1, 10)).validadeFim, "2027-02-28", "fevereiro");

// ── 6. O que está guardado no navegador ──
eq(lerCarrinho(null), CARRINHO_VAZIO, "nada guardado");
eq(lerCarrinho("{"), CARRINHO_VAZIO, "JSON quebrado");
eq(lerCarrinho('{"versao":2,"itens":[]}'), CARRINHO_VAZIO, "outra versão");
eq(lerCarrinho('{"versao":1}'), CARRINHO_VAZIO, "sem itens");
eq(lerCarrinho(JSON.stringify(varios)), varios, "ida e volta");
{
  // A margem é opcional (item de antes de 22/12/2026), mas, se vier, é número.
  const com = (margem) => lerCarrinho(JSON.stringify({ ...varios, itens: [{ ...varios.itens[0], margem }] })).itens;
  eq(com(17.5)[0]?.margem, 17.5, "a margem guardada volta");
  eq(com(undefined).length, 1, "item sem margem continua valendo");
  eq(com("17").length, 0, "margem em texto: item torto, sai");
}

// ── 7. Congelar a linha ──
const entradaCongelada = {
  chave: "7|1|65118",
  produto: {
    codFilial: "7", codProd: 65118, descricao: "CD COLGATE", ncm: "33061000", cst: "200", cClassTrib: "200035",
    codFornec: 815, fornecedor: "COLGATE", simplesNacional: "S",
    percIpi: null, percIcmsEnt: 25, percBaseRedEnt: null, perPisEnt: 1.65, perCofinsEnt: 7.6, percFreteFobEnt: null,
    percIva: 50, percAliqInt: 18, percAliqExt: null,
  },
  campos: { qtdComprada: 1000, qtdBonificada: 50, verbaPct: 2, baseVerba: "NET" },
  linha: { vlUltPCompra: 7.2205, vlIpi: 0, vlSt: 1.5976 },
  // O NET e o ST de entrada que a linha mostra (spec 2026-12-10).
  compra: { net: 5.271, stEntrada: 1.9495 },
  // O comprador editou o ICMS de entrada (25 → 7) e o frete FOB (0 → 2) no quadro.
  percentuais: { percIpi: null, percIcmsEnt: 7, percBaseRedEnt: null, perPis: 1.65, perCofins: 7.6, percFreteFob: 2, margem: 22.5 },
  reforma: {
    caso: "calculado",
    aliquota: { ibsUf: { aliquota: 0.1, reducao: 0 }, ibsMun: { aliquota: 0.1, reducao: 0 } },
    resultado: {
      efetivaCbs: 0.36, efetivaIbs: 0.04, efetivaIbsUf: 0.0316, efetivaIbsMun: 0.0084, custoNet: 5.1211, verba: 0.102422,
      creditoIcms: 1, creditoPisCofins: 0.5, creditoCbs: 0.25, creditoIbs: 0.25, precoNovo: 9,
    },
  },
  cenario: { id: "2026", rotulo: "Reforma – 2026" },
  nomeRegiao: "MINAS GERAIS",
  situacaoRfb: "Redução 60%",
  agora: new Date("2026-12-03T14:05:00.000Z"),
};
const congelado = congelarItem(entradaCongelada);
eq(congelado.custoCompra, 7.2205, "custo de compra: o efetivo da linha");
eq([congelado.custoSemSt, congelado.vlStEntrada, congelado.percIva, congelado.percAliqInt, congelado.percAliqExt],
  [5.271, 1.9495, 50, 18, 0], "o NET, o ST de entrada e a figura da última entrada (nulo vira zero), 10/12/2026");
eq(congelado.vlSt, 1.5976, "o vlSt continua sendo o ST de saída da linha");
eq([congelado.qtdComprada, congelado.qtdBonificada, congelado.bonifGeraCredito], [1000, 50, false], "quantidades e bonificação");
eq([congelado.verbaPct, congelado.baseVerba, congelado.verbaFixa, congelado.verbaUnit], [2, "NET", 0, 0.102422], "verba");
eq([congelado.percIpi, congelado.percBaseRedEnt], [0, 0], "nulos viram zero");
eq([congelado.percIcmsEnt, congelado.percFreteFob], [7, 2], "revisão final I1: os percentuais EDITADOS, não os do SQL");
eq(congelado.margem, 22.5, "a margem que vale na linha vai no item (trava da margem, 22/12/2026)");
eq(congelado.regimeSimples, true, "simplesNacional S");
ok(perto(congelado.efetivaIbsUf, 0.0316) && perto(congelado.efetivaIbsMun, 0.0084), "revisão final I2: IBS UF e município como a Reforma calculou no cenário");
ok(perto(congelado.creditoUnit, 2), "créditos por unidade somados (ICMS + PIS/COFINS + CBS + IBS)");
eq(congelado.adicionadoEm, "2026-12-03T14:05:00.000Z", "quando entrou");
// A verba que passa do custo (04/12/2026): o item guarda o aviso; sem ele, o campo nem existe.
eq(congelado.verbaPassaDoCusto, undefined, "verba abaixo do custo: sem o aviso no item");
const congeladoAcima = congelarItem({
  ...entradaCongelada,
  reforma: { ...entradaCongelada.reforma, resultado: { ...entradaCongelada.reforma.resultado, verbaPassaDoCusto: true } },
});
eq(congeladoAcima.verbaPassaDoCusto, true, "verba passando do custo: o item guarda o aviso");

// ── 8. A filial no quadro: pode entrar? (Task 3) ──
eq(regraDaReforma({ cbs: { aliquota: 0.9, reducao: 60 }, ibsUf: null, ibsMun: null }), "Redução 60%", "regra: redução da CBS");
eq(regraDaReforma({ cbs: { aliquota: 0.9, reducao: 30.5 }, ibsUf: null, ibsMun: null }), "Redução 30,5%", "regra: vírgula decimal");
eq(regraDaReforma({ cbs: { aliquota: 0.9, reducao: 0 }, ibsUf: null, ibsMun: null }), "Tributação integral", "regra: sem redução");
eq(regraDaReforma({ cbs: null, ibsUf: null, ibsMun: null }), "Tributação integral", "regra: sem CBS");

const entradaDaFilial = {
  chave: "7|1|65118",
  produto: {
    codFilial: "7 ", codProd: 65118, descricao: "CD COLGATE", ncm: "33061000", cst: "200", cClassTrib: "200035",
    codFornec: 815, fornecedor: "COLGATE", simplesNacional: "N",
    percIpi: 0, percIcmsEnt: 18, percBaseRedEnt: 0, perPisEnt: 1.65, perCofinsEnt: 7.6, percFreteFobEnt: 0,
  },
  linha: { vlUltPCompra: 7.2205, vlIpi: 0, vlSt: 0 },
  compra: { net: 7.2205, stEntrada: 0 },
  percentuais: { percIpi: 0, percIcmsEnt: 18, percBaseRedEnt: 0, perPis: 1.65, perCofins: 7.6, percFreteFob: 0 },
  reforma: {
    caso: "calculado",
    aliquota: { cbs: { aliquota: 0.9, reducao: 60 }, ibsUf: { aliquota: 0.1, reducao: 60 }, ibsMun: { aliquota: 0, reducao: 0 } },
    resultado: { efetivaCbs: 0.36, efetivaIbs: 0.04, custoNet: 5, verba: 0, creditoIcms: 1, creditoPisCofins: 0, creditoCbs: 0, creditoIbs: 0, precoNovo: 9 },
  },
  campos: { qtdComprada: 1000 },
  cenario: { id: "2026", rotulo: "Reforma – 2026" },
  numRegiao: 1,
  nomeRegiao: "MINAS GERAIS",
  agora: new Date("2026-12-03T14:05:00.000Z"),
};
const entra = itemParaOCarrinho(entradaDaFilial);
eq(entra.motivo, null, "filial com qtd. e preço novo: entra");
eq([entra.item?.chave, entra.item?.codFilial, entra.item?.situacaoRfb, entra.item?.qtdComprada], ["7|1|65118", "7", "Redução 60%", 1000], "item congelado com a regra");
const semQtd = itemParaOCarrinho({ ...entradaDaFilial, campos: {} });
eq([semQtd.item, semQtd.motivo], [null, "Informe a qtd. negociada desta filial."], "sem qtd.: não entra, com o motivo");
const semReforma = itemParaOCarrinho({ ...entradaDaFilial, reforma: null });
eq([semReforma.item, semReforma.motivo], [null, "Sem preço novo calculado nesta filial (veja o quadro do produto)."], "linha que nem calcula (campo inválido): não entra");
const semPrecoNovo = itemParaOCarrinho({
  ...entradaDaFilial,
  reforma: { ...entradaDaFilial.reforma, resultado: { ...entradaDaFilial.reforma.resultado, precoNovo: null } },
});
eq(semPrecoNovo.item, null, "preço novo nulo (verba % sem base): não entra");

// ── 9. Revisão final: carrinho guardado mal-formado (M2) e condições de termo removido (M3) ──
const torto = lerCarrinho(JSON.stringify({
  versao: 1,
  itens: [item({ chave: "bom" }), { chave: "sem-cenario", codProd: 1 }, null, item({ chave: "x", qtdComprada: "abc" })],
  condicoes: { "815|7|1|2026": { representante: "ANA" }, ruim: null },
}));
eq(torto.itens.map((i) => i.chave), ["bom"], "itens sem a forma mínima saem; o resto fica");
eq(torto.condicoes["815|7|1|2026"].representante, "ANA", "condição guardada fica");
eq(typeof torto.condicoes["815|7|1|2026"].validadeInicio, "string", "campo de condição faltando vira texto");
eq(Object.keys(torto.condicoes), ["815|7|1|2026"], "condição que não é objeto sai");
const comCond = { ...adicionarItens(CARRINHO_VAZIO, [item({ chave: "a" })]).carrinho, condicoes: { "815|7|1|2026": { representante: "ANA", prazo: "", freteEntrega: "", validadeInicio: "2026-11-01", validadeFim: "2026-11-30" } } };
eq(removerItem(comCond, "a").condicoes, {}, "último item do termo sai: as condições dele também");
const doisNoTermo = { ...comCond, itens: [...comCond.itens, item({ chave: "b" })] };
eq(Object.keys(removerItem(doisNoTermo, "a").condicoes), ["815|7|1|2026"], "termo com item restante: condições ficam");

// ── 10. ICMS sobre a CBS (spec 2026-12-17): o item guarda qual conta foi usada ──
const comLei = item({ chave: "lei", cenario: { id: "2027", rotulo: "Reforma – 2027", icmsSobreCbs: true } });
const semCampo = item({ chave: "antigo", cenario: { id: "2027", rotulo: "Reforma – 2027" } });
const semLei = item({ chave: "sem", cenario: { id: "2027", rotulo: "Reforma – 2027", icmsSobreCbs: false } });
eq(chaveDoTermo(comLei), "815|7|1|2027|icms-cbs", "com a lei: a chave do termo ganha |icms-cbs");
eq(chaveDoTermo(semCampo), "815|7|1|2027", "item antigo, sem o campo: a chave de sempre");
eq(chaveDoTermo(semLei), "815|7|1|2027", "sem a lei: a chave de sempre");
eq(agruparEmTermos(adicionarItens(CARRINHO_VAZIO, [comLei, semCampo]).carrinho, new Date()).length, 2, "com e sem a lei: 2 termos");
const lidos = lerCarrinho(JSON.stringify({
  versao: 1,
  itens: [comLei, semCampo, item({ chave: "torto", cenario: { id: "2027", rotulo: "x", icmsSobreCbs: "sim" } })],
  condicoes: {},
}));
eq(lidos.itens.map((i) => i.chave), ["lei", "antigo"], "o campo pode faltar ou ser booleano; texto sai");
const congeladoLei = congelarItem({
  ...entradaCongelada,
  reforma: { ...entradaCongelada.reforma, resultado: { ...entradaCongelada.reforma.resultado, icmsSobreCbs: true } },
});
eq(congeladoLei.cenario, { id: "2026", rotulo: "Reforma – 2026", icmsSobreCbs: true }, "congelar: a flag vem do resultado da linha");
eq(congelado.cenario.icmsSobreCbs, false, "congelar sem a flag: false");
eq(cenarioDoTermo(comLei), "Reforma – 2027 · com ICMS sobre a CBS", "cabeçalho do termo no carrinho: com a lei, diz");
eq(cenarioDoTermo(semCampo), "Reforma – 2027", "cabeçalho do termo no carrinho: sem a lei, só o cenário");

// ── O X de cada item: vermelho, e só remove depois da confirmação (Gabriel, 22/12/2026) ──
{
  const lerTela = (c) => {
    try {
      return readFileSync(new URL(`../../../../client-new-kpi/components/simulador-preco/${c}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
    } catch {
      return "";
    }
  };
  const tela = lerTela("Carrinho.tsx");
  const quadro = lerTela("ConfirmarRemocao.tsx");
  const botaoX = tela.slice(tela.indexOf("aria-label={`Remover ${i.codProd}"), tela.indexOf("✕", tela.indexOf("aria-label={`Remover ${i.codProd}")));
  eq(/(^|[ "])text-\[var\(--negative\)\]/.test(botaoX), true, "o X é vermelho sempre, e não só com o mouse em cima");
  eq(/onRemoverItem=\{\(item\) => setRemovendo\(\{ tipo: "item", item, ultimoDoTermo: t\.itens\.length === 1 \}\)\}/.test(tela), true, "o X só abre a pergunta");
  eq((tela.match(/removerItem\(c, /g) ?? []).length, 1, "um caminho só para remover um item");
  // O "Remover termo" e o "Esvaziar" usam o MESMO quadro, e não a janela do navegador (Gabriel, 22/12/2026).
  eq(/window\.confirm/.test(tela), false, "nenhuma pergunta do carrinho usa a janela do navegador");
  eq(/onRemoverTermo=\{\(\) => setRemovendo\(\{ tipo: "termo", termo: t \}\)\}/.test(tela), true, "o Remover termo só abre a pergunta");
  eq(/onClick=\{\(\) => setRemovendo\(\{ tipo: "tudo", itens: resumo\.itens, termos: termos\.length \}\)\}/.test(tela), true, "o Esvaziar só abre a pergunta");
  const aoRemover = tela.slice(tela.indexOf("const removerDeVez"), tela.indexOf("return (", tela.indexOf("const removerDeVez")));
  eq(/removerItem\(c, alvo\.item\.chave\)/.test(aoRemover), true, "quem remove o item é o Remover do quadro");
  eq(/removerTermo\(c, alvo\.termo\.chave\)/.test(aoRemover), true, "quem remove o termo é o Remover do quadro");
  eq(/esvaziar\(\)/.test(aoRemover), true, "quem esvazia é o Esvaziar do quadro");
  eq([(tela.match(/removerTermo\(c, /g) ?? []).length, (tela.match(/esvaziar\(\)/g) ?? []).length], [1, 1], "um caminho só para cada um");
  eq((tela.match(/<ConfirmarRemocao/g) ?? []).length === 1 && /onRemover=\{\(\) => removerDeVez\(removendo\)\}/.test(tela), true, "um quadro só para os três");
  eq(/Esvaziar o carrinho\?/.test(quadro) && /Remover este termo do carrinho\?/.test(quadro), true, "o quadro diz o que sai: o item, o termo ou tudo");
  eq(/showModal\(\)/.test(quadro) && /voltar\.current\?\.focus\(\)/.test(quadro), true, "o foco começa no Voltar: um Enter sem querer não apaga");
  eq(/const sair = \(\) => \{\s*dialogo\.current\?\.close\(\);\s*onVoltar\(\);/.test(quadro) && (quadro.match(/onVoltar\(\)/g) ?? []).length === 1 && /onClick=\{sair\}/.test(quadro), true, "Voltar e Esc fecham o quadro antes de sair: o foco volta ao botão que abriu");
  eq(/ultimoDoTermo \? "[^"]*condições[^"]*" : null/.test(quadro), true, "o último item do termo avisa que as condições também saem");
}

console.log(`sp34: ${conferencias} conferências, ${falhas} falha(s).`);
if (falhas > 0) process.exit(1);
