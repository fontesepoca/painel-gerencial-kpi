/**
 * sp35: o Termo de Negociação montado a partir do carrinho (spec 2026-12-03-pre-compra-carrinho-e-termo,
 * seção 7) — `client-new-kpi/lib/termoDeNegociacao.ts`.
 *
 * Os números são os do modelo que o Gabriel mandou em 03/12/2026 (TERMO DE NEGOCIAÇÃO COMERCIAL E
 * ACORDO DE FORNECIMENTO Nº.docx). Sem banco e sem rede:
 *
 *   node --experimental-strip-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs \
 *     docs/rotinas/simulador-preco/validacao/sp35_termo_de_negociacao.mjs
 */
import { readFileSync } from "node:fs";
import { adicionarItens, CARRINHO_VAZIO, textoDaVerba } from "@/lib/carrinho.ts";
import { enderecoCompleto, formatarDocumento, montarTermos } from "@/lib/termoDeNegociacao.ts";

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

function item(s = {}) {
  return {
    chave: "7|1@65118", codProd: 65118, descricao: "CD COLGATE ANTI-CARIES 1X180GR",
    codFilial: "7", numRegiao: 1, nomeRegiao: "MINAS GERAIS", codFornec: 815, fornecedor: "COLGATE",
    regimeSimples: false, cenario: { id: "2026", rotulo: "Reforma – 2026 Oficial RFB" },
    adicionadoEm: "2026-12-03T14:05:00.000Z", qtdComprada: 0, qtdBonificada: 0, bonifGeraCredito: false,
    custoCompra: 0, percFreteFob: 0, verbaPct: 0, baseVerba: null, verbaFixa: 0, verbaUnit: 0,
    ncm: "33061000", cst: "200", cClassTrib: "200035", situacaoRfb: "Redução 60%",
    percIpi: 0, vlIpi: 0, percIcmsEnt: 25, percBaseRedEnt: 0, vlSt: 0, perPis: 0, perCofins: 0,
    efetivaCbs: 0.36, efetivaIbsUf: 0.04, efetivaIbsMun: 0, custoNet: 0, creditoUnit: 0,
    ...s,
  };
}

// Os três itens do modelo.
const MODELO = [
  item({ chave: "7|1@65118", codProd: 65118, qtdComprada: 1000, qtdBonificada: 50, custoCompra: 7.2205, vlSt: 1.5976, verbaPct: 2, baseVerba: "NET", verbaUnit: 0.102422, custoNet: 5.1211 }),
  item({ chave: "7|1@65120", codProd: 65120, descricao: "CD COLGATE ANTI-CARIES 1X90GR", qtdComprada: 2000, custoCompra: 3.687, vlSt: 0.815, custoNet: 2.7542 }),
  item({
    chave: "7|1@55044", codProd: 55044, descricao: "AMAC DOWNY 1,5LT + INTENSO BRISA", qtdComprada: 500, custoCompra: 21.5449,
    vlSt: 0.8709, ncm: "38099190", cst: "000", cClassTrib: "000001", situacaoRfb: "Tributação integral",
    percIcmsEnt: 12, perPis: 1.65, perCofins: 7.6, efetivaCbs: 0.9, efetivaIbsUf: 0.1, custoNet: 17.0337,
  }),
];
const carrinho = {
  ...adicionarItens(CARRINHO_VAZIO, MODELO).carrinho,
  condicoes: {
    "815|7|1|2026": {
      representante: "JOÃO DA SILVA", prazo: "28/42/56 dias", freteEntrega: "CIF – 5 dias úteis",
      validadeInicio: "2026-12-03", validadeFim: "2026-12-31",
    },
  },
};
const PARTES = {
  filiais: [{ codigo: "7", razaoSocial: "EPOCA DISTRIBUICAO LTDA", cnpj: "12345678000190", ie: "0012345670099", endereco: "RUA A", numero: "100", bairro: "CENTRO", cep: "32000000", cidade: "CONTAGEM", uf: "MG" }],
  fornecedores: [{ codigo: "815", razaoSocial: "COLGATE-PALMOLIVE COMERCIAL LTDA", cnpj: "61073752000100", ie: null, endereco: null, numero: null, bairro: null, cep: null, cidade: null, uf: null }],
};
const agora = new Date(2026, 11, 3, 14, 5);

