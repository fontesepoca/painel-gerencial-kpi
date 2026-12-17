/**
 * sp28: VÁRIAS FILIAIS no front (spec 2026-12-01-simulador-varias-filiais; plano, Tarefa 5).
 *
 * Cada linha da grade é produto × filial. As edições e os totais da negociação continuam
 * guardados por consulta (`filial|região`, a chave de hoje); cada linha lê e grava na consulta
 * da SUA filial. A tela trabalha com a "chave na tela" (`7|90@49555|10`), que junta as duas.
 * Sem banco e sem rede:
 *
 *   node --experimental-strip-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs \
 *     docs/rotinas/simulador-preco/validacao/sp28_varias_filiais_no_front.mjs
 */
import {
  ajustesDasConsultas,
  achatarNaTela,
  chaveNaTela,
  consultaDaLinha,
  lerChaveNaTela,
} from "@/lib/rascunhoSimulacao.ts";
import { codigosSimulados, filialInicialDoNovo, linhasPorFilial, motivoParaNaoConsultar } from "@/lib/filtroSimulador.ts";
import { camposEfetivosDaConsulta } from "@/lib/totaisDaNegociacao.ts";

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

const regioes = [{ codFilial: "7", numRegiao: 90 }, { codFilial: "27", numRegiao: 12 }];

// ── 1. A consulta de cada linha e a chave na tela ──────────────────────────────
eq(consultaDaLinha("27", regioes), "27|12", "a linha da F27 é da consulta 27|12");
eq(consultaDaLinha("7", regioes), "7|90", "a linha da F7 é da consulta 7|90");
eq(consultaDaLinha("24", regioes), null, "filial fora da resposta: sem consulta");
eq(consultaDaLinha(null, regioes), null, "linha sem filial: sem consulta");
eq(chaveNaTela("7|90", "49555|10#1"), "7|90@49555|10#1", "a chave na tela junta consulta e linha");
eq(lerChaveNaTela("7|90@49555|10#1"), { consulta: "7|90", linha: "49555|10#1" }, "e se desfaz");
eq(lerChaveNaTela("49555|10"), null, "chave sem consulta (produto novo): nula");

// ── 2. Mesmo produto, filiais diferentes: as edições não se misturam ───────────
{
  // Sem o salvo desde 17/12/2026: as duas filiais leem só o rascunho.
  const rascunhos = { "7|90": { "49555|10": { preco: "12" } }, "27|12": { "49555|10": { preco: "15" } } };
  const porConsulta = ajustesDasConsultas(rascunhos, ["7|90", "27|12"]);
  eq(porConsulta["7|90"]["49555|10"].preco, "12", "F7 lê o rascunho dela");
  eq(porConsulta["27|12"]["49555|10"].preco, "15", "F27 lê o rascunho dela, não o da F7");
  eq(ajustesDasConsultas({ "7|90": rascunhos["7|90"] }, ["27|12"]), { "27|12": {} }, "F27 sem edição: vazia, mesmo com a F7 editada");
  eq(Object.keys(achatarNaTela(porConsulta)).sort(), ["27|12@49555|10", "7|90@49555|10"],
    "na tela, o mesmo produto tem duas chaves, uma por filial");
  eq(ajustesDasConsultas(rascunhos, ["7|90", "7|90"]), { "7|90": { "49555|10": { preco: "12" } } },
    "consulta repetida: uma só");
}

// ── 3. "Ver só os simulados": a união das filiais, sem repetir ────────────────
{
  const porConsulta = {
    "7|90": { "49555|10": {}, "100|-": {} },
    "27|12": { "49555|10": {}, "200|3": {} },
  };
  eq(codigosSimulados(achatarNaTela(porConsulta)), ["100", "200", "49555"],
    "os códigos simulados das duas filiais, sem repetir");
}

// ── 4. Totais da negociação: a mesma família em F7 e F27 não se soma ──────────
{
  const aj = (reforma) => ({ reforma });
  const porConsulta = {
    "7|90": { A: aj({ qtdComprada: 100, familia: 815 }), B: aj({ qtdComprada: 50, familia: 815 }) },
    "27|12": { A: aj({ qtdComprada: 50, familia: 815 }) },
  };
  const totais = { "7|90": { 815: { bonificacao: 30 } }, "27|12": {} };
  const f7 = camposEfetivosDaConsulta(porConsulta["7|90"], totais["7|90"]);
  const f27 = camposEfetivosDaConsulta(porConsulta["27|12"], totais["27|12"]);
  eq([f7.A?.qtdBonificada, f7.B?.qtdBonificada], [20, 10], "os 30 un da F7 se dividem só entre os produtos da F7 (100 e 50)");
  eq(f27.A?.qtdBonificada ?? 0, 0, "a F27, sem total, não recebe parte do total da F7");
}

// ── 5. As alíquotas da Receita por filial: cada linha só na sua filial ─────────
{
  const p = (codProd, codFilial) => ({ codProd, codFilial });
  const grupos = linhasPorFilial([p("1", "7"), p("1", "27"), p("2", "7"), p("3", null)]);
  eq(Object.keys(grupos), ["7", "27"], "um grupo por filial, na ordem em que aparecem; sem filial fica fora");
  eq(grupos["7"].map((x) => x.codProd), ["1", "2"], "a F7 leva as linhas da F7");
  eq(grupos["27"].map((x) => x.codProd), ["1"], "a F27 leva só a dela");
}

// ── 6. A revisão final (01/12/2026) ──────────────────────────────────────────
{
  const f = (n) => ({ filiais: Array.from({ length: n }, (_, i) => String(i + 1)), fornecedores: [{}] });
  eq(motivoParaNaoConsultar(f(0)), "Escolha ao menos uma filial.", "nenhuma filial: Consultar desligado");
  eq(motivoParaNaoConsultar(f(10)), null, "10 filiais: pode consultar");
  eq(motivoParaNaoConsultar(f(11)), "Mais de 10 filiais: divida a consulta.", "11 filiais: o teto da API também na tela");
  eq(motivoParaNaoConsultar({ filiais: ["7"], fornecedores: [] }), "Escolha ao menos um fornecedor.", "sem fornecedor");
  eq(filialInicialDoNovo("27", ["7", "27"]), "27", "produto novo reaberto: a filial dele, se está na consulta");
  eq(filialInicialDoNovo("27", ["7"]), "7", "a filial dele fora da consulta: a 1ª da consulta, e não a escondida");
  eq(filialInicialDoNovo(undefined, ["7", "27"]), "7", "produto novo do zero: a 1ª da consulta");
  eq(filialInicialDoNovo("27", []), "27", "sem consulta: mantém a que tinha");
  eq(filialInicialDoNovo(undefined, []), "", "sem consulta e sem filial: vazia");
}

console.log(falhas === 0
  ? `sp28: ${conferencias} conferências, todas passaram.`
  : `sp28: ${falhas} de ${conferencias} conferências FALHARAM.`);
process.exit(falhas === 0 ? 0 : 1);
