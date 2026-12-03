/**
 * sp30: qtd. negociada, qtd. bonificada e verba (R$/un) editáveis na grade (spec 2026-12-02-
 * simulador-compra-editavel-na-grade) — `client-new-kpi/lib/edicaoDaCompra.ts`.
 *
 * A grade grava nos MESMOS campos da Reforma que o quadro do produto (`ajuste.reforma`): editar num
 * aparece no outro. Sem banco e sem rede:
 *
 *   node --experimental-strip-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs \
 *     docs/rotinas/simulador-preco/validacao/sp30_compra_editavel_na_grade.mjs
 */
import { gravarBaseDaVerba, gravarCampoDaCompra, lerCampoDaCompra, travaDaCompra } from "@/lib/edicaoDaCompra.ts";
import { ajusteVazio } from "@/lib/simuladorPreco.ts";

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

// ── 1. A leitura do que se digita (a mesma do quadro) ───────────────────────────
eq(lerCampoDaCompra("100"), 100, "inteiro");
eq(lerCampoDaCompra("12,5"), 12.5, "vírgula decimal, fracionado vale");
eq(lerCampoDaCompra(""), null, "vazio = ausente");
eq(lerCampoDaCompra("  "), null, "só espaços = ausente");
eq(Number.isNaN(lerCampoDaCompra("abc")), true, "texto inválido");
eq(Number.isNaN(lerCampoDaCompra("-3")), true, "negativo não vale");

// ── 2. Gravar no ajuste da linha ──────────────────────────────────────────────
{
  const a = gravarCampoDaCompra(undefined, "qtdComprada", 100, 815);
  eq(a.reforma, { qtdComprada: 100, familia: 815 }, "qtd. negociada grava com a família do fornecedor");
  const b = gravarCampoDaCompra({ preco: "12" }, "verbaFixa", 0.5, 815);
  eq(b, { preco: "12", reforma: { verbaFixa: 0.5 } }, "verba grava sem mexer no custo; sem família (não é a negociada)");
  const c = gravarCampoDaCompra(a, "qtdBonificada", 10, 815);
  eq(c.reforma, { qtdComprada: 100, familia: 815, qtdBonificada: 10 }, "a bonificada soma ao que já havia");
  const d = gravarCampoDaCompra(c, "qtdBonificada", null, 815);
  eq(d.reforma, { qtdComprada: 100, familia: 815 }, "vazio apaga só aquele campo");
  const e = gravarCampoDaCompra({ reforma: { qtdComprada: 100, familia: 815 } }, "qtdComprada", null, 815);
  eq(ajusteVazio(e), true, "apagar a última edição deixa o ajuste vazio (a linha volta ao SQL)");
  const semFamilia = gravarCampoDaCompra(undefined, "qtdComprada", 50, null);
  eq(semFamilia.reforma, { qtdComprada: 50 }, "produto sem família conhecida: grava só a quantidade");
}

// ── 3. Célula bloqueada pelos totais da negociação ────────────────────────────
{
  const ajustes = {
    A: { reforma: { qtdComprada: 100, familia: 815 } },
    B: { reforma: { qtdComprada: 50, familia: 815, qtdBonificada: 7 } },
    C: { reforma: { qtdBonificada: 3, familia: 815 } }, // sem negociada: não participa
  };
  const totais = { 815: { bonificacao: 30, verba: 300 } };
  const tA = travaDaCompra("qtdBonificada", "A", ajustes, totais);
  eq(tA?.valor, 20, "bonificação total 30 ÷ 150 negociadas × 100 = 20 (bloqueada)");
  eq(typeof tA?.dica === "string" && tA.dica.includes("bonificação total"), true, "a dica diz de onde vem");
  eq(travaDaCompra("verbaFixa", "B", ajustes, totais)?.valor, 2, "verba total 300 ÷ 150 = 2 por unidade");
  eq(travaDaCompra("qtdBonificada", "C", ajustes, totais), null, "sem negociada: não participa, a célula fica livre");
  eq(travaDaCompra("qtdComprada", "A", ajustes, totais), null, "a negociada nunca bloqueia");
  eq(travaDaCompra("qtdBonificada", "A", ajustes, {}), null, "sem total: livre");
  eq(travaDaCompra("verbaFixa", "A", ajustes, { 815: { bonificacao: 30 } }), null, "só a bonificação total: a verba fica livre");
}

// ── 4. Verba % e base da verba na grade (spec 2026-12-03-simulador-verba-percentual-na-grade) ──
{
  const a = gravarCampoDaCompra(undefined, "verbaPct", 5, 815);
  eq(a.reforma, { verbaPct: 5 }, "verba % grava no mesmo campo do quadro, sem família");
  const b = gravarBaseDaVerba(a, "GROSS");
  eq(b.reforma, { verbaPct: 5, baseVerba: "GROSS" }, "a base grava junto, sem mexer na verba %");
  eq(gravarBaseDaVerba(b, "NET").reforma, { verbaPct: 5, baseVerba: "NET" }, "trocar a base");
  eq(gravarBaseDaVerba(b, null).reforma, { verbaPct: 5 }, "vazio apaga a base (sem padrão: volta a pedir a escolha)");
  eq(gravarBaseDaVerba({ preco: "12" }, "NET"), { preco: "12", reforma: { baseVerba: "NET" } }, "base não mexe no custo");
  eq(ajusteVazio(gravarBaseDaVerba(undefined, "NET")), true, "a base sozinha não é simulação (como no quadro)");
  eq(ajusteVazio(gravarCampoDaCompra(a, "verbaPct", null, 815)), true, "apagar a verba % deixa o ajuste vazio");
  const ajustes = { B: { reforma: { qtdComprada: 50, familia: 815, verbaPct: 5, baseVerba: "NET" } } };
  eq(travaDaCompra("verbaPct", "B", ajustes, { 815: { verba: 300 } }), null, "a verba total trava só a fixa: a % fica livre");
}

console.log(falhas === 0
  ? `sp30: ${conferencias} conferências, todas passaram.`
  : `sp30: ${falhas} de ${conferencias} conferências FALHARAM.`);
process.exit(falhas === 0 ? 0 : 1);
