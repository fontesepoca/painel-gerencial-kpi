/**
 * sp77: as contas do giro e da cobertura (plano 2026-12-17-simulador-giro-e-cobertura, Task 3).
 * Sem banco e sem rede. O gabarito é o 65118 na filial 7 em PRODUÇÃO, calculado no banco pela sp75
 * (17/12/2026): Disp 11.355; Set 876, Out 1.392, Nov 2.988; dezembro até ontem 1.524; dias úteis 12 de
 * 21; G. Mês 1.752; Cob 6,481; Ritmo 2.667; Cob ritmo 4,258.
 *
 *   node --experimental-strip-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs \
 *     docs/rotinas/simulador-preco/validacao/sp77_cobertura_do_estoque.mjs
 */
let conferencias = 0;
let falhas = 0;
function ok(condicao, descricao, detalhe = "") {
  conferencias++;
  if (!condicao) {
    falhas++;
    console.log(`FALHOU: ${descricao}${detalhe ? ` — ${detalhe}` : ""}`);
  }
}
const eq = (a, b, descricao) => ok(JSON.stringify(a) === JSON.stringify(b), descricao, `${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`);
const perto = (a, b, casas, descricao) => ok(a !== null && Math.abs(a - b) < 10 ** -casas / 2, descricao, `${a} ≠ ${b}`);

let lib = null;
try {
  lib = await import("@/lib/coberturaDoEstoque.ts");
} catch (e) {
  ok(false, "importa @/lib/coberturaDoEstoque.ts", e.message.split("\n")[0]);
}

