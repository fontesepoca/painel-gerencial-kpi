/**
 * sp71: ICMS sobre a CBS (lei MG a partir de 2027) — o modo 2 do memorial de fundamentação,
 * atrás da flag "ICMS sobre a CBS (lei MG)" (spec 2026-12-17-simulador-icms-sobre-cbs).
 *
 * Casos feitos à mão, sem banco e sem rede. O caso de referência é o item 64595 do memorial
 * (seção 8), a partir do custo líquido AD = 13,548751.
 *
 *   node --experimental-strip-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs \
 *     docs/rotinas/simulador-preco/validacao/sp71_icms_sobre_cbs.mjs
 */
import { calcular } from "@/lib/simuladorPreco.ts";
import { calcularReforma, MOTIVO_SEM_PRECO, TEXTO_ICMS_SOBRE_CBS } from "@/lib/precoReforma.ts";
import { CENARIOS, alterarCenario, icmsSobreCbsVale, icmsSobreCbsValeNoCenario } from "@/lib/cenariosReforma.ts";
import { chaveRtcDoProduto, reformaDaLinha } from "@/lib/reformaDaLinha.ts";

let conferencias = 0;
let falhas = 0;

function eq(obtido, esperado, descricao) {
  conferencias++;
  const ok = Object.is(obtido, esperado) || JSON.stringify(obtido) === JSON.stringify(esperado);
  if (!ok) {
    falhas++;
    console.log(`FALHA  ${descricao}\n       esperado ${JSON.stringify(esperado)}, veio ${JSON.stringify(obtido)}`);
  }
}

/** 4 casas, como o memorial mostra. */
const q = (x) => (x === null || x === undefined ? x : Math.round(x * 10000) / 10000);

// ── 1a. Onde a flag vale ──────────────────────────────────────────────────────
const C2027 = { cbs: 11.2, ibsUf: 0.05, ibsMun: 0.05, pisCofinsAtivo: false, fatorIcmsSt: 1 };
const padrao = (id) => CENARIOS.find((c) => c.id === id).padrao;
eq(icmsSobreCbsVale("2026", C2027), false, "vale: 2026 nunca (a lei começa em 2027)");
eq(icmsSobreCbsVale("2027", C2027), true, "vale: 2027");
eq(icmsSobreCbsVale("2033", padrao("2033")), false, "vale: 2033 com fator 0 (sem ICMS)");
eq(icmsSobreCbsVale("2033", { ...padrao("2033"), fatorIcmsSt: 0.5 }), true, "vale: 2033 com o fator editado para 0,5");
eq(icmsSobreCbsVale("personalizado", padrao("personalizado")), true, "vale: Personalizado");
eq(icmsSobreCbsValeNoCenario("2026", {}), false, "no cenário: 2026 nunca");
eq(icmsSobreCbsValeNoCenario("2027", {}), true, "no cenário: 2027 padrão");
eq(icmsSobreCbsValeNoCenario("2033", {}), false, "no cenário: 2033 padrão (fator 0)");
eq(icmsSobreCbsValeNoCenario("2033", alterarCenario({}, "2033", { fatorIcmsSt: 0.5 })), true, "no cenário: 2033 com o fator editado");
eq(TEXTO_ICMS_SOBRE_CBS, { com: "Com ICMS sobre a CBS (lei MG)", sem: "Sem ICMS sobre a CBS" }, "textos do papel");

