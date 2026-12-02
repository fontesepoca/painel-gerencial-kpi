/**
 * sp29: a CASCATA do quadro simplificado (spec 2026-12-02-simulador-quadro-simplificado; plano,
 * Tarefa 1) — `cascataDoPreco` em `client-new-kpi/lib/cascataDoPreco.ts`.
 *
 * A cascata não faz conta nova: reorganiza o `ReformaDaLinha` calculado (o mesmo que o modo
 * auditoria mostra) em 1. Custo → 2. Formação → 3. Por fora → Resultado, e TEM DE FECHAR: a soma das
 * linhas de cada etapa dá o subtotal, e o resultado é o preço depois da reforma. Sem banco e sem rede:
 *
 *   node --experimental-strip-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs \
 *     docs/rotinas/simulador-preco/validacao/sp29_cascata_do_preco.mjs
 */
import { cascataDoPreco } from "@/lib/cascataDoPreco.ts";
import { calcular } from "@/lib/simuladorPreco.ts";
import { chaveRtcDoProduto, reformaDaLinha } from "@/lib/reformaDaLinha.ts";
import { MOTIVO_SEM_PRECO } from "@/lib/precoReforma.ts";
import { escalaParaCaber } from "@/lib/formato.ts";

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
function perto(obtido, esperado, descricao, tolerancia = 1e-6) {
  conferencias++;
  if (typeof obtido !== "number" || Math.abs(obtido - esperado) > tolerancia) {
    falhas++;
    console.log(`FALHA  ${descricao}\n       esperado ${esperado}, veio ${obtido}`);
  }
}

// ── A linha de teste: a mesma base da sp21 ─────────────────────────────────────
const PC = {
  percIpi: 0, percIcmsEnt: 12, percBaseRedEnt: 0, perPis: 0, perCofins: 0,
  percFreteFob: 0, percCbs: 0.9, margem: 21.5, percIcmsSaid: 12,
};
const produto = (troca = {}) => ({ ncm: "33051000", cst: "000", cClassTrib: "000001", simplesNacional: "N", ...troca });
const aliquotaDe = (p, reducao = 0) => ({
  ncm: "33051000", cst: "000", cClassTrib: "000001", estado: "CALCULADO",
  cbs: { aliquota: 0.9, reducao }, ibsUf: { aliquota: 0.1, reducao }, ibsMun: { aliquota: 0.05, reducao },
  fundamento: null, erro: null, ...(p.cst !== "000" ? { cst: p.cst } : {}),
});
/** O ReformaDaLinha calculado, pela mesma porta da tela (`reformaDaLinha`). */
function reforma({ pc = PC, preco = 10, st = 0, campos = {}, cenario = "2027", prod = produto(), reducao = 0 } = {}) {
  const p = prod;
  const ctx = {
    cenario, mudancas: {}, creditoSimples: 0,
    porChave: new Map([[chaveRtcDoProduto(p), aliquotaDe(p, reducao)]]),
    carregando: false, disponivel: true,
  };
  const r = reformaDaLinha({ produto: p, linha: calcular(preco, pc, st), percentuais: pc, st, campos }, ctx);
  if (r.caso !== "calculado") throw new Error(`não calculou: ${r.caso}`);
  return r;
}
const porId = (c) => Object.fromEntries(c.linhas.map((l) => [l.id, l]));
const v = (c, id) => porId(c)[id]?.valor ?? 0;

/** A cascata fecha: cada etapa dá o subtotal, e o resultado é o preço depois da reforma. */
function confereQueFecha(r, nome) {
  const c = cascataDoPreco(r);
  perto(v(c, "custoCompra") + v(c, "ipiFrete") + v(c, "bonificacao") + v(c, "verba") + v(c, "creditos"),
    v(c, "custoLiquido"), `${nome}: 1. Custo fecha no custo líquido`);
  perto(v(c, "custoLiquido") + v(c, "margem") + v(c, "icmsSaida") + v(c, "pisCofinsSaida"),
    v(c, "precoBase"), `${nome}: 2. Formação fecha no preço base`);
  perto(v(c, "precoBase") + v(c, "cbsIbs") + v(c, "st"), v(c, "precoVenda"), `${nome}: 3. Por fora fecha no preço de venda`);
  perto(c.precoVenda, r.resultado.precoNovo, `${nome}: o preço de venda é o preço depois da reforma`, 0);
  const cred = porId(c).creditos;
  perto((cred.detalhes ?? []).reduce((s, d) => s + (d.valor ?? 0), 0), cred.valor, `${nome}: os detalhes dos créditos somam a linha`);
  const fora = porId(c).cbsIbs;
  perto((fora.detalhes ?? []).reduce((s, d) => s + (d.valor ?? 0), 0), fora.valor, `${nome}: CBS + IBS = a soma do detalhe`);
  return c;
}

