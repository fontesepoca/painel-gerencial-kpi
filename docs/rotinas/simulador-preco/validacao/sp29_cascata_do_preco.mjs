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
function reforma({ pc = PC, preco = 10, st = 0, campos = {}, cenario = "2027", prod = produto(), reducao = 0, netDigitado, icmsSobreCbs = false } = {}) {
  const p = prod;
  const ctx = {
    cenario, mudancas: {}, creditoSimples: 0, icmsSobreCbs,
    porChave: new Map([[chaveRtcDoProduto(p), aliquotaDe(p, reducao)]]),
    carregando: false, disponivel: true,
  };
  const r = reformaDaLinha({ produto: p, linha: calcular(preco, pc, st, netDigitado), percentuais: pc, st, campos }, ctx);
  if (r.caso !== "calculado") throw new Error(`não calculou: ${r.caso}`);
  return r;
}
const porId = (c) => Object.fromEntries(c.linhas.map((l) => [l.id, l]));
const v = (c, id) => porId(c)[id]?.valor ?? 0;

/**
 * Base × taxa = valor (Gabriel, 07/12/2026): em toda linha com base, a conta da tela confere com o
 * valor — × e ÷ pela taxa em %, + pela taxa em R$. CBS e IBS por fora arredondam a 4 casas (eram 2, a
 * Receita), então ali a tolerância é de meia casa (0,00005); no resto, a conta é a mesma.
 */
function confereAConta(c, nome) {
  for (const l of c.linhas) {
    if (l.taxas.length === 0 || l.valor === null) continue;
    let conta = l.base ?? 0;
    for (const t of l.taxas) {
      if (t.unidade === "R$") conta = t.op === "+" ? conta + t.valor : t.valor;
      else if (t.op === "÷") conta = conta / (t.valor / 100);
      else conta = conta * (t.valor / 100);
    }
    const tolerancia = l.id === "cbs" || l.id === "ibs" ? 0.00005 : 1e-6;
    perto(conta, Math.abs(l.valor), `${nome}: ${l.id} — base × taxa = valor`, tolerancia);
  }
}

/** A cascata fecha: cada etapa dá o subtotal, e o resultado é o preço depois da reforma. */
function confereQueFecha(r, nome) {
  const c = cascataDoPreco(r);
  perto(v(c, "custoCompra") + v(c, "bonificacao") + v(c, "ipi") + v(c, "frete") + v(c, "credIcms") + v(c, "credPisCofins")
    + v(c, "credCbsIbs") + v(c, "verba"),
    v(c, "custoLiquido"), `${nome}: 1. Custo fecha no custo líquido`);
  if (porId(c).precoMedio) {
    perto(v(c, "custoCompra") + v(c, "bonificacao"), v(c, "precoMedio"), `${nome}: custo − bonificação = preço médio pago`);
  }
  perto(v(c, "custoCompra") + v(c, "bonificacao") + v(c, "ipi") + v(c, "frete") + v(c, "credIcms") + v(c, "credPisCofins"),
    v(c, "custoSemIcms"), `${nome}: até os créditos de hoje = custo sem ICMS`);
  perto(v(c, "custoSemIcms") + v(c, "credCbsIbs"), v(c, "custoNet"), `${nome}: custo sem ICMS − CBS/IBS = custo NET`);
  perto(v(c, "custoNet") + v(c, "verba"), v(c, "custoLiquido"), `${nome}: custo NET − verba = custo líquido`);
  // A base de toda linha é um valor que já apareceu ACIMA (o custo de compra ou um subtotal).
  const vistos = [];
  for (const l of c.linhas) {
    if (l.base !== null) {
      eq(vistos.some((x) => Math.abs(x - l.base) < 1e-9), true, `${nome}: ${l.id} — a base é um valor de cima`);
    }
    if (l.valor !== null && (l.sinal === "=" || l.sinal === "")) vistos.push(l.valor);
  }
  // Todo valor tem a conta no hover; todo item, a descrição.
  for (const l of c.linhas) {
    if (l.valor !== null && l.id !== "custoCompra") eq(typeof l.conta, "string", `${nome}: ${l.id} — a conta no hover do valor`);
    eq(l.descricao.length > 0, true, `${nome}: ${l.id} — a descrição no hover do item`);
  }
  perto(v(c, "custoLiquido") + v(c, "margem") + v(c, "icmsSaida") + v(c, "pisCofinsSaida"),
    v(c, "precoBase"), `${nome}: 2. Formação fecha no preço base`);
  perto(v(c, "precoBase") + v(c, "cbs") + v(c, "ibs") + v(c, "st"), v(c, "precoVenda"), `${nome}: 3. Por fora fecha no preço de venda`);
  perto(c.precoVenda, r.resultado.precoNovo, `${nome}: o preço de venda é o preço depois da reforma`, 0);
  confereAConta(c, nome);
  return c;
}