// ── 1. Um termo, com as partes ──
const [t] = montarTermos(carrinho, PARTES, "GABRIEL HILARION", agora);
eq(t.numero, "20261203-1405-F7-815", "número provisório");
eq(t.dataEmissao, "03/12/2026", "data de emissão");
eq(t.filialRegiao, "Filial 7 – 1 - MINAS GERAIS", "filial e região");
eq(t.cenario, "Reforma – 2026 Oficial RFB", "cenário");
eq(t.validade, "03/12/2026 a 31/12/2026", "validade das condições");
eq(t.comprador.razaoSocial, "EPOCA DISTRIBUICAO LTDA", "razão social da filial");
eq(t.comprador.cnpj, "12.345.678/0001-90", "CNPJ com máscara");
eq(t.comprador.endereco, "RUA A, 100 – CENTRO – CONTAGEM/MG – CEP 32000-000", "endereço completo");
eq(t.comprador.nome, "GABRIEL HILARION", "comprador da sessão");
eq(t.fornecedor.razaoSocial, "COLGATE-PALMOLIVE COMERCIAL LTDA", "razão social do fornecedor");
eq([t.fornecedor.ie, t.fornecedor.endereco], ["[ ]", "[ ]"], "cadastro incompleto: [ ]");
eq(t.fornecedor.regime, "Regime Regular", "regime N");
eq(t.fornecedor.representante, "JOÃO DA SILVA", "representante das condições");

// ── 2. Itens (cláusula 3) ──
eq(t.itens.map((i) => i.cod), ["65118", "65120", "55044"], "itens na ordem em que entraram, como no modelo");
const i1 = t.itens.find((i) => i.cod === "65118");
eq(
  [i1.qtd, i1.bonif, i1.geraCredito, i1.custo, i1.freteFob, i1.verba, i1.baseVerba, i1.totalBruto],
  ["1.000", "50", "Não", "7,2205", "0,00%", "2,00%", "NET", "7.220,50"],
  "linha 65118 como no modelo",
);
const i2 = t.itens.find((i) => i.cod === "65120");
eq([i2.verba, i2.baseVerba, i2.totalBruto], ["0,00%", "—", "7.374,00"], "sem verba: 0,00% e —");
eq(
  [t.linhaTotal.skus, t.linhaTotal.qtd, t.linhaTotal.bonif, t.linhaTotal.verba, t.linhaTotal.totalBruto],
  ["3 SKUs negociados", "3.500", "50", "R$ 107,54", "25.366,95"],
  "linha TOTAL (verba × comprada + bonificada = 0,102422 × 1.050; o 102,42 do modelo não tem bonificação — spec 6.3)",
);

// ── 3. Fiscal (cláusula 4) ──
const f1 = t.fiscal.find((f) => f.cod === "65118");
eq(
  [f1.ncm, f1.cstClass, f1.regra, f1.ipi, f1.icms, f1.redBase, f1.st, f1.pisCofins, f1.cbs, f1.ibs, f1.custoNet],
  ["33061000", "200 / 200035", "Redução 60%", "0,00%", "25,00%", "0,00%", "1,5976", "0,00% / 0,00%", "0,360%", "0,040% + 0,000%", "5,1211"],
  "fiscal 65118 como no modelo",
);
const f3 = t.fiscal.find((f) => f.cod === "55044");
eq([f3.pisCofins, f3.cbs, f3.ibs], ["1,65% / 7,60%", "0,900%", "0,100% + 0,000%"], "fiscal 55044");
eq(t.ufDestino, "MG", "UF de destino da ST: a da filial");
// Os dois STs (spec 2026-12-10): `st` é o de saída; o de entrada vem do item, e o item de antes dele mostra 0.
eq([f1.st, f1.stEntrada], ["1,5976", "0,0000 (0,00%)"], "fiscal 65118: ST saída e ST entrada com o % (item de antes: 0)");