if (lib) {
  const {
    DIAS_UTEIS_MINIMOS, giroDoMes, coberturaEmMeses, ritmoDoMes, coberturaNoRitmo, coberturaDoTotal,
    coberturaNoRitmoDoTotal, textoDaCobertura, textoDoRitmo, dicaDaCobertura, dicaDoRitmo,
  } = lib;

  // ── As contas do 65118/7 ──
  eq(DIAS_UTEIS_MINIMOS, 4, "o ritmo pede 4 dias úteis fechados (hoje é o 5º dia útil)");
  eq(giroDoMes(876, 1392, 2988), 1752, "G. Mês = (876 + 1.392 + 2.988) ÷ 3 = 1.752");
  eq(giroDoMes(100, null, undefined), 33.33, "G. Mês: nulo conta 0, duas casas");
  perto(coberturaEmMeses(11355, 1752), 6.481, 3, "Cob = 11.355 ÷ 1.752 = 6,481 (igual ao banco)");
  const r = ritmoDoMes(1524, 12, 21);
  eq(r.tipo, "ritmo", "com 12 de 21 dias úteis há ritmo");
  eq(r.tipo === "ritmo" ? Math.round(r.porMes) : null, 2667, "Ritmo = 1.524 ÷ 12 × 21 = 2.667 (igual ao banco)");
  perto(coberturaNoRitmo(11355, r), 4.258, 3, "Cob ritmo = 11.355 ÷ 2.667 = 4,258 (igual ao banco)");

  // ── Casos de borda do ritmo ──
  eq(ritmoDoMes(1524, 3, 21).tipo, "cedo", "3 dias úteis fechados: cedo");
  eq(ritmoDoMes(1524, 4, 21).tipo, "ritmo", "4 dias úteis fechados (hoje é o 5º): já tem ritmo");
  eq(ritmoDoMes(0, 0, 21).tipo, "cedo", "dia 1º do mês: cedo, nunca 's/venda no mês'");
  eq(ritmoDoMes(1524, 12, 0).tipo, "semCalendario", "filial sem dias úteis cadastrados: semCalendario");
  eq(ritmoDoMes(null, 12, 0).tipo, "semCalendario", "sem calendário vence o resto");
  eq(ritmoDoMes(0, 12, 21).tipo, "semVenda", "nada vendido com 12 dias úteis: semVenda");
  eq(ritmoDoMes(null, 12, 21).tipo, "semVenda", "venda nula conta 0");
  eq(coberturaNoRitmo(11355, { tipo: "cedo", diasPassados: 3 }), null, "cedo: sem cobertura no ritmo");
  eq(coberturaNoRitmo(11355, { tipo: "semCalendario" }), null, "sem calendário: sem cobertura no ritmo");
  eq(coberturaNoRitmo(11355, { tipo: "semVenda" }), null, "sem venda no mês: sem número (o texto explica)");
  eq(coberturaNoRitmo(-50, ritmoDoMes(1524, 12, 21)), 0, "disponível negativo conta 0 no ritmo");

  // ── Casos de borda da cobertura (a regra de hoje, mantida) ──
  eq(coberturaEmMeses(500, 0), Infinity, "com estoque e sem giro: Infinity (s/giro)");
  eq(coberturaEmMeses(0, 0), null, "sem estoque e sem giro: nada");
  eq(coberturaEmMeses(-10, 100), 0, "disponível negativo conta 0");
  eq(coberturaEmMeses(null, 100), null, "sem disponível: nada");

  // ── O TOTAL soma antes de dividir ──
  perto(coberturaDoTotal([{ disp: 11355, giro: 1752 }, { disp: 30, giro: 1 }]), 11385 / 1753, 6,
    "TOTAL = Σ Disp ÷ Σ G. Mês, não a média de 6,48 e 30");
  eq(coberturaDoTotal([{ disp: 500, giro: 0 }]), Infinity, "TOTAL com estoque e sem giro: s/giro");
  eq(coberturaDoTotal([]), null, "TOTAL sem filial: nada");
  const ritmo7 = ritmoDoMes(1524, 12, 21);
  perto(
    coberturaNoRitmoDoTotal([{ disp: 11355, ritmo: ritmo7 }, { disp: 9000, ritmo: { tipo: "cedo", diasPassados: 2 } }]),
    11355 / ritmo7.porMes, 6,
    "TOTAL no ritmo ignora a filial sem ritmo, no dividendo e no divisor",
  );
  eq(coberturaNoRitmoDoTotal([{ disp: 9000, ritmo: { tipo: "cedo", diasPassados: 2 } }]), null,
    "TOTAL no ritmo sem nenhuma filial com ritmo: nada");

  // ── Os textos ──
  eq(textoDaCobertura(6.481), "6,5 m", "Cob no papel: 6,5 m");
  eq(textoDaCobertura(Infinity), "s/giro", "Cob parada: s/giro");
  eq(textoDaCobertura(null), "", "Cob sem nada: vazio");
  eq(textoDoRitmo(ritmo7, 4.258), "4,3 m", "Cob ritmo: 4,3 m");
  eq(textoDoRitmo({ tipo: "cedo", diasPassados: 3 }, null), "—", "cedo: —");
  eq(textoDoRitmo({ tipo: "semCalendario" }, null), "—", "sem calendário: —");
  eq(textoDoRitmo({ tipo: "semVenda" }, null), "s/venda no mês", "sem venda no mês");
  // O papel (Gabriel, 17/12/2026: a Cob. ritmo vai para a linha 2, no lugar do Furo): texto curto.
  eq(textoDoRitmo({ tipo: "semVenda" }, null, "papel"), "s/vnd", "papel: sem venda no mês = s/vnd");
  eq(textoDoRitmo(ritmo7, 4.258, "papel"), "4,3 m", "papel: o número é o mesmo");

  // ── Os hovers ──
  const dicaA = dicaDaCobertura({ disp: 11355, m1: 2988, m2: 1392, m3: 876, rotulos: ["Set/26", "Out/26", "Nov/26"] });
  ok(dicaA.includes("11.355 disponível ÷ 1.752 por mês (Set/26 876 + Out/26 1.392 + Nov/26 2.988, ÷ 3) = 6,5 meses"),
    "hover da Cob com os números da linha", dicaA);
  ok(dicaDaCobertura({ disp: 500, m1: 0, m2: 0, m3: 0, rotulos: ["Set/26", "Out/26", "Nov/26"] })
      .includes("Sem venda nos 3 meses fechados: estoque parado"), "hover do s/giro explica o motivo");
  const dicaB = dicaDoRitmo({ disp: 11355, ritmo: ritmo7 });
  ok(dicaB.includes("1.524 vendidos em 12 de 21 dias úteis") && dicaB.includes("2.667 no mês") && dicaB.includes("4,3 meses"),
    "hover do ritmo com os números da linha", dicaB);
  ok(dicaDoRitmo({ disp: 11355, ritmo: { tipo: "cedo", diasPassados: 3 } }).includes("a partir do 5º dia útil"),
    "hover do cedo explica o 5º dia útil");
  ok(dicaDoRitmo({ disp: 11355, ritmo: { tipo: "semCalendario" } }).includes("Filial sem calendário de dias úteis neste mês"),
    "hover do sem calendário explica o motivo");
  ok(dicaDoRitmo({ disp: 11355, ritmo: { tipo: "semVenda" } }).includes("Nada vendido neste mês"),
    "hover do sem venda explica o motivo");
}

// ── A reexportação: o papel continua achando as funções onde sempre achou ──
try {
  const rel = await import("@/lib/relatorioPreCompra.ts");
  ok(rel.coberturaEmMeses === lib?.coberturaEmMeses, "relatorioPreCompra reexporta a coberturaEmMeses da lib nova");
  eq([rel.COBERTURA_MINIMA, rel.COBERTURA_MAXIMA], [1, 3], "as cores continuam: 1 e 3 meses");
} catch (e) {
  ok(false, "importa @/lib/relatorioPreCompra.ts", e.message.split("\n")[0]);
}

console.log(falhas === 0
  ? `sp77: ${conferencias} conferências, todas passaram.`
  : `sp77: ${falhas} de ${conferencias} conferências FALHARAM.`);
process.exit(falhas === 0 ? 0 : 1);
