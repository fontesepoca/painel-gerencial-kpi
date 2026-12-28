/**
 * sp95: o ST de cada item no carrinho (spec docs/superpowers/specs/2026-12-22-simulador-st-por-item-design.md).
 * Duas colunas, em R$ do item inteiro: o ST de ENTRADA, que já está no custo, e o de SAÍDA, que soma no total a
 * pagar. A conta é a do resumo do termo, item por item. Sem banco e sem rede:
 *
 *   node --experimental-strip-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs \
 *     docs/rotinas/simulador-preco/validacao/sp95_st_por_item.mjs
 */
import { readFileSync } from "node:fs";
import { percentualDe, stDoItem, totaisDoTermo, totalBrutoDoItem } from "@/lib/carrinho.ts";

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
const ok = (condicao, descricao) => eq(!!condicao, true, descricao);

// ── 1. A conta de cada item (filial 7, lidos na tela em 22/12/2026) ──
const osDois = { qtdComprada: 100, qtdBonificada: 0, custoCompra: 5.534417, vlSt: 0.874015, vlStEntrada: 0.842017 }; // 53223
const soSaida = { qtdComprada: 10, qtdBonificada: 0, custoCompra: 7.125056, vlSt: 0.978385, vlStEntrada: 0 }; // 66633
eq(stDoItem(osDois), { entrada: 84.2017, saida: 87.4015 }, "53223: qtd. × cada ST, sem arredondar");
eq(stDoItem(soSaida), { entrada: 0, saida: 9.78385 }, "66633: só o de saída");
eq(stDoItem({ ...osDois, qtdBonificada: 50 }), stDoItem(osDois), "a bonificada não entra");
eq(stDoItem({ ...osDois, qtdComprada: 0 }), { entrada: 0, saida: 0 }, "sem quantidade: zero");
eq(stDoItem({ qtdComprada: 3, vlSt: 0.1, vlStEntrada: 0.2 }), { entrada: 0.6, saida: 0.3 }, "decimal exato: 3 × 0,1 é 0,3");

// ── 2. O item de antes de 10/12/2026 não tem o ST de entrada: não é zero, é desconhecido ──
const { vlStEntrada: _fora, ...antigo } = osDois;
eq(stDoItem(antigo), { entrada: null, saida: 87.4015 }, "item antigo: entrada nula");

// ── 3. O % é sobre o total bruto do item, a base do resumo ──
eq(percentualDe(stDoItem(osDois).entrada, totalBrutoDoItem(osDois)).toFixed(2), "15.21", "53223: 15,21%, a alíquota da grade");
eq(percentualDe(stDoItem(osDois).saida, totalBrutoDoItem(osDois)).toFixed(1), "15.8", "53223: 15,8% de saída");
eq(percentualDe(stDoItem(soSaida).saida, totalBrutoDoItem(soSaida)).toFixed(1), "13.7", "66633: 13,7%, o do resumo de hoje");

// ── 4. A soma dos itens é a do resumo ──
const totais = totaisDoTermo([osDois, soSaida]);
const soma = (campo) => Number([osDois, soSaida].reduce((s, i) => s + stDoItem(i)[campo], 0).toFixed(6));
eq(soma("entrada"), totais.totalStEntrada, "a coluna ST entrada fecha com o resumo");
eq(soma("saida"), totais.totalSt, "a coluna ST saída fecha com o resumo");

// ── 5. As ligações na tela ──
const ler = (c) => readFileSync(new URL(`../../../../${c}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const carrinho = ler("client-new-kpi/components/simulador-preco/Carrinho.tsx");
const trecho = (ini, fim) => carrinho.slice(carrinho.indexOf(ini), carrinho.indexOf(fim, carrinho.indexOf(ini)));
const cabecalho = trecho("<thead>", "</thead>");
const linha = trecho("function LinhaDoItem", "\n}\n");
const rodape = trecho("<tfoot>", "</tfoot>");
ok(/Total bruto[\s\S]*ST entrada[\s\S]*ST saída/.test(cabecalho), "as duas colunas vêm depois do Total bruto");
ok(/stDoItem\(i\)/.test(linha), "a linha usa a conta do lib");
ok(/totalStEntrada[\s\S]*totais\.totalSt\)/.test(rodape), "a linha Total usa os totais do resumo, não a soma dos arredondados");
// Um valor na casa do milhão não quebra em "R$" e número (visto na tela em 22/12/2026).
ok(/const TD_NUM = cn\(TD, "tabular whitespace-nowrap text-right"\)/.test(carrinho), "o número não quebra em duas linhas");
// Uma célula por coluna, contando o colSpan: cabeçalho, item e Total.
const colunas = (t, marca) =>
  [...t.matchAll(new RegExp(`<(?:${marca})\\b[^>]*?(?:colSpan=\\{(\\d+)\\})?[^>]*?>`, "g"))].reduce((s, m) => {
    const vao = m[0].match(/colSpan=\{(\d+)\}/);
    return s + (vao ? Number(vao[1]) : 1);
  }, 0);
eq(colunas(cabecalho, "th"), 11, "cabeçalho: 11 colunas");
eq(colunas(linha, "td|CelulaDoSt"), 11, "linha do item: 11 células");
eq(colunas(rodape, "td"), 11, "linha Total: 11 células");

console.log(falhas === 0 ? `sp95: ${conferencias} conferências, todas passaram.` : `sp95: ${falhas} de ${conferencias} falharam.`);
process.exit(falhas === 0 ? 0 : 1);