// ── 4. Resumo (cláusula 5) ──
const r = Object.fromEntries(t.resumo.map((x) => [x.indicador, x.valor]));
eq(r["Valor Total Bruto dos Produtos"], "R$ 25.366,95", "bruto");
eq(r["Total de ST de Saída Estimada no Pedido"], "R$ 3.663,05", "ST saída (o vlSt dos itens)");
eq(r["Total de ST de Entrada Estimada no Pedido"], "R$ 0,00", "ST entrada: itens de antes somam 0");
eq(r["Total Geral da NF-e (Produtos + ST + IPI)"], "R$ 29.030,00", "NF-e");
eq(r["Total de Bonificação (em unidades / valor equivalente)"], "50 un / R$ 361,03", "bonificação");
eq(r["Total de Verbas Comerciais Acordadas"], "R$ 107,54 (Desconto em boleto / NF de débito)", "verbas × (comprada + bonificada)");
eq(r["Prazo de Pagamento"], "28/42/56 dias", "prazo das condições");
eq(r["Tipo de Frete e Entrega"], "CIF – 5 dias úteis", "frete das condições");
eq(t.resumo.length, 9, "9 indicadores (com o ST de entrada, 10/12/2026)");

// ── 5. Local, data e foro ──
eq(t.localData, "CONTAGEM/MG, 03 de dezembro de 2026.", "local e data por extenso");
eq(t.foro, "CONTAGEM/MG", "foro: a cidade da filial");

// ── 6. Sem partes (API fora) e sem condições ──
const [semPartes] = montarTermos({ ...carrinho, condicoes: {} }, null, "", agora);
eq([semPartes.comprador.razaoSocial, semPartes.comprador.cnpj, semPartes.comprador.nome], ["[ ]", "[ ]", "[ ]"], "sem partes: [ ]");
eq(semPartes.fornecedor.razaoSocial, "[ ]", "fornecedor sem parte: [ ]");
eq(semPartes.localData, "[ ], 03 de dezembro de 2026.", "sem cidade: [ ] no local");
eq(semPartes.foro, "[ ]", "sem cidade: foro [ ]");
eq(semPartes.validade, "03/12/2026 a 31/12/2026", "sem condições: validade padrão");
eq([semPartes.fornecedor.representante, semPartes.resumo.find((x) => x.indicador === "Prazo de Pagamento")?.valor], ["[ ]", "[ ]"], "representante e prazo em branco");

// ── 7. Regime Simples e dois fornecedores, cada um com o seu número ──
const doisFornec = adicionarItens(carrinho, [
  item({ chave: "7|1@90001", codProd: 90001, codFornec: 902, fornecedor: "P&G", regimeSimples: true, qtdComprada: 10, custoCompra: 1 }),
]).carrinho;
const termos = montarTermos(doisFornec, PARTES, "GABRIEL", agora);
eq(termos.length, 2, "dois termos");
eq(termos.map((x) => x.numero), ["20261203-1405-F7-815", "20261203-1405-F7-902"], "um número por termo");
eq(termos[1].fornecedor.regime, "Simples Nacional", "regime S");
eq(termos[1].fornecedor.razaoSocial, "[ ]", "fornecedor sem cadastro: [ ]");

// Mesmo fornecedor e filial em dois cenários: números diferentes.
const doisCenarios = adicionarItens(carrinho, [item({ chave: "7|1@65118#c", cenario: { id: "2027", rotulo: "2027" }, qtdComprada: 1, custoCompra: 1 })]).carrinho;
const nums = montarTermos(doisCenarios, null, "", agora).map((x) => x.numero);
eq(new Set(nums).size, nums.length, "números distintos mesmo com fornecedor e filial iguais");

// ICMS sobre a CBS (spec 2026-12-17): o termo diz qual conta foi usada.
eq(t.icmsSobreCbs, "Sem ICMS sobre a CBS", "item sem o campo: sem ICMS sobre a CBS");
const [lei] = montarTermos(adicionarItens(CARRINHO_VAZIO, [item({ cenario: { id: "2027", rotulo: "2027", icmsSobreCbs: true } })]).carrinho, null, "", agora);
eq(lei.icmsSobreCbs, "Com ICMS sobre a CBS (lei MG)", "item com a lei: com ICMS sobre a CBS");

// ── 8. Documentos e endereço ──
eq(formatarDocumento("12345678901"), "123.456.789-01", "CPF");
eq(formatarDocumento("12.345.678/0001-90"), "12.345.678/0001-90", "já formatado");
eq(formatarDocumento("ABC"), "ABC", "outro formato: como veio");
eq(formatarDocumento(null), "[ ]", "nulo: [ ]");
eq(enderecoCompleto({ endereco: "RUA A", numero: null, bairro: null, cep: null, cidade: "BH", uf: "MG" }), "RUA A – BH/MG", "endereço parcial");