// ── 1. A linha base: ordem, linhas condicionais e o fechamento ──────────────────
{
  const c = confereQueFecha(reforma(), "base");
  eq(c.linhas.map((l) => l.id),
    ["custoCompra", "bonificacao", "credIcms", "custoSemIcms", "credCbsIbs", "custoNet", "verba", "custoLiquido", "margem", "icmsSaida", "precoBase", "cbs", "ibs", "st", "precoVenda"],
    "base: sem bonificação não há preço médio; sem IPI, frete, PIS/COFINS (zero ou inativos em 2027)");
  eq(porId(c).bonificacao.valor, 0, "a bonificação aparece mesmo zerada (Gabriel, 02/12/2026)");
  eq(c.linhas.map((l) => l.etapa).filter((e, i, a) => a.indexOf(e) === i), ["custo", "formacao", "porFora", "resultado"],
    "as quatro etapas, em ordem");
  eq(c.motivoSemPreco, null, "base: com preço");
  eq(porId(c).bonificacao.taxas.map((t) => t.tipo), ["proporcao"], "a bonificação é PROPORÇÃO, não alíquota (07/12/2026)");
  eq(porId(c).credIcms.taxas.map((t) => t.tipo), ["aliquota"], "sem bonificação: o crédito de ICMS só tem a alíquota");
}

// ── 1a. O ST de entrada como linha (Gabriel, 10/12/2026: "ele tem que saber de tudo") ──
{
  const st = { valor: 1.223655, percentual: 27.68 };
  const c = cascataDoPreco(reforma(), st);
  eq(c.linhas.map((l) => l.id).slice(0, 2), ["custoCompra", "stEntrada"], "o ST entrada logo depois do custo de compra");
  const l = porId(c).stEntrada;
  eq([l.etapa, l.sinal, l.valor, l.base, l.taxas.length], ["custo", "", 1.223655, null, 0], "informativa: já está no custo, não soma de novo");
  eq(l.nota, "27,68% · já no custo de compra", "o % embaixo do rótulo");
  eq(typeof l.conta, "string", "a conta no hover");
  // A linha não muda o fechamento: o resto da cascata é o mesmo, e ela fecha igual.
  eq(c.linhas.filter((x) => x.id !== "stEntrada").map((x) => [x.id, x.valor]), cascataDoPreco(reforma()).linhas.map((x) => [x.id, x.valor]),
    "sem a linha do ST, a mesma cascata");
  eq(cascataDoPreco(reforma()).linhas.some((x) => x.id === "stEntrada"), false, "sem o ST informado (produto novo): sem a linha");
}

