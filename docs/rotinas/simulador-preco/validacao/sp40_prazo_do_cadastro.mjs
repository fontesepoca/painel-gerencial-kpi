/**
 * sp40: o prazo de pagamento do cadastro do fornecedor (PCFORNEC.PRAZO1..PRAZO6, Gabriel em
 * 04/12/2026: "preenchido e editável") — `prazoDoCadastro` e `preencherPrazosDoCadastro` em
 * `client-new-kpi/lib/carrinho.ts`, e o termo caindo no cadastro quando o campo ficou vazio.
 * Sem banco e sem rede:
 *
 *   node --experimental-strip-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs \
 *     docs/rotinas/simulador-preco/validacao/sp40_prazo_do_cadastro.mjs
 */
import { CARRINHO_VAZIO, chaveDoTermo, preencherPrazosDoCadastro, prazoDoCadastro } from "@/lib/carrinho.ts";
import { montarTermos } from "@/lib/termoDeNegociacao.ts";

let conferencias = 0;
let falhas = 0;
function ok(condicao, descricao) {
  conferencias++;
  if (!condicao) {
    falhas++;
    console.log(`FALHA  ${descricao}`);
  }
}

// ── 1. O texto do prazo ──
ok(prazoDoCadastro("30/60/90") === "30/60/90 dias", "30/60/90 → 30/60/90 dias");
ok(prazoDoCadastro(" 28 ") === "28 dias", "apara os espaços");
ok(prazoDoCadastro(null) === "", "sem cadastro: vazio");
ok(prazoDoCadastro(undefined) === "", "fornecedor que não veio: vazio");
ok(prazoDoCadastro("  ") === "", "só espaços: vazio");
ok(prazoDoCadastro("28") === "28 dias", "plano 20 (28) → 28 dias");
ok(prazoDoCadastro("0") === "À vista", "plano 90 (à vista) → À vista");
ok(prazoDoCadastro("0/14") === "À vista e 14 dias", "plano 135 (0/14) → À vista e 14 dias");
ok(prazoDoCadastro("0/28/35") === "À vista e 28/35 dias", "à vista com duas parcelas a prazo");

// ── 2. Preencher o carrinho ──
const agora = new Date(2026, 11, 4);
// Um item completo (o do sp35), mudando só fornecedor e chave.
const item = (codFornec, codFilial) => ({
  chave: `${codFilial}|1@${codFornec}`, codProd: 65118, descricao: "CD COLGATE ANTI-CARIES 1X180GR",
  codFilial, numRegiao: 1, nomeRegiao: "MINAS GERAIS", codFornec, fornecedor: "COLGATE",
  regimeSimples: false, cenario: { id: "2026", rotulo: "Reforma – 2026 Oficial RFB" },
  adicionadoEm: "2026-12-03T14:05:00.000Z", qtdComprada: 10, qtdBonificada: 0, bonifGeraCredito: false,
  custoCompra: 7, percFreteFob: 0, verbaPct: 0, baseVerba: null, verbaFixa: 0, verbaUnit: 0,
  ncm: "33061000", cst: "200", cClassTrib: "200035", situacaoRfb: "Redução 60%",
  percIpi: 0, vlIpi: 0, percIcmsEnt: 25, percBaseRedEnt: 0, vlSt: 0, perPis: 0, perCofins: 0,
  efetivaCbs: 0.36, efetivaIbsUf: 0.04, efetivaIbsMun: 0, custoNet: 0, creditoUnit: 0,
});
const i815 = item(815, "7");
const i902 = item(902, "7");
const iSem = item(null, "7");
const c = { ...CARRINHO_VAZIO, itens: [i815, i902, iSem], condicoes: {} };
const prazos = new Map([[815, "30/60/90"], [902, null]]);

const c2 = preencherPrazosDoCadastro(c, prazos, agora);
ok(c2.condicoes[chaveDoTermo(i815)]?.prazo === "30/60/90 dias", "termo sem condições ganha o prazo do cadastro");
ok(c2.condicoes[chaveDoTermo(i815)]?.validadeFim === "2026-12-31", "o resto das condições é o padrão");
ok(c2.condicoes[chaveDoTermo(i902)] === undefined, "fornecedor sem prazo cadastrado: nada é gravado");
ok(c2.condicoes[chaveDoTermo(iSem)] === undefined, "item sem fornecedor: nada é gravado");
ok(preencherPrazosDoCadastro(c2, prazos, agora) === c2, "preenchido uma vez: o mesmo carrinho (sem laço)");

// O comprador mudou o prazo: o cadastro nunca passa por cima.
const editado = { ...c2, condicoes: { ...c2.condicoes, [chaveDoTermo(i815)]: { ...c2.condicoes[chaveDoTermo(i815)], prazo: "45 dias" } } };
ok(preencherPrazosDoCadastro(editado, prazos, agora) === editado, "prazo editado não é sobrescrito");
const apagado = { ...c2, condicoes: { ...c2.condicoes, [chaveDoTermo(i815)]: { ...c2.condicoes[chaveDoTermo(i815)], prazo: "" } } };
ok(preencherPrazosDoCadastro(apagado, prazos, agora) === apagado, "prazo apagado não é preenchido de novo");
ok(preencherPrazosDoCadastro(c, new Map(), agora) === c, "sem cadastro nenhum: o mesmo carrinho");

// ── 3. O termo ──
const partes = {
  filiais: [],
  fornecedores: [{ codigo: "815", razaoSocial: "F", cnpj: null, ie: null, endereco: null, numero: null, bairro: null, cep: null, cidade: null, uf: null, prazoPagamento: "30/60/90" }],
};
const prazoNoTermo = (carrinho) =>
  montarTermos(carrinho, partes, "Comprador", agora)
    .find((t) => t.fornecedor.razaoSocial === "F")
    ?.resumo.find((r) => r.indicador === "Prazo de Pagamento")?.valor;
const so815 = (cond) => ({ ...CARRINHO_VAZIO, itens: [i815], condicoes: cond });
ok(prazoNoTermo(so815({})) === "30/60/90 dias", "termo sem condições: sai o prazo do cadastro");
ok(prazoNoTermo(editado.condicoes && so815({ [chaveDoTermo(i815)]: editado.condicoes[chaveDoTermo(i815)] })) === "45 dias", "termo com prazo editado: sai o editado");
ok(prazoNoTermo(so815({ [chaveDoTermo(i815)]: apagado.condicoes[chaveDoTermo(i815)] })) === "30/60/90 dias", "campo apagado: sai o do cadastro");

console.log(`${conferencias} conferências, ${falhas} falha(s)`);
process.exit(falhas > 0 ? 1 : 0);