// ── 9. Revisão final I3: total do item em decimal exato (50 × 1,0045 = 50,225 → 50,23, como o TOTAL) ──
const [exato] = montarTermos(adicionarItens(CARRINHO_VAZIO, [item({ qtdComprada: 50, custoCompra: 1.0045 })]).carrinho, null, "", agora);
eq([exato.itens[0].totalBruto, exato.linhaTotal.totalBruto], ["50,23", "50,23"], "linha e TOTAL batem");

// ── 10. A verba do item: o %, os R$/un ou OS DOIS (Gabriel, 30/12/2026: "Mostrar as duas") ──
// Antes, com os dois, a linha mostrava só o %, e o TOTAL (que soma os dois) não se explicava. O caso é o do 44274.
const verbaDe = (s) => {
  const [termo] = montarTermos(adicionarItens(CARRINHO_VAZIO, [item({ qtdComprada: 1440, qtdBonificada: 72, custoCompra: 6.5, ...s })]).carrinho, null, "", agora);
  return [termo.itens[0].verba, termo.itens[0].baseVerba, termo.linhaTotal.verba];
};
const N = "\u00a0"; // espaço que não quebra: a linha só pode quebrar antes do "+"
eq(verbaDe({ verbaPct: 5, baseVerba: "GROSS", verbaFixa: 0.05, verbaUnit: 0.3595238095 }), [`5,00% +${N}R$${N}0,0500`, "GROSS", "R$ 543,60"], "termo: % e R$ juntos");
eq(verbaDe({ verbaPct: 5, baseVerba: "GROSS" }).slice(0, 2), ["5,00%", "GROSS"], "termo: só o %");
eq(verbaDe({ verbaFixa: 0.05 }).slice(0, 2), [`R$${N}0,0500`, "—"], "termo: só os R$, sem base");
eq(verbaDe({}).slice(0, 2), ["0,00%", "—"], "termo: nenhuma");
// Sell in e sell out (spec 2026-12-30-simulador-sell-in-e-sell-out): a soma, as partes e a base de cada uma.
eq(verbaDe({ verbaPct: 3, sellInPct: 2, baseVerba: "GROSS" }).slice(0, 2), [`5,00% (verba${N}3,00% +${N}sell${N}in${N}2,00%)`, "GROSS (sell in: NET)"], "termo: verba e sell in");
eq(verbaDe({ sellInPct: 2 }).slice(0, 2), [`2,00% (sell${N}in)`, "NET"], "termo: só sell in, sempre no NET");
eq(verbaDe({ sellOutPct: 1 }).slice(0, 2), [`1,00% (sell${N}out)`, "NET"], "termo: só sell out, sempre no NET");
eq(verbaDe({ verbaPct: 3, sellInPct: 2, sellOutPct: 1, baseVerba: "GROSS" })[1], "GROSS (sell in/out: NET)", "termo: a base das três partes");
// A regra é uma só, e o carrinho a usa com os formatos dele.
const formatos = { pct: (n) => `${n}%`, fixa: (n) => `R$${N}${n}/un`, nenhuma: "—" };
eq(textoDaVerba({ verbaPct: 5, verbaFixa: 0.05 }, formatos), `5% +${N}R$${N}0.05/un`, "carrinho: os dois");
eq(textoDaVerba({ verbaPct: 0, verbaFixa: 0 }, formatos), "—", "carrinho: nenhuma");
const fonte = (arquivo) => readFileSync(new URL(`../../../../client-new-kpi/components/simulador-preco/${arquivo}`, import.meta.url), "utf8");
eq(/textoDaVerba\(i,/.test(fonte("Carrinho.tsx")), true, "o carrinho usa a mesma regra do termo");
eq(/className="termo-num termo-verba">\{i\.verba\}/.test(fonte("TermoDeNegociacao.tsx")), true, "a coluna Verba do termo pode quebrar em duas linhas");

console.log(`sp35: ${conferencias} conferências, ${falhas} falha(s).`);
if (falhas > 0) process.exit(1);
