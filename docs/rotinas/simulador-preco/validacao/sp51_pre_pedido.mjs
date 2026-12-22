/**
 * sp51: o pré-pedido montado do carrinho (spec docs/superpowers/specs/2026-12-11-simulador-gravar-pre-pedido-design.md).
 * A conta de cada item (os casos de casos_da_conta_pre_pedido.json, os mesmos da sp52 em SQL), o flag do NET
 * digitado, os repetidos, o bloqueio, a retirada do fornecedor e o corpo enviado à API. Sem banco e sem rede:
 *
 *   node --experimental-strip-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs \
 *     docs/rotinas/simulador-preco/validacao/sp51_pre_pedido.mjs
 */
import { readFileSync } from "node:fs";
import { compraDaLinha } from "@/lib/stEntrada.ts";
import { linhaCalculada } from "@/lib/simuladorPreco.ts";
import { avisoDePrazo, fornecedoresDoCarrinho, mensagemDeFalha, motivoDeBloqueio, pedidoDeGravacao, repetidos, rotuloDoBotao, semOFornecedor } from "@/lib/prePedido.ts";
import { chaveDoTermo, lerCarrinho } from "@/lib/carrinho.ts";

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

// ── 1. A conta: os casos compartilhados com a sp52 ──
const { casos } = JSON.parse(readFileSync(new URL("./casos_da_conta_pre_pedido.json", import.meta.url), "utf8"));
const produto = (e) => ({
  codProd: 1, codFilial: "7", vlUltPCompra: e.vlUltPCompra, vlSt: 0, percIpi: e.percIpi, percIcmsEnt: 0,
  percBaseRedEnt: 0, perPisEnt: 0, perCofinsEnt: 0, percFreteFobEnt: 0, percCbs: 0, margem: 0, percIcmsSaid: 0,
  percIva: e.iva, percAliqInt: e.int, percAliqExt: e.ext,
});
for (const c of casos) {
  const p = produto(c.entrada);
  const ajuste = c.entrada.netDigitado === null ? undefined : { preco: String(c.entrada.netDigitado), precoNet: true };
  const compra = compraDaLinha(p, ajuste);
  const linha = linhaCalculada(p, ajuste);
  eq({ custo: compra.custo, net: compra.net, stEntrada: compra.stEntrada, vlIpi: linha.vlIpi,
       vlst4: Math.round(compra.stEntrada * 1e4) / 1e4 }, c.saida, `conta: ${c.nome}`);
}

// ── O carrinho de teste ──
const base = {
  descricao: "PRODUTO", nomeRegiao: "MG", fornecedor: "FORNECEDOR 234", regimeSimples: false,
  cenario: { id: "2026", rotulo: "Reforma – 2026" }, adicionadoEm: "2026-12-11T10:00:00.000Z",
  qtdComprada: 50, qtdBonificada: 10, bonifGeraCredito: false, custoCompra: 22.37384, percFreteFob: 0,
  verbaPct: 0, baseVerba: null, verbaFixa: 0, verbaUnit: 0, ncm: "33061000", cst: "200", cClassTrib: "200035",
  situacaoRfb: "", percIpi: 0, vlIpi: 0, percIcmsEnt: 0, percBaseRedEnt: 0, vlSt: 0, perPis: 0, perCofins: 0,
  efetivaCbs: 0, efetivaIbsUf: 0, efetivaIbsMun: 0, custoNet: 0, creditoUnit: 0,
  custoSemSt: 22.37384, vlStEntrada: 0, percIva: 0, percAliqInt: 0, percAliqExt: 0, netDigitado: false,
};
const item = (o) => ({ ...base, chave: `${o.codFilial}|${o.numRegiao}|${o.codProd}|${o.cenario?.id ?? "2026"}`, ...o });
const a7 = item({ codProd: 66632, codFilial: "7", numRegiao: 1, codFornec: 234 });
const b27 = item({ codProd: 37400, codFilial: "27", numRegiao: 1, codFornec: 234, netDigitado: true, custoSemSt: 5.05, custoCompra: 5.956031, vlStEntrada: 0.906031, percIpi: 0 });
const c7 = item({ codProd: 65120, codFilial: "7", numRegiao: 1, codFornec: 902, fornecedor: "FORNECEDOR 902" });
const novo = item({ codProd: 99999, codFilial: "7", numRegiao: 1, codFornec: null, fornecedor: "" });
const condicao = (prazo) => ({ representante: "", prazo, freteEntrega: "", validadeInicio: "", validadeFim: "" });
const carrinho = {
  versao: 1, itens: [a7, b27, c7, novo],
  condicoes: { [chaveDoTermo(a7)]: condicao("28/35/42"), [chaveDoTermo(b27)]: condicao("30"), [chaveDoTermo(c7)]: condicao("60") },
};