// ── 1. A linha base: ordem, linhas condicionais e o fechamento ──────────────────
{
  const c = confereQueFecha(reforma(), "base");
  eq(c.linhas.map((l) => l.id),
    ["custoCompra", "bonificacao", "verba", "creditos", "custoLiquido", "margem", "icmsSaida", "precoBase", "cbsIbs", "st", "precoVenda"],
    "base: a ordem da planilha; sem IPI/frete (zero) e sem PIS/COFINS de saída (inativo em 2027)");
  eq(porId(c).bonificacao.valor, 0, "a bonificação aparece mesmo zerada (Gabriel, 02/12/2026)");
  eq(c.linhas.map((l) => l.etapa).filter((e, i, a) => a.indexOf(e) === i), ["custo", "formacao", "porFora", "resultado"],
    "as quatro etapas, em ordem");
  eq(c.motivoSemPreco, null, "base: com preço");
  const cred = porId(c).creditos;
  perto(cred.aliquota, (-cred.valor / reforma().resultado.precoMedio) * 100, "alíquota dos créditos = créditos ÷ preço médio (a conferir pelo Gabriel)");
}

// ── 2. Tudo ligado: bonificação, verba NET, IPI, frete e PIS/COFINS ativo (2026) ─
{
  const pc = { ...PC, percIpi: 10, percFreteFob: 2, perPis: 1.65, perCofins: 7.6 };
  const r = reforma({ pc, st: 2, cenario: "2026", campos: { qtdComprada: 100, qtdBonificada: 10, verbaPct: 5, baseVerba: "NET", verbaFixa: 0.1 } });
  const c = confereQueFecha(r, "tudo ligado (NET)");
  eq(["ipiFrete", "pisCofinsSaida"].every((id) => porId(c)[id]), true, "IPI/frete e PIS/COFINS de saída aparecem quando ≠ 0");
  eq(porId(c).bonificacao.valor < 0, true, "a bonificação reduz o custo (preço médio < custo)");
  eq(porId(c).verba.valor < 0, true, "a verba reduz o custo");
  confereQueFecha(reforma({ pc, cenario: "2026", campos: { qtdComprada: 100, qtdBonificada: 10, verbaPct: 5, baseVerba: "GROSS" } }), "verba GROSS");
}

// ── 3. Simples e CST sem crédito ─────────────────────────────────────────────
{
  confereQueFecha(reforma({ prod: produto({ simplesNacional: "S" }) }), "Simples");
  confereQueFecha(reforma({ reducao: 60 }), "redução de 60%");
  const isento = confereQueFecha(reforma({ prod: produto({ cst: "400" }) }), "CST 400 (sem crédito, não tributa a saída)");
  eq([v(isento, "cbsIbs"), porId(isento).creditos.detalhes.find((d) => d.id === "credCbs").valor], [0, -0],
    "CST 400: sem CBS/IBS por fora e sem crédito de CBS");
}

// ── 4. Sem preço: nada lança, sem resultado, com o motivo ────────────────────
{
  const c = cascataDoPreco(reforma({ pc: { ...PC, margem: 90 } }));
  eq(c.precoVenda, null, "índice ≤ 0: sem preço de venda");
  eq(c.motivoSemPreco, MOTIVO_SEM_PRECO.indice, "o motivo é o de hoje");
  eq(c.linhas.some((l) => l.id === "precoVenda"), false, "sem a linha do resultado");
  const sv = cascataDoPreco(reforma({ campos: { verbaPct: 5 } }));
  eq(sv.motivoSemPreco, MOTIVO_SEM_PRECO.baseVerba, "verba % sem base: o motivo da base");
}

// ── 5. A fonte encolhe quando o número não cabe na coluna (Gabriel, 02/12/2026: "o % se corta") ──
{
  eq(escalaParaCaber("19,83%", 7), 1, "cabe: tamanho normal");
  eq(escalaParaCaber("(119,83)%", 7), 7 / 9, "2 caracteres a mais: encolhe na proporção");
  eq(escalaParaCaber("(1.234.567,8901)%", 7), 0.65, "muito maior: para no mínimo legível (65%)");
  eq(escalaParaCaber("", 7), 1, "vazio: normal");
}

console.log(falhas === 0
  ? `sp29: ${conferencias} conferências, todas passaram.`
  : `sp29: ${falhas} de ${conferencias} conferências FALHARAM.`);
process.exit(falhas === 0 ? 0 : 1);