// ── 1b. O exemplo do Gabriel (07/12/2026): 450 negociadas, 100 bonificadas, sem crédito na bonificação ──
{
  const r = reforma({ pc: { ...PC, percIcmsEnt: 25, margem: 17 }, cenario: "2026", reducao: 60,
    campos: { qtdComprada: 450, qtdBonificada: 100, bonifGeraCredito: false, verbaFixa: 1 } });
  const c = confereQueFecha(r, "450 + 100");
  const l = porId(c);
  eq(c.linhas.map((x) => x.id).slice(0, 9), ["custoCompra", "bonificacao", "precoMedio", "credIcms", "custoSemIcms", "credCbsIbs", "custoNet", "verba", "custoLiquido"],
    "450 + 100: o preço médio pago entra depois da bonificação");
  perto(l.bonificacao.taxas[0].valor, (100 / 550) * 100, "bonificação: 100 ÷ 550 = 18,18%");
  eq([l.bonificacao.taxas[0].nota, l.bonificacao.nota], ["100 ÷ 550", "100 grátis de 550 recebidas"], "bonificação: de onde saiu");
  perto(l.precoMedio.valor, (10 * 450) / 550, "preço médio pago = 10 × 450 ÷ 550");
  eq(l.credIcms.taxas.map((t) => t.tipo), ["aliquota", "proporcao"], "crédito de ICMS: alíquota × proporção das pagas");
  perto(l.credIcms.taxas[1].valor, (450 / 550) * 100, "crédito de ICMS: só as 450 pagas (81,82%)");
  eq(l.credIcms.nota, "só as 450 pagas geram crédito", "crédito de ICMS: a nota");
  eq(l.verba.taxas.map((t) => [t.op, t.tipo]), [["", "fixo"]], "verba só fixa: R$ fixo, sem base");
  eq(l.verba.base, null, "verba só fixa: sem base");
  perto(l.precoBase.base / (l.precoBase.taxas[0].valor / 100), l.precoBase.valor, "preço base = custo líquido ÷ índice");
  const passos = l.precoBase.passos;
  eq(passos[0], "Preço base = custo líquido ÷ (100% − margem − impostos de saída)", "preço base: a fórmula no passo a passo");
  eq(passos[1].endsWith("÷ (100% − 17% − 12%)"), true, "preço base: o índice com os %");
  eq(/÷ 71% = \d+,\d{4}$/.test(passos[2]), true, "preço base: ÷ 71% = o preço base, com 4 casas");
  eq(passos[3].startsWith("Conferência: ") && passos[3].split(" + ").length === 3, true, "preço base: a conferência soma custo + margem + ICMS");
  // A margem e o ICMS de saída partem do CUSTO LÍQUIDO (Gabriel, 07/12/2026), não do preço base.
  eq([l.margem.base, l.icmsSaida.base], [l.custoLiquido.valor, l.custoLiquido.valor], "formação: a base é o custo líquido");
  eq(l.margem.taxas.map((t) => [t.op, t.tipo]), [["×", "comercial"], ["÷", null]], "margem: × margem% ÷ índice");
  eq(l.margem.conta.endsWith(`× 17% ÷ 71% = ${l.margem.conta.split(" = ")[1]}`), true, "margem: a conta no hover");
  eq([l.cbs.base, l.cbs.taxas[0].valor], [l.precoBase.valor, 88], "CBS: parte do preço base × (100% − ICMS 12%)");
  eq(l.cbs.conta, `${l.cbs.conta.split(" = ")[0]} = ${l.cbs.conta.split(" = ")[1]}`, "CBS: a conta no hover");
  eq(/^\d+,\d{4}$/.test(l.cbs.conta.split(" = ").at(-1).replace(/.*: /, "")), true, "CBS: o valor em 4 casas (07/12/2026)");
  eq(l.precoMedio.conta, `10,0000 − 1,8182 = 8,1818`, "preço médio: a conta do subtotal no hover");
  eq(l.bonificacao.passos.length, 4, "bonificação: o passo a passo (paga, recebe, preço médio, bonificação)");
}

