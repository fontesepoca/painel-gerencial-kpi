/**
 * sp18: a simulação salva passa a ser guardada por filial + região, sem o fornecedor
 * (spec 2026-11-24-simulador-varios-fornecedores).
 *
 * Desde 17/12/2026 (spec 2026-12-17-simulador-sem-salvar-simulacao) nada é salvo no navegador, e a
 * junção das chaves antigas `filial|região|fornecedor` saiu junto: fica só a chave da consulta,
 * que o rascunho continua usando.
 *
 *   node --experimental-strip-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs \
 *     docs/rotinas/simulador-preco/validacao/sp18_chave_sem_fornecedor.mjs
 */
import { chaveDaConsulta } from "@/lib/rascunhoSimulacao.ts";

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

eq(chaveDaConsulta("7", 90), "7|90", "a chave é filial|região");


console.log(falhas === 0
  ? `sp18: ${conferencias} conferências, todas passaram.`
  : `sp18: ${falhas} de ${conferencias} conferências FALHARAM.`);
process.exit(falhas === 0 ? 0 : 1);