// ── 1b. O caso 64595 do memorial ──────────────────────────────────────────────
// AD = 13,548751: preço 13,548751 sem crédito nenhum (Simples com crédito 0, sem ICMS de entrada,
// sem IPI, frete, PIS ou COFINS). Margem 21,5% · ICMS saída 12% · CBS 10,4% · IBS 0,05 + 0,05 ·
// ST 4,895854 · fator 1.
const pc64595 = {
  percIpi: 0, percIcmsEnt: 0, percBaseRedEnt: 0, perPis: 0, perCofins: 0,
  percFreteFob: 0, percCbs: 0, margem: 21.5, percIcmsSaid: 12,
};
const CENARIO_64595 = { cbs: 10.4, ibsUf: 0.05, ibsMun: 0.05, pisCofinsAtivo: false, fatorIcmsSt: 1 };
const aliquota = (cst = "000") => ({
  ncm: "33051000", cst, cClassTrib: "000001", estado: "CALCULADO",
  cbs: { aliquota: 0.9, reducao: 0 }, ibsUf: { aliquota: 0.1, reducao: 0 }, ibsMun: { aliquota: 0, reducao: 0 },
  fundamento: null, erro: null,
});
function entrada(troca = {}) {
  const pc = troca.percentuais ?? pc64595;
  const preco = troca.preco ?? 13.548751;
  const st = troca.st ?? 4.895854;
  return {
    linha: calcular(preco, pc, st),
    percentuais: pc,
    st,
    campos: { qtdComprada: 100, qtdBonificada: 0, ...troca.campos },
    simplesNacional: "S",
    cst: troca.cst ?? "000",
    aliquota: aliquota(troca.cst ?? "000"),
    cenario: troca.cenario ?? CENARIO_64595,
    creditoSimples: 0,
    icmsSobreCbs: troca.icmsSobreCbs ?? true,
  };
}

{
  const r = calcularReforma(entrada());
  eq(q(r.custoLiquido), 13.5488, "64595: custo líquido (AD)");
  eq(r.icmsSobreCbs, true, "64595: a flag valeu");
  eq(q(r.baseSaida), 18.0018, "64595 modo 2: base líquida (AK)");
  eq(q(r.cbs), 1.8722, "64595 modo 2: CBS por fora");
  eq(q(r.ibs), 0.018, "64595 modo 2: IBS por fora");
  eq(q(r.baseIcms), 22.5841, "64595 modo 2: base do ICMS (com a CBS)");
  eq(q(r.icmsSaida), 2.7101, "64595 modo 2: ICMS próprio");
  eq(q(r.pisCofinsSaida), 0, "64595 modo 2: PIS/COFINS de saída zero");
  eq(q(r.precoBase), 20.7119, "64595 modo 2: valor do produto (vProd)");
  eq(q(r.stAjustado), 5.405, "64595 modo 2: ST × (1 + CBS)");
  eq(q(r.precoNovo), 28.0071, "64595 modo 2: preço final (vNF)");
  eq(q((r.baseSaida - r.custoLiquido) / r.precoBase), 0.215, "64595 modo 2: margem exata sobre o vProd");
  eq(q(r.margemBase + r.ajusteMg), q(r.baseSaida - r.custoLiquido), "64595: margem base + ajuste SEF/MG = lucro");
  eq(r.semPrecoPor, null, "64595: há preço");
}

// ── 1c. A mesma entrada sem a flag: a conta de hoje ───────────────────────────
{
  const r = calcularReforma(entrada({ icmsSobreCbs: false }));
  eq(r.icmsSobreCbs, false, "sem flag: não valeu");
  eq(q(r.baseSaida), 17.9292, "sem flag: AK = AD ÷ (1 − M ÷ (1 − T))");
  eq(q(r.precoBase), 20.3741, "sem flag: vProd = AK ÷ (1 − T), o preço base de hoje");
  eq(q(r.stAjustado), 4.8959, "sem flag: ST só × fator");
  eq(q(r.ajusteMg), 0, "sem flag: ajuste SEF/MG zero");
}