// ── 2. O flag do NET digitado vai ao pedido como número só quando o NET é digitado de verdade ──
{
  const prazos = [{ codFilial: "7", codPlPag: 156 }, { codFilial: "27", codPlPag: 91 }]; // prazo por filial (16/12/2026)
  const ped = pedidoDeGravacao("Epoca", [a7, b27], 234, prazos, ["obs 1", "", ""]);
  eq(ped.itens.map((i) => i.netDigitado), [null, 5.05], "netDigitado: null no não digitado, o NET no digitado");
  eq(ped.itens.map((i) => i.qtd), [50, 50], "qtd = a comprada; a bonificada não entra (D4)");
  eq(ped.itens[1].esperado, { custo: 5.956031, net: 5.05, stEntrada: 0.906031, vlIpi: 0 }, "esperado = os campos do carrinho");
  eq([ped.base, ped.codFornec, ped.prazos, ped.obs], ["Epoca", 234, prazos, ["obs 1", "", ""]], "cabeçalho do pedido, com a base do carrinho e os prazos por filial");
  eq(ped.itens[0], { codProd: 66632, codFilial: "7", qtd: 50, netDigitado: null, percIpi: 0,
    esperado: { custo: 22.37384, net: 22.37384, stEntrada: 0, vlIpi: 0 }, margem: null, numRegiao: 1 }, "o item inteiro; sem margem guardada vai nulo");
  const comMargem = pedidoDeGravacao("Epoca", [{ ...a7, margem: 0 }, { ...b27, margem: 17.5, numRegiao: null }], 234, prazos, []);
  eq(comMargem.itens.map((i) => [i.margem, i.numRegiao]), [[0, 1], [17.5, null]], "a margem (zero inclusive) e a região vão ao pedido, para a trava da API");
}
// O flag é congelado de compraDaLinha: NET digitado igual ao do SQL volta ao caminho do SQL.
{
  const p = produto(casos[0].entrada);
  eq(compraDaLinha(p, { preco: "3,197064", precoNet: true }).netDigitado, false, "o mesmo NET do SQL não é digitado");
}

// ── 3. Repetidos e bloqueio ──
{
  const outraRegiao = item({ codProd: 66632, codFilial: "7", numRegiao: 13, codFornec: 234 });
  const grupos = repetidos([a7, b27, outraRegiao]);
  eq(grupos.map((g) => g.map((i) => i.numRegiao)), [[1, 13]], "mesmo produto e filial em duas regiões: 1 grupo de 2");
  eq(repetidos([a7, b27]), [], "sem repetidos");
  eq(/repetid/i.test(motivoDeBloqueio([a7, outraRegiao]) ?? ""), true, "repetido bloqueia");
  eq(/produto novo/i.test(motivoDeBloqueio([a7, novo]) ?? ""), true, "produto novo bloqueia");
  eq(motivoDeBloqueio([a7, b27]), null, "nada bloqueia");
}

// ── 4. Fornecedores do carrinho ──
{
  const fs = fornecedoresDoCarrinho(carrinho);
  eq(fs.map((f) => [f.codFornec, f.itens.length, f.prazos]), [[234, 2, ["28/35/42", "30"]], [902, 1, ["60"]]],
    "um por fornecedor, juntando as filiais, com os prazos dos termos; sem o produto novo");
}

// ── 5. Depois de gravar: o fornecedor sai do carrinho, os outros ficam ──
{
  const depois = semOFornecedor(carrinho, 234);
  eq(depois.itens.map((i) => i.codProd), [65120, 99999], "itens do 234 saem");
  eq(Object.keys(depois.condicoes), [chaveDoTermo(c7)], "condições dos termos do 234 saem; as do 902 ficam");
  eq(carrinho.itens.length, 4, "o carrinho de entrada não é alterado");
}

// ── 6. O flag sobrevive à leitura do carrinho guardado; item antigo lê sem ele (D18) ──
{
  const lido = lerCarrinho(JSON.stringify({ versao: 1, itens: [b27, { ...a7, netDigitado: undefined }], condicoes: {} }));
  eq(lido.itens.map((i) => i.netDigitado), [true, undefined], "netDigitado lido; o antigo fica sem");
  const ruim = lerCarrinho(JSON.stringify({ versao: 1, itens: [{ ...a7, netDigitado: "sim" }], condicoes: {} }));
  eq(ruim.itens.length, 0, "netDigitado que não é booleano: item inválido");
}

// ── 7. Os textos do quadro (Task 7) ──
{
  const aviso = avisoDePrazo(["28/35/42", "30"], { codigo: 156, descricao: "28/35/42 DIAS" }) ?? "";
  eq(aviso.includes("28/35/42") && aviso.includes("30"), true, "prazos diferentes do plano: o aviso cita os dois");
  eq(avisoDePrazo(["28/35/42"], { codigo: 156, descricao: "28/35/42 DIAS" }), null, "prazo igual ao plano: sem aviso");
  eq(avisoDePrazo(["5"], { codigo: 4, descricao: "005" }), null, "compara os dias, não o texto: 5 = 005");
  eq(avisoDePrazo(["À vista"], { codigo: 90, descricao: "0-A VISTA" }), null, "à vista = 0");
  eq(avisoDePrazo([], { codigo: 4, descricao: "005" }), null, "sem prazo no termo: sem aviso");
  eq(avisoDePrazo(["30"], undefined), null, "sem plano escolhido: sem aviso");
  eq(rotuloDoBotao({ rotulo: "Época Distribuição" }), "Gravar pré-pedido · Época Distribuição", "rótulo do botão com a base");
}

// ── 8. A falha (revisão final, 11/12/2026): sem resposta, não se sabe se gravou ──
{
  const semResposta = mensagemDeFalha(0, "Não foi possível conectar à API.");
  eq(semResposta.startsWith("Não gravou"), false, "sem resposta da API: não afirma que não gravou");
  eq(/não dá para saber se gravou/i.test(semResposta) && /9815/.test(semResposta), true, "sem resposta: manda conferir na 9815 antes de tentar de novo");
  eq(mensagemDeFalha(409, "Outra gravação usou o número ao mesmo tempo. Nada foi gravado; tente de novo."),
    "Não gravou: Outra gravação usou o número ao mesmo tempo. Nada foi gravado; tente de novo. O carrinho continua como estava.",
    "com resposta: a mensagem da API");
}

console.log(`${conferencias - falhas}/${conferencias} conferências ${falhas ? `— ${falhas} FALHA(S)` : "OK"}`);
process.exit(falhas ? 1 : 0);