// ── 2. Tudo ligado: bonificação, verba NET, IPI, frete e PIS/COFINS ativo (2026) ─
{
  const pc = { ...PC, percIpi: 10, percFreteFob: 2, perPis: 1.65, perCofins: 7.6 };
  const r = reforma({ pc, st: 2, cenario: "2026", campos: { qtdComprada: 100, qtdBonificada: 10, verbaPct: 5, baseVerba: "NET", verbaFixa: 0.1 } });
  const c = confereQueFecha(r, "tudo ligado (NET)");
  eq(["ipi", "frete", "credPisCofins", "pisCofinsSaida"].every((id) => porId(c)[id]), true, "IPI, frete e PIS/COFINS aparecem quando ≠ 0");
  eq([porId(c).ipi.taxas[0].tipo, porId(c).frete.taxas[0].tipo], ["aliquota", "comercial"], "o IPI é imposto; o frete, não");
  eq(porId(c).verba.taxas.map((t) => [t.op, t.tipo, t.etiqueta ?? null]), [["×", "comercial", "verba"], ["+", "fixo", null]],
    "verba % + fixa: base × verba% + R$ fixo");
  eq(porId(c).bonificacao.valor < 0, true, "a bonificação reduz o custo (preço médio < custo)");
  eq(porId(c).verba.valor < 0, true, "a verba reduz o custo");
  confereQueFecha(reforma({ pc, cenario: "2026", campos: { qtdComprada: 100, qtdBonificada: 10, verbaPct: 5, baseVerba: "GROSS" } }), "verba GROSS");
}