// ── 1d. D ≤ 0 só com a flag ───────────────────────────────────────────────────
{
  const pc = { ...pc64595, margem: 87.9 };
  const sem = calcularReforma(entrada({ percentuais: pc, icmsSobreCbs: false }));
  eq(sem.semPrecoPor, null, "margem 87,9 sem flag: índice 0,1% > 0, há preço");
  const com = calcularReforma(entrada({ percentuais: pc }));
  eq(com.precoNovo, null, "margem 87,9 com flag: D ≤ 0, sem preço");
  // 17/12/2026: o motivo diz que foi o ICMS sobre a CBS (o índice de hoje ainda é > 0).
  eq(com.semPrecoPor, "indiceMg", "margem 87,9 com flag: motivo é o ICMS sobre a CBS");
  eq(MOTIVO_SEM_PRECO.indiceMg.includes("ICMS sobre a CBS"), true, "o texto do motivo cita o ICMS sobre a CBS");
  eq(q(com.stAjustado), 5.405, "sem preço, o ST ajustado continua à vista (não vira \"—\")");
  const semIndice = calcularReforma(entrada({ percentuais: { ...pc64595, margem: 95 } }));
  eq(semIndice.semPrecoPor, "indice", "margem 95: o índice de hoje já é ≤ 0, motivo índice");
}

// ── 1e. CST que não tributa a saída: sem CBS na nota, Φ = 0 ───────────────────
{
  const com = calcularReforma(entrada({ cst: "410" }));
  const sem = calcularReforma(entrada({ cst: "410", icmsSobreCbs: false }));
  eq(com.cbs, 0, "CST 410 com flag: CBS por fora zero");
  eq(com.precoNovo, sem.precoNovo, "CST 410: com e sem a flag, o mesmo preço (Φ = 0)");
}

// ── 1f. Verba que passa do custo, com a flag ──────────────────────────────────
{
  const r = calcularReforma(entrada({ campos: { verbaFixa: 20 } }));
  eq(r.verbaPassaDoCusto, true, "verba > custo com flag: avisa");
  eq(r.precoNovo !== null, true, "verba > custo com flag: há preço, a partir do piso");
}

// ── 2. Pela porta da tela (`reformaDaLinha`): a flag do contexto e a vigência ───
// Produto do regime regular, ST 4,895854, margem 21,5, ICMS 12, preço 13,548751. O cenário vem do
// padrão de cada um (2027 Ref. TCU, 2026 com as alíquotas da calculadora, 2033 com fator 0).
{
  const p = { ncm: "33051000", cst: "000", cClassTrib: "000001", simplesNacional: "N" };
  const aliq = { ...aliquota(), cbs: { aliquota: 0.9, reducao: 0 } };
  const linhaDe = (cenario, flag) => {
    const ctx = {
      cenario, mudancas: {}, creditoSimples: 0, icmsSobreCbs: flag,
      porChave: new Map([[chaveRtcDoProduto(p), aliq]]),
      carregando: false, disponivel: true,
    };
    const r = reformaDaLinha({ produto: p, linha: calcular(13.548751, pc64595, 4.895854), percentuais: pc64595, st: 4.895854, campos: { qtdComprada: 100 } }, ctx);
    if (r.caso !== "calculado") throw new Error(`não calculou: ${r.caso}`);
    return r.resultado;
  };
  const c27 = linhaDe("2027", true);
  const s27 = linhaDe("2027", false);
  eq(c27.icmsSobreCbs, true, "tela 2027: com a flag, valeu");
  eq(s27.icmsSobreCbs, false, "tela 2027: sem a flag, não valeu");
  eq(c27.precoNovo > s27.precoNovo, true, "tela 2027: com a lei, o preço sobe");
  const c26 = linhaDe("2026", true);
  eq(c26.icmsSobreCbs, false, "tela 2026: a flag não vale");
  eq(c26.precoNovo, linhaDe("2026", false).precoNovo, "tela 2026: o mesmo preço com e sem a flag");
  const c33 = linhaDe("2033", true);
  eq(c33.icmsSobreCbs, false, "tela 2033 (fator 0): a flag não vale");
  eq(c33.precoNovo, linhaDe("2033", false).precoNovo, "tela 2033: o mesmo preço com e sem a flag");
}

console.log(falhas === 0
  ? `✓ sp71 passou (${conferencias} conferências).`
  : `sp71: ${falhas} de ${conferencias} conferências FALHARAM.`);
process.exit(falhas === 0 ? 0 : 1);
