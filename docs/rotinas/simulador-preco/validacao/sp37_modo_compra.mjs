/**
 * sp37: o modo Compra do simulador (spec 2026-12-03-simulador-modo-compra) — as edições da compra
 * ficam separadas da simulação salva, e o "Importar simulação" copia uma salva para elas.
 *
 * Rodar da raiz do repositório:
 *   node --experimental-strip-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs \
 *     docs/rotinas/simulador-preco/validacao/sp37_modo_compra.mjs
 */
import {
  COMPRA_VAZIA,
  edicoesNaCompra,
  importarSimulacao,
  simulacoesParaImportar,
} from "@/lib/modoCompra.ts";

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

const salvas = {
  consultas: {
    "7|1": { "49555|1": { preco: "10" }, "65118|1": { reforma: { qtdComprada: 100 } } },
    "12|3": { "49555|1": { preco: "11" } },
    "15|1": {},
  },
  novos: [],
  totais: { "7|1": { "815": { verbaTotal: 500 } }, "27|2": { "815": { verbaTotal: 100 } } },
};
const naTela = [
  { codFilial: "7", numRegiao: 1, nome: "MINAS GERAIS" },
  { codFilial: "15", numRegiao: 1, nome: null },
  { codFilial: "27", numRegiao: 2, nome: "NORTE" },
];

// ── 1. O que dá para importar: só as filiais e regiões da tela, com algo salvo ──
eq(simulacoesParaImportar(naTela, salvas), [
  { consulta: "7|1", codFilial: "7", numRegiao: 1, nomeRegiao: "MINAS GERAIS", produtos: 2, comTotais: true },
  { consulta: "27|2", codFilial: "27", numRegiao: 2, nomeRegiao: "NORTE", produtos: 0, comTotais: true },
], "F7 com 2 produtos e totais; F27 só com totais; F15 vazia e F12 fora da tela não entram");
eq(simulacoesParaImportar(naTela, { consultas: {}, novos: [] }), [], "nada salvo: lista vazia");

// ── 2. Importar copia para as edições da compra daquela filial e região ──
const importada = importarSimulacao(COMPRA_VAZIA, salvas, "7|1");
eq(importada.ajustes["7|1"], salvas.consultas["7|1"], "as edições salvas da F7 viram as da compra");
eq(importada.totais["7|1"], salvas.totais["7|1"], "os totais da negociação vêm junto");
eq(Object.keys(importada.ajustes), ["7|1"], "só a filial e região escolhida");
// Copia, não liga: mexer na compra depois não pode mexer na salva.
importada.ajustes["7|1"]["49555|1"].preco = "99";
eq(salvas.consultas["7|1"]["49555|1"].preco, "10", "a simulação salva não muda quando a compra muda");

// Importar por cima substitui só aquela consulta; a outra fica.
const compra = { ajustes: { "7|1": { "1|1": { preco: "1" } }, "27|2": { "2|1": { preco: "2" } } }, totais: {} };
const porCima = importarSimulacao(compra, salvas, "27|2");
eq(porCima.ajustes["27|2"], {}, "F27 sem edições salvas: a compra dela fica vazia");
eq(porCima.totais["27|2"], salvas.totais["27|2"], "e com os totais dela");
eq(porCima.ajustes["7|1"], { "1|1": { preco: "1" } }, "a outra filial da compra não muda");

// ── 3. Quantas edições a compra tem numa consulta (para perguntar antes de substituir) ──
eq(edicoesNaCompra(compra, "7|1"), 1, "1 produto editado");
eq(edicoesNaCompra({ ajustes: {}, totais: { "7|1": { "815": {}, "900": {} } } }, "7|1"), 2, "2 famílias com totais contam");
eq(edicoesNaCompra(COMPRA_VAZIA, "7|1"), 0, "compra vazia: 0");

console.log(`sp37: ${conferencias} conferências, ${falhas} falha(s).`);
if (falhas > 0) process.exitCode = 1;