// ── 3. Simples e CST sem crédito ─────────────────────────────────────────────
{
  confereQueFecha(reforma({ prod: produto({ simplesNacional: "S" }) }), "Simples");
  confereQueFecha(reforma({ reducao: 60 }), "redução de 60%");
  const isento = confereQueFecha(reforma({ prod: produto({ cst: "400" }) }), "CST 400 (sem crédito, não tributa a saída)");
  eq([v(isento, "cbs") + v(isento, "ibs"), v(isento, "credCbsIbs")], [0, -0], "CST 400: sem CBS/IBS por fora e sem crédito de CBS/IBS");
  eq([porId(isento).cbs.taxas.length, porId(isento).credCbsIbs.taxas.length], [0, 0], "CST 400: sem taxa, com a nota do motivo");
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

// ── D19 na Reforma (11/12/2026): com o NET digitado, a linha do IPI é NET × IPI% e a cascata fecha ──
{
  const pcIpi = { ...PC, percIpi: 5 };
  const r = reforma({ pc: pcIpi, preco: 10, netDigitado: 8 });
  const c = cascataDoPreco(r);
  perto(v(c, 'ipi'), 0.4, 'D19: a linha do IPI vale NET 8 × 5%, não custo 10 × 5%');
  eq(porId(c).ipi?.base === null && /NET digitado/.test(porId(c).ipi?.conta ?? ''), true, 'D19: o NET não é linha da cascata, então a conta do IPI vai por extenso');
  confereAConta(c, 'D19 NET digitado');
  confereQueFecha(r, 'D19 NET digitado');
  const rb = reforma({ pc: pcIpi, preco: 10, netDigitado: 8, campos: { qtdComprada: 100, qtdBonificada: 20 } });
  confereAConta(cascataDoPreco(rb), 'D19 NET digitado com bonificada');
  confereQueFecha(rb, 'D19 NET digitado com bonificada');
}

// ── ICMS sobre a CBS (lei MG, spec 2026-12-17): a formação pelo modo 2 ─────────
{
  const ids = (c, etapa) => c.linhas.filter((l) => l.etapa === etapa).map((l) => l.id);
  const r = reforma({ st: 2, icmsSobreCbs: true });
  const x = r.resultado;
  eq(x.icmsSobreCbs, true, "lei: a flag valeu no 2027");
  const c = cascataDoPreco(r);
  eq(ids(c, "formacao"), ["margemBase", "ajusteMg", "baseSaida", "icmsSaida", "precoBase"], "lei: as linhas da formação, em ordem");
  for (const id of ["margemBase", "ajusteMg", "baseSaida", "icmsSaida", "precoBase"]) {
    perto(v(c, id), x[id], `lei: ${id} = o do resultado`);
  }
  eq(porId(c).cbs.base, x.baseSaida, "lei: a CBS parte do AK");
  eq(porId(c).cbs.taxas.length, 1, "lei: a CBS tem só a alíquota (sem a taxa \"sem os tributos\")");
  eq(porId(c).ibs.base, x.baseSaida, "lei: o IBS parte do AK");
  perto(v(c, "st"), x.stAjustado, "lei: o ST é o ajustado");
  confereAConta(c, "lei");
  perto(v(c, "custoLiquido") + v(c, "margemBase") + v(c, "ajusteMg"), v(c, "baseSaida"), "lei: custo líquido + margem base + ajuste = AK");
  perto(v(c, "baseSaida") + v(c, "icmsSaida") + v(c, "pisCofinsSaida"), v(c, "precoBase"), "lei: AK + ICMS + PIS/COFINS = valor do produto");
  perto(v(c, "precoBase") + v(c, "cbs") + v(c, "ibs") + v(c, "st"), v(c, "precoVenda"), "lei: por fora fecha no preço de venda");
  for (const l of c.linhas) {
    if (l.valor !== null && l.id !== "custoCompra") eq(typeof l.conta, "string", `lei: ${l.id} — a conta no hover do valor`);
    eq(l.descricao.length > 0, true, `lei: ${l.id} — a descrição no hover do item`);
  }

  const comPis = reforma({ st: 2, icmsSobreCbs: true, pc: { ...PC, perPis: 1.65, perCofins: 7.6 }, cenario: "personalizado" });
  const cp = cascataDoPreco(comPis);
  eq(comPis.resultado.icmsSobreCbs, true, "lei com PIS/COFINS: valeu no Personalizado");
  confereAConta(cp, "lei com PIS/COFINS");
  // O Personalizado tem PIS/COFINS desligado por padrão: a linha só entra quando o valor existe.
  eq(ids(cp, "formacao").includes("pisCofinsSaida"), (comPis.resultado.pisCofinsSaida ?? 0) !== 0, "lei: PIS/COFINS só quando há valor");

  // Sem a flag, a cascata é a de hoje.
  const hoje = cascataDoPreco(reforma({ st: 2 }));
  eq(ids(hoje, "formacao"), ["margem", "icmsSaida", "precoBase"], "sem a flag: a formação de hoje");

  // CST 400/410 com a lei (decisão do Gabriel, 17/12/2026): sem CBS cobrada, a CBS não entra na base
  // do ICMS nem do ST, e o hover explica por quê.
  for (const codigo of ["400", "410"]) {
    const rc = reforma({ st: 2, icmsSobreCbs: true, prod: produto({ cst: codigo }) });
    const cc = porId(cascataDoPreco(rc));
    const taxaIcms = cc.icmsSaida.taxas.find((x) => String(x.nota).includes("CBS"));
    eq(taxaIcms?.valor, 100, `CST ${codigo}: a base do ICMS leva CBS 0%`);
    eq(String(taxaIcms?.nota).includes(`CST ${codigo}`), true, `CST ${codigo}: a nota da taxa diz o CST`);
    eq(/Decisão do Gabriel, 17\/12\/2026/.test(taxaIcms?.dica ?? "") && /020\/2026/.test(taxaIcms?.dica ?? ""), true,
      `CST ${codigo}: o hover da base do ICMS explica a decisão`);
    const taxaSt = cc.st.taxas.find((x) => String(x.nota).includes("CBS"));
    eq(taxaSt?.dica, taxaIcms?.dica, `CST ${codigo}: o ST traz a mesma explicação`);
    perto(v(cascataDoPreco(rc), "st"), 2, `CST ${codigo}: o ST fica sem o (1 + CBS)`);
  }

  // As dicas (17/12/2026): com a lei, a CBS e o IBS somam ao VALOR DO PRODUTO, não ao "preço base".
  for (const id of ["cbs", "ibs", "precoVenda"]) {
    eq(porId(c)[id].descricao.includes("valor do produto") && !porId(c)[id].descricao.includes("preço base"), true,
      `lei: a dica de ${id} fala do valor do produto`);
    eq(porId(hoje)[id].descricao.includes("preço base"), true, `sem a flag: a dica de ${id} continua com o preço base`);
  }
}

console.log(falhas === 0
  ? `sp29: ${conferencias} conferências, todas passaram.`
  : `sp29: ${falhas} de ${conferencias} conferências FALHARAM.`);
process.exit(falhas === 0 ? 0 : 1);
