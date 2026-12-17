/**
 * sp13: a simulação sem o "Salvar simulação" (spec 2026-12-17-simulador-sem-salvar-simulacao,
 * que revê a 2026-11-23-simulador-salvar-limpar).
 *
 * As edições da tabela, os totais da negociação e os produtos novos vivem só num RASCUNHO, na
 * memória da aba: nada vai ao navegador, e o F5 perde tudo (com o aviso antes). Quem quer guardar
 * passa ao modo Compra e põe no carrinho. O que estava salvo no navegador é apagado ao abrir a tela.
 *
 * Seção 1: a lógica pura. Seção 2: a limpeza das chaves antigas, com um armazenamento de mentira.
 * Seção 3: guarda de código — o Salvar e a gravação da simulação no navegador não voltam.
 *
 *   node --experimental-strip-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs \
 *     docs/rotinas/simulador-preco/validacao/sp13_rascunho_sem_salvar.mjs
 */
import { existsSync, readFileSync } from "node:fs";
import {
  ajustesNaTela,
  apagarSimulacoesAntigas,
  contarPendencias,
  trocarAjuste,
} from "@/lib/rascunhoSimulacao.ts";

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

// ── 1. O rascunho é a única fonte ─────────────────────────────────────────────
eq(ajustesNaTela({ c: { a: { preco: "9" } } }, "c"), { a: { preco: "9" } }, "a tela mostra o rascunho da consulta");
eq(ajustesNaTela({}, "c"), {}, "consulta sem edição: vazio");
eq(ajustesNaTela({ c: { a: { preco: "9" } } }, null), {}, "sem consulta na tela: vazio");

// O contador do aviso ao sair: as linhas do rascunho, comparadas com o nada.
eq(contarPendencias({}, {}), 0, "sem edição: nada pendente");
eq(contarPendencias({}, { c: { a: { preco: "1" } } }), 1, "uma linha editada: 1");
eq(contarPendencias({}, { c: { a: { preco: "1" } }, d: { x: { st: "2" }, y: { preco: "3" } } }), 3, "linhas de duas consultas: somam");
eq(contarPendencias({}, { c: {} }), 0, "consulta que ficou vazia (desfez tudo): 0");
{
  // Editar e desfazer volta o contador a zero: o ajuste vazio apaga a linha.
  const editada = trocarAjuste({}, "a", { preco: "5" });
  const desfeita = trocarAjuste(editada, "a", undefined);
  eq(contarPendencias({}, { c: editada }), 1, "editou: 1");
  eq(contarPendencias({}, { c: desfeita }), 0, "desfez: 0");
}
// Os totais da negociação: o mesmo formato, a mesma conta.
eq(contarPendencias({}, { c: { 815: { verba: 1 }, 900: { bonificacao: 2 } } }), 2, "totais: duas famílias, 2");

// ── 2. As simulações salvas antes de 17/12/2026 são apagadas ao abrir a tela ──
function armazenamento(inicial) {
  const dados = new Map(Object.entries(inicial));
  return {
    get length() { return dados.size; },
    key: (i) => [...dados.keys()][i] ?? null,
    removeItem: (k) => { dados.delete(k); },
    chaves: () => [...dados.keys()].sort(),
  };
}
{
  const a = armazenamento({
    "epoca:simulador-preco:v1:Epoca:144": "{}",
    "epoca:simulador-preco:v1:MinasRural:144": "{}",
    "epoca:simulador-preco:v1:Epoca:2001": "{}",
    "epoca:simulador-preco:carrinho:v1:Epoca:144": "{}",
    "epoca:dre:ordem:v2:Epoca:padrao": "[]",
    "outra-coisa": "x",
  });
  eq(apagarSimulacoesAntigas(a), 3, "apaga as três simulações (duas bases, duas matrículas)");
  eq(
    a.chaves(),
    ["epoca:dre:ordem:v2:Epoca:padrao", "epoca:simulador-preco:carrinho:v1:Epoca:144", "outra-coisa"],
    "o carrinho, a ordem do DRE e o resto ficam",
  );
  eq(apagarSimulacoesAntigas(a), 0, "na segunda vez, nada a apagar");
}
eq(apagarSimulacoesAntigas(armazenamento({})), 0, "navegador vazio: 0");
{
  const bloqueado = { get length() { throw new Error("SecurityError"); }, key: () => null, removeItem: () => {} };
  eq(apagarSimulacoesAntigas(bloqueado), 0, "armazenamento bloqueado: não quebra a tela");
}

// ── 3. Guarda: o Salvar e a simulação no navegador não voltam ──────────────────
{
  const raiz = new URL("../../../../client-new-kpi/", import.meta.url);
  const ler = (f) => (existsSync(new URL(f, raiz)) ? readFileSync(new URL(f, raiz), "utf8") : "");
  const pagina = ler("app/simulador-preco/page.tsx");
  const barra = ler("components/simulador-preco/BarraDeAcoes.tsx");
  const quadro = ler("components/simulador-preco/QuadroLimpar.tsx");
  const lib = ler("lib/rascunhoSimulacao.ts");

  eq(pagina !== "" && barra !== "" && quadro !== "" && lib !== "", true, "os arquivos existem");
  eq(existsSync(new URL("hooks/useSimulacaoGuardada.ts", raiz)), false, "o useSimulacaoGuardada saiu");
  eq(/useSimulacaoGuardada|chaveDaSimulacao/.test(pagina + barra + lib + ler("lib/chavesPorBase.ts")), false,
    "ninguém mais lê nem grava a simulação guardada");
  eq(/Salvar simula/.test(pagina + barra), false, "o botão \"Salvar simulação\" saiu");
  eq(/onSalvar|motivoSemSalvar/.test(pagina + barra), false, "as props do Salvar saíram");
  eq(/localStorage|sessionStorage|indexedDB/.test(pagina), false, "a página não toca o armazenamento do navegador");
  eq(/apagarSimulacoesAntigas\(/.test(pagina), true, "a página apaga as simulações antigas ao abrir");
  eq(/salvarRascunhos|juntarChavesAntigas|limparSimulacao|contarPendenciasDeNovos/.test(pagina + lib), false,
    "as funções do salvo saíram");
  eq(barra.includes("Descartar edições"), true, "o \"⋯\" tem o \"Descartar edições\"");
  eq(quadro.includes("Descartar edições"), true, "o quadro se chama \"Descartar edições\"");
  eq(/deste navegador|Limpar simula|nada guardado/.test(barra + quadro), false, "nenhum texto fala em apagar do navegador nem em \"guardado\"");
  eq(/edição na simulação|edições na simulação/.test(pagina + barra), true, "o contador diz \"N edições na simulação\"");
}

console.log(falhas === 0
  ? `sp13: ${conferencias} conferências, todas passaram.`
  : `sp13: ${falhas} de ${conferencias} conferências FALHARAM.`);
process.exit(falhas === 0 ? 0 : 1);
