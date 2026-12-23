/**
 * sp67: o Relatório Pré-Compra no front (plano 2026-12-15, Tasks 3 a 6). Sem banco e sem rede.
 *
 *   Task 3 — a linha do papel (digitado, preço simulado, Reforma) e as folhas (4 por folha, nenhum
 *            produto partido, fornecedor novo = folha nova).
 *   Task 4 — as alíquotas de TODAS as linhas, em lotes de 100 combinações (o máximo por chamada), e o
 *            hook do relatório (só leitura, nada guardado no navegador).
 *   Task 5 — a folha: A4 deitada, sempre clara, cabeçalho da 9815 com o cenário, as colunas na ordem
 *            da spec, produto sem quebra entre folhas.
 *   Task 6 — o fluxo: Exportar ▸ Imprimir abre o quadro; o "Marcar para imprimir" do modo Simulação
 *            e o rodapé da impressão saem; a região no cabeçalho.
 *
 *   node --experimental-strip-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs \
 *     docs/rotinas/simulador-preco/validacao/sp67_relatorio_folhas.mjs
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

async function importar(caminho) {
  try {
    return await import(caminho);
  } catch (e) {
    ok(false, `importa ${caminho}`, e.message.split("\n")[0]);
    return null;
  }
}

const rel = await importar("@/lib/relatorioPreCompra.ts");
const { linhaCalculada } = await import("@/lib/simuladorPreco.ts");
const { reformaDaLinha, chaveRtcDoProduto } = await import("@/lib/reformaDaLinha.ts");
const { percentuaisEfetivos, stEfetivo } = await import("@/lib/simuladorPreco.ts");

if (rel) {
  const {
    ALTURA_UTIL_DA_FOLHA_MM, ALTURA_DO_TOTAL_MM, ALTURA_FIXA_DO_PRODUTO_MM, PRODUTOS_POR_FOLHA, linhaDoRelatorio, agruparProdutos, totalDoProduto,
    ALTURA_DA_FILIAL_MM, ALTURA_FIXA_APERTADA_MM, ALTURA_DA_FILIAL_APERTADA_MM, PASSO_DO_APERTO,
    montarFolhas, RESPIRO_MAXIMO_MM, VAO_MAXIMO_MM, FOLGA_DA_FOLHA_MM,
  } = rel;

  // ── Constantes ──
  // Medido no navegador a 8pt (21/12/2026, rótulos em cada filial): por produto, o fio, o título, a
  // faixa dos grupos e o TOTAL = 20,97mm; por filial (rótulos + números) = 12,06mm. Com o aperto
  // máximo (entrelinha 1,0 e sem a folga dos rótulos): 19,33 e 10,41. O TOTAL, com os títulos de cada
  // soma (Gabriel, 21/12/2026), tem a altura de uma filial: 12,06 (antes, sem títulos, 7,02).
  eq([ALTURA_UTIL_DA_FOLHA_MM, ALTURA_FIXA_DO_PRODUTO_MM, ALTURA_DA_FILIAL_MM, ALTURA_FIXA_APERTADA_MM, ALTURA_DA_FILIAL_APERTADA_MM, ALTURA_DO_TOTAL_MM, PRODUTOS_POR_FOLHA, PASSO_DO_APERTO],
    [180, 21, 12.1, 19.4, 10.45, 12.1, 3, 0.05],
    "180mm para os produtos; produto = 21 + filiais × 12,1 (apertado: 19,4 + filiais × 10,45); TOTAL 12,1; até 3 por folha; aperto de 5 em 5%");

  // ── A linha ──
  const produto = (troca = {}) => ({
    codFilial: "7", codProd: 66632, descricao: "ALVEJ VANISH 1,5LT S/CLORO", codFornec: 234, ocorrencia: 1,
    vlUltPCompra: 10, vlSt: 0, percIpi: 0, percIcmsEnt: 12, percBaseRedEnt: 0, perPisEnt: 0, perCofinsEnt: 0,
    percFreteFobEnt: 0, percCbs: 0.9, margem: 21.5, percIcmsSaid: 12, percIva: 0, percAliqInt: 0, percAliqExt: 0,
    ncm: "33051000", cst: "000", cClassTrib: "000001", simplesNacional: "N",
    prFuturo: 13.1, prFinal: 13.1, qtVendMes: 5, qtVendMes1: 30, qtVendMes2: 34, qtVendMes3: 38,
    qtReserv: 4, estoqueDisponivel: 100, ...troca,
  });
  const aliquota = {
    ncm: "33051000", cst: "000", cClassTrib: "000001", estado: "CALCULADO",
    cbs: { aliquota: 0.9, reducao: 0 }, ibsUf: { aliquota: 0.1, reducao: 0 }, ibsMun: { aliquota: 0.05, reducao: 0 },
    fundamento: null, erro: null,
  };
  const ctx = (troca = {}) => ({
    cenario: "2027", mudancas: {}, creditoSimples: 0,
    porChave: new Map([[chaveRtcDoProduto(produto()), aliquota]]), carregando: false, disponivel: true, ...troca,
  });
  const extra = (troca = {}) => ({
    codFilial: "7", codProd: 66632, pesoBruto: 1.673, qtUnitCx: 6, qtTotPal: 72, alturaPal: 4, lastroPal: 18,
    capacidadePicking: 20, repos: 7, pisCofins: "D/C", icms: "ST", percCkt: 2.55, valorUltEnt: 24.32,
    qtUltEnt: 876, dtUltEnt: "2026-10-08T00:00:00", custoFin: 19.634335, pendente: 0, transito: 0,
    qtAvaria: 0, qtFuro: 0, qtVencido: 0, prVenda: 33.98, margem: 42.22, precoSugFornec: null, prConcorrente: null,
    ...troca,
  });

  // Sem ajuste: compra e verba em branco; o simulado é o da grade (linhaCalculada).
  const p = produto();
  const semAjuste = linhaDoRelatorio(p, undefined, undefined, ctx(), extra());
  eq(semAjuste.compra, { qde: null, bonif: null, preco: null }, "sem ajuste: compra em branco");
  eq(semAjuste.verba, { pct: null, valor: null }, "sem ajuste: verba em branco");
  const daGrade = linhaCalculada(p, undefined);
  eq(semAjuste.simulado, { futuro: daGrade.prFuturo, final: daGrade.prFinal }, "sem ajuste: simulado = o da grade");
  eq(semAjuste.giroMes, 34, "G. Mês = média dos 3 meses anteriores, 2 casas (30+34+38)/3");
  ok(semAjuste.extra?.pesoBruto === 1.673, "a linha leva os campos da 9815");

  // Com ajuste: o NET digitado, as quantidades e a verba efetivas (já divididas pela família).
  const ajuste = { preco: "9,05", precoNet: true };
  const campos = { qtdComprada: 120, qtdBonificada: 12, verbaPct: 2, verbaFixa: 0.18, baseVerba: "NET" };
  const comAjuste = linhaDoRelatorio(p, ajuste, campos, ctx(), extra());
  eq(comAjuste.compra, { qde: 120, bonif: 12, preco: 9.05 }, "com ajuste: Qde, bonificada e NET digitado");
  eq(comAjuste.verba, { pct: 2, valor: 0.18 }, "com ajuste: verba % e R$");
  const conta = linhaCalculada(p, ajuste);
  eq(comAjuste.simulado, { futuro: conta.prFuturo, final: conta.prFinal }, "com ajuste: simulado = linhaCalculada");

  // A Reforma: a mesma conta da grade.
  const esperado = reformaDaLinha(
    { produto: p, linha: conta, percentuais: percentuaisEfetivos(p, ajuste), st: stEfetivo(p, ajuste), campos },
    ctx(),
  );
  ok(esperado.caso === "calculado", "a Reforma do teste calcula");
  if (esperado.caso === "calculado") {
    const r = esperado.resultado;
    eq(comAjuste.reforma, {
      cbsPct: r.efetivaCbs, ibsPct: r.efetivaIbs, cbs: r.cbs, ibs: r.ibs, net: r.baseSaida, gross: r.precoNovo,
      difValor: esperado.difReais, difPct: esperado.difPct,
    }, "Reforma calculada: os mesmos números da grade");
  }
  eq(linhaDoRelatorio(produto({ ncm: null }), undefined, undefined, ctx(), null).reforma,
    { motivo: "Sem tributação RTC" }, "sem cadastro RTC: motivo");
  eq(linhaDoRelatorio(p, undefined, undefined, ctx({ porChave: new Map(), disponivel: false }), null).reforma,
    { motivo: "Calculadora indisponível" }, "calculadora fora: motivo");
  eq(linhaDoRelatorio(p, undefined, undefined,
    ctx({ porChave: new Map([[chaveRtcDoProduto(p), { ...aliquota, estado: "INCONSISTENCIA_ENTRADA", erro: { mensagem: "x" } }]]) }), null).reforma,
    { motivo: "Inconsistência" }, "inconsistência: motivo");

  // ── O TOTAL: quantidades da filial uma vez só; a Qde comprada de todas as linhas ──
  const l1 = linhaDoRelatorio(p, ajuste, campos, ctx(), extra({ pendente: 852 }));
  const l2 = linhaDoRelatorio(produto({ ocorrencia: 2 }), ajuste, { qtdComprada: 6 }, ctx(), extra({ pendente: 852 }));
  const l3 = linhaDoRelatorio(produto({ codFilial: "27" }), undefined, undefined, ctx(), extra({ codFilial: "27", pendente: 10 }));
  const t = totalDoProduto([l1, l2, l3]);
  eq([t.qtVendMes1, t.pendente, t.qtReserv, t.qtDisp, t.compraQde],
    [60, 862, 8, 200, 126], "TOTAL: a linha #2 não repete o estoque; a Qde comprada soma");

  // ── As duas coberturas no papel (spec 2026-12-17-simulador-giro-e-cobertura): o 65118/7 de produção ──
  const real = linhaDoRelatorio(
    produto({ qtVendMes: 1524, qtVendMes1: 2988, qtVendMes2: 1392, qtVendMes3: 876, estoqueDisponivel: 11355,
      diasUteisPassados: 12, diasUteisMes: 21 }),
    undefined, undefined, ctx(), extra(),
  );
  eq(real.giroMes, 1752, "papel: G. Mês do 65118/7 = 1.752 (data mart)");
  eq(real.ritmo.tipo, "ritmo", "papel: com 12 de 21 dias úteis, a linha tem ritmo");
  eq(Math.round(real.ritmo.porMes), 2667, "papel: Ritmo = 2.667, igual ao banco (sp75)");
  const cedo = linhaDoRelatorio(produto({ diasUteisPassados: 3, diasUteisMes: 21 }), undefined, undefined, ctx(), extra());
  eq(cedo.ritmo.tipo, "cedo", "papel: antes do 5º dia útil, sem ritmo");
  const r27 = linhaDoRelatorio(produto({ codFilial: "27", diasUteisPassados: 12, diasUteisMes: 21 }), undefined, undefined, ctx(), extra({ codFilial: "27" }));
  const r7b = linhaDoRelatorio(produto({ ocorrencia: 2, diasUteisPassados: 12, diasUteisMes: 21 }), undefined, undefined, ctx(), extra());
  const r7 = linhaDoRelatorio(produto({ diasUteisPassados: 12, diasUteisMes: 21 }), undefined, undefined, ctx(), extra());
  const tr = totalDoProduto([r7, r7b, r27]);
  // Cada filial: Disp 100, G. Mês 34, ritmo 5 ÷ 12 × 21 = 8,75. A #2 da filial 7 não conta de novo.
  ok(Math.abs(tr.cobertura - 200 / 68) < 1e-9, "TOTAL: Cob = Σ Disp ÷ Σ G. Mês, a #2 uma vez", String(tr.cobertura));
  ok(Math.abs(tr.coberturaRitmo - 200 / 17.5) < 1e-9, "TOTAL: Cob ritmo = Σ Disp ÷ Σ Ritmo, a #2 uma vez", String(tr.coberturaRitmo));
  eq(totalDoProduto([cedo]).coberturaRitmo, null, "TOTAL sem filial com ritmo: sem Cob ritmo");

  // ── Agrupar: por fornecedor (ordem de chegada), depois por produto ──
  const grupos = agruparProdutos([
    linhaDoRelatorio(produto({ codProd: 1, codFornec: 500 }), undefined, undefined, ctx(), null),
    linhaDoRelatorio(produto({ codProd: 2, codFornec: 234 }), undefined, undefined, ctx(), null),
    linhaDoRelatorio(produto({ codProd: 1, codFornec: 500, codFilial: "27" }), undefined, undefined, ctx(), null),
    linhaDoRelatorio(produto({ codProd: 3, codFornec: 500 }), undefined, undefined, ctx(), null),
  ]);
  eq(grupos.map((g) => [g.codFornec, g.codProd, g.linhas.length]), [[500, 1, 2], [500, 3, 1], [234, 2, 1]],
    "agrupa por fornecedor e produto, na ordem de chegada");

  // ── As folhas ──
  const prod = (codProd, codFornec, filiais) => ({
    codProd, descricao: `P${codProd}`, codFornec, linhas: Array.from({ length: filiais }, () => ({})), total: {},
  });
  const fornecedores = [
    { codFornec: 234, fornecedor: "RECKITT", contato: "JOSE EUCLIDES", telRep: null, telFab: null, prazoPagamento: "007" },
    { codFornec: 500, fornecedor: "OUTRO", contato: null, telRep: null, telFab: null, prazoPagamento: null },
  ];
  const folhas = (n, filiais) => montarFolhas(Array.from({ length: n }, (_, k) => prod(k + 1, 234, filiais)), fornecedores);
  const nove = Array.from({ length: 9 }, (_, i) => prod(i + 1, 234, 4));
  const f9 = montarFolhas(nove, fornecedores);
  // O APERTO (Gabriel, 21/12/2026: "reduzir aos poucos o espaço ao inserir mais filiais, sem alterar a
  // visualização"): a letra não muda; a entrelinha encolhe só o necessário para o próximo produto
  // entrar, de 5 em 5%, até 1,0. 4 filiais: 3 × 69,4 = 208,2mm; nem apertados (3 × 61,2 = 183,6) cabem 3.
  eq(f9.map((f) => f.produtos.length), [2, 2, 2, 2, 1], "9 produtos de 4 filiais: 2 por folha (3 apertados dariam 183,6mm)");
  eq(f9.map((f) => f.aperto), [0, 0, 0, 0, 0], "4 filiais, 2 por folha (138,8mm): sem aperto");
  eq(f9.map((f) => [f.respiro, f.vao]), [[2.9, 3], [2.9, 3], [2.9, 3], [2.9, 3], [15, 3]], "a sobra vira vão e respiro");
  // Gabriel, 21/12/2026: com 6 filiais saíam 2 + 1 sozinho (a conta não tinha os rótulos). 2 × 93,6 = 187,2;
  // apertados, 2 × 82,1 = 164,2 → aperto de (187,2 − 180) ÷ 23 = 0,31 → 35%.
  eq(folhas(7, 6).map((f) => f.produtos.length), [2, 2, 2, 1], "6 filiais: 2 produtos por folha, nenhum sozinho no meio");
  eq(folhas(4, 6).map((f) => f.aperto), [0.35, 0.35], "6 filiais, 2 por folha: com aperto de 35%");
  eq(folhas(4, 6).map((f) => [f.respiro, f.vao]), [[0, 0], [0, 0]], "folha apertada: sem respiro e sem vão");
  eq(folhas(4, 5).map((f) => f.produtos.length), [2, 2], "5 filiais: 2 por folha (2 × 81,5 = 163mm; 3 apertados dariam 215mm)");
  eq(folhas(3, 7).map((f) => [f.produtos.length, f.aperto]), [[1, 0], [1, 0], [1, 0]],
    "7 filiais: 1 por folha (2 apertados dariam 2 × 92,55 = 185,1mm)");
  eq(folhas(1, 40).map((f) => [f.aperto, f.respiro, f.vao]), [[1, 0, 0]], "maior que a folha: sozinho, aperto máximo, sem respiro e sem vão");
  eq(f9.map((f) => [f.numero, f.total]), [[1, 5], [2, 5], [3, 5], [4, 5], [5, 5]], "numeração: Página X de 5");
  // Gabriel, 16 e 17/12/2026: a sobra (até 180 − a folga de 6mm) vira primeiro o vão acima de cada
  // produto (até 3mm) e depois o respiro em cada linha dupla (até 15mm), em décimos para baixo.
  eq([RESPIRO_MAXIMO_MM, VAO_MAXIMO_MM, FOLGA_DA_FOLHA_MM], [15, 3, 6], "respiro até 15mm, vão até 3mm, folga de 6mm embaixo");
  eq(folhas(3, 2).map((f) => [f.aperto, f.vao, f.respiro]), [[0, 3, 3.2]],
    "3 produtos de 2 filiais: vão 3 e respiro 3,2 ((174 − 3 × 45,3 − 3 × 3) ÷ 9 linhas duplas)");
  eq(folhas(3, 1).map((f) => [f.vao, f.respiro]), [[3, 10.9]], "3 produtos de 1 filial: vão 3 e respiro 10,9 ((174 − 99,3 − 9) ÷ 6)");
  eq(folhas(1, 4).map((f) => [f.vao, f.respiro]), [[3, 15]], "um produto sozinho: vão e respiro no máximo");
  eq(folhas(2, 6).map((f) => [f.vao, f.respiro]), [[0, 0]], "2 produtos de 6 filiais: apertados, sem vão nem respiro");
  eq(f9[0].fornecedor.contato, "JOSE EUCLIDES", "a folha leva o cabeçalho do fornecedor");
  eq(f9.flatMap((f) => f.produtos.map((x) => x.codProd)), [1, 2, 3, 4, 5, 6, 7, 8, 9], "a ordem é a de entrada");

  const dez = montarFolhas(Array.from({ length: 5 }, (_, i) => prod(i + 1, 234, 10)), fornecedores);
  eq(dez.map((f) => f.produtos.length), [1, 1, 1, 1, 1], "10 filiais: 1 produto por folha (21 + 10 × 12,1 = 142mm; 2 apertados dariam 247,8mm)");

  const grande = montarFolhas([prod(1, 234, 2), prod(2, 234, 31), prod(3, 234, 2)], fornecedores);
  eq(grande.map((f) => f.produtos.map((x) => x.codProd)), [[1], [2], [3]],
    "um produto maior que a folha sai sozinho, nunca partido");

  const dois = montarFolhas([...Array.from({ length: 5 }, (_, i) => prod(i + 1, 234, 4)), prod(10, 500, 4), prod(11, 500, 4)], fornecedores);
  eq(dois.map((f) => [f.fornecedor.codFornec, f.produtos.length]), [[234, 2], [234, 2], [234, 1], [500, 2]],
    "fornecedor novo começa folha nova, com o cabeçalho dele");

  const semCadastro = montarFolhas([prod(1, 999, 1)], fornecedores);
  eq([semCadastro[0].fornecedor.codFornec, semCadastro[0].fornecedor.fornecedor], [999, ""],
    "fornecedor sem cabeçalho: folha com o código e o resto em branco");

  // Gabriel, 21/12/2026: o quadro mostrava uma estimativa (76 folhas) diferente do papel (69). Ele
  // passou a gerar o relatório ao abrir e mostrar a conta exata; a estimativa saiu.
  ok(rel.estimarFolhas === undefined, "a estimativa de folhas saiu: o quadro mostra a conta exata");
}

// ── Task 4: alíquotas em lotes e o hook do relatório ──
{
  const { readFileSync } = await import("node:fs");
  const lib = await import("@/lib/simuladorPreco.ts");
  ok(typeof lib.lotesDeCombinacoesRtc === "function", "existe lotesDeCombinacoesRtc");
  if (typeof lib.lotesDeCombinacoesRtc === "function") {
    const linhas = Array.from({ length: 250 }, (_, i) => ({ ncm: String(10000000 + i), cst: "0", cClassTrib: "1" }));
    linhas.push({ ncm: "10000000", cst: "000", cClassTrib: "000001" }); // repetida, já normalizada
    linhas.push({ ncm: null, cst: "000", cClassTrib: "000001" }); // sem NCM: fica de fora
    const lotes = lib.lotesDeCombinacoesRtc(linhas);
    eq(lotes.map((l) => l.length), [100, 100, 50], "250 combinações distintas: lotes de 100, 100 e 50");
    eq(lotes[0][0], { ncm: "10000000", cst: "000", cClassTrib: "000001" }, "normalizadas como no pedido da grade");
    eq(lib.lotesDeCombinacoesRtc([]), [], "sem combinação: nenhum lote");
  }
  const hookGrade = readFileSync("client-new-kpi/hooks/useSimuladorPreco.ts", "utf8");
  ok(hookGrade.includes("export async function buscarAliquotasRtc("), "useSimuladorPreco exporta buscarAliquotasRtc");
  ok(hookGrade.includes("export async function pedirAliquotasRtc("), "a chamada da calculadora é uma função só (pedirAliquotasRtc)");
  const usosDoPedido = hookGrade.match(/pedirAliquotasRtc\(codFilial/g) ?? [];
  ok(usosDoPedido.length === 2, "a grade e o relatório usam a mesma chamada", `${usosDoPedido.length} usos`);
  const hookRel = (() => { try { return readFileSync("client-new-kpi/hooks/useRelatorioPreCompra.ts", "utf8"); } catch { return ""; } })();
  ok(hookRel.includes('"/api/simulador-preco/relatorio"'), "useRelatorioPreCompra chama /api/simulador-preco/relatorio");
  ok(hookRel.includes("exigirMesmaBase("), "o relatório confere a base da resposta");
  ok(hookRel.includes("buscarAliquotasRtc("), "o relatório busca as alíquotas de todas as linhas");
  ok(!/localStorage|sessionStorage|indexedDB/.test(hookRel), "nada guardado no navegador");
}

// ── Task 5: a folha impressa ──
{
  const { readFileSync, existsSync } = await import("node:fs");
  const ler = (c) => (existsSync(c) ? readFileSync(c, "utf8") : "");
  const raiz = "client-new-kpi/components/simulador-preco/relatorio/";
  const folha = ler(raiz + "RelatorioPreCompra.tsx");
  const bloco = ler(raiz + "BlocoDoProduto.tsx");
  const cabecalho = ler(raiz + "CabecalhoDoRelatorio.tsx");
  const css = ler("client-new-kpi/app/globals.css");
  ok(folha.includes("createPortal("), "o relatório é desenhado fora da grade (portal no body)");
  ok(folha.includes("297mm 210mm"), "a folha é A4 deitada");
  ok(cabecalho.includes("Relatório Pré-Compra"), "o cabeçalho diz Relatório Pré-Compra");
  ok(cabecalho.includes("Página {folha.numero} de {folha.total}"), "Página X de Y");
  ok(cabecalho.includes("CIF") && cabecalho.includes("FOB"), "as caixas CIF e FOB, em branco");
  ok(cabecalho.includes("Contato") && cabecalho.includes("Pz Pgto") && cabecalho.includes("Emissão"), "contato, prazo e emissão");
  ok(cabecalho.includes("cenario.selo"), "o cenário com o selo");
  const ordem = ["Fil", "ICMS", "Últ. compra", "Última entrada", "Qt. fat. mês", "Estoque", "PV", "Simulado", "Tributação", "Compra", "Verba", "Reforma"];
  const posicoes = ordem.map((r) => bloco.indexOf(`>${r}`));
  ok(posicoes.every((p) => p >= 0), "o cabeçalho das colunas tem todos os grupos", ordem.filter((_, i) => posicoes[i] < 0).join(", "));
  ok(posicoes.every((p, i) => i === 0 || p > posicoes[i - 1]), "os grupos na ordem da spec");
  // Gabriel, 16/12/2026: o cabeçalho das colunas acima de CADA produto (ninguém se perde), e não
  // uma vez por folha; o peso e os dados do produto colados ao nome.
  ok(/<CabecalhoDasColunas[^>]*\/>/.test(bloco.slice(bloco.indexOf("export function BlocoDoProduto"))), "cada produto tem o seu cabeçalho das colunas");
  ok(!folha.includes("<CabecalhoDasColunas"), "a folha não repete o cabeçalho das colunas em cima");
  ok(/\.rpc-titulo \{[^}]*justify-content: flex-start;/.test(css), "PesoBr, Repos… logo depois do nome, não na ponta direita");
  ok(bloco.includes("PesoBr") && bloco.includes("Repos") && bloco.includes("Pick") && bloco.includes("Pis/Cof"), "o cabeçalho do produto");
  ok(bloco.includes("TOTAL"), "a linha de TOTAL");
  ok(bloco.includes("#{l.produto.ocorrencia}"), 'a linha "#2" marcada ao lado da filial');
  ok(css.includes(".relatorio-pre-compra"), "o CSS do relatório existe");
  ok(css.includes("html.imprimindo-relatorio"), "imprimindo o relatório, só ele vai ao papel");
  ok(/\.rpc-produto\s*\{[^}]*break-inside:\s*avoid/.test(css), "o produto não quebra entre folhas");
  ok(/\.rpc-folha\s*\{[^}]*break-after:\s*page/.test(css), "cada folha termina numa quebra de página");
}

// ── Task 6: o fluxo na página ──
{
  const { readFileSync, existsSync } = await import("node:fs");
  const ler = (c) => (existsSync(c) ? readFileSync(c, "utf8") : "");
  const page = ler("client-new-kpi/app/simulador-preco/page.tsx");
  const rodape = ler("client-new-kpi/components/simulador-preco/RodapeDaSelecao.tsx");
  const marcada = ler("client-new-kpi/lib/linhaMarcada.ts");
  const quadro = ler("client-new-kpi/components/simulador-preco/relatorio/QuadroDoRelatorio.tsx");
  for (const velho of ["imprimindoMarcadas", "RodapeDaImpressao", "textoDoQueImprime", "linhasParaImprimir", "contextoNaFolha", "folhaDasMarcadas"]) {
    ok(!page.includes(velho), `a página não tem mais ${velho}`);
  }
  ok(!page.includes('"impressao"'), 'a seleção da grade é só do carrinho (sem "impressao" no modo Simulação)');
  ok(!rodape.includes("export function RodapeDaImpressao"), "o rodapé da impressão saiu");
  for (const velho of ["linhasParaImprimir", "textoDoQueImprime", "contextoNaFolha"]) {
    ok(!marcada.includes(`export function ${velho}`), `linhaMarcada não exporta mais ${velho}`);
  }
  ok(page.includes("useRelatorioPreCompra()"), "a página usa o hook do relatório");
  ok(page.includes("<QuadroDoRelatorio"), "Exportar ▸ Imprimir abre o quadro do relatório");
  ok(page.includes("<RelatorioPreCompra"), "a página desenha as folhas do relatório");
  ok(page.includes('classList.add("imprimindo-relatorio")') && page.includes('classList.remove("imprimindo-relatorio")'),
    "imprimindo, só o relatório vai ao papel; depois, volta a grade");
  // A CONTA EXATA (Gabriel, 21/12/2026): abrir o quadro já gera o relatório; o quadro mostra
  // "Contando as folhas…" e depois o número de folhas montadas, o mesmo do diálogo de impressão.
  // Imprimir usa as folhas já prontas.
  ok(!page.includes("estimarFolhas"), "a página não usa mais a estimativa");
  ok(/const abrirRelatorio = \(\) => \{[\s\S]*?void prepararRelatorio\(\);[\s\S]*?\n  \};/.test(page), "abrir o quadro já gera o relatório");
  ok(/folhas=\{preparado\?\.folhas\.length \?\? null\}/.test(page), "o quadro recebe o número de folhas montadas (ou nada, enquanto conta)");
  ok(/const imprimirRelatorio = \(\) => \{\s*if \(preparado === null\) return;/.test(page), "Imprimir usa as folhas prontas, sem pedir de novo");
  ok(quadro.includes("folhas: number | null"), "o quadro: sem número de folhas até a conta chegar");
  // A ESPERA (Gabriel, 21/12/2026): a mesma linguagem do "Consultando produtos" — os 3 pontos no lugar
  // do número (a linha não muda de tamanho quando ele chega), a barra e UMA linha com o relógio.
  ok(/folhas === null \?[\s\S]{0,200}<PontosDaEspera \/>/.test(quadro), "os 3 pontos ficam no lugar do número de folhas");
  ok(/function PontosDaEspera[\s\S]*?className="pulsa /.test(quadro), "os pontos são os do Consultando produtos (pulsa)");
  ok(quadro.includes('className="cometa '), "a barra é a do Consultando produtos (cometa)");
  ok(quadro.includes("Montando as folhas") && /\{mm\}:\{ss\}/.test(quadro), "uma linha: Montando as folhas e o relógio");
  ok(!quadro.includes("Contando as folhas") && !quadro.includes("contando as folhas"), "sem o texto repetido de antes");
  ok(/function PontosDaEspera[\s\S]*?w-\[2ch\]/.test(quadro), "os pontos ocupam a largura de um número de dois dígitos: a linha quase não anda quando ele chega");
  ok(/disabled=\{folhas === null \|\| produtos === 0\}/.test(quadro), "Imprimir só depois da conta");
  ok(quadro.includes("Relatório Pré-Compra"), "o quadro: título");
  ok(quadro.includes("showModal") && quadro.includes("Cancelar") && quadro.includes("Imprimir"), "o quadro: dialog com Imprimir e Cancelar");
  ok(quadro.includes("{textoProdutos}") && quadro.includes('folhas.toLocaleString("pt-BR")'), "o quadro: N produtos · M folhas");

  // Revisão final (15/12/2026): o "Preparando" tem saída — Cancelar aborta e a impressão não abre depois.
  const hook = ler("client-new-kpi/hooks/useRelatorioPreCompra.ts");
  ok(hook.includes("signal }: { pedido: PedidoDePagina; signal: AbortSignal }"), "o hook recebe o sinal de cancelar");
  ok(hook.includes("filtro, { signal })") && hook.includes("relatorio.linhas, signal)"), "o sinal vai ao POST e à calculadora");
  ok(page.includes("new AbortController()") && page.includes("geracao.current?.abort()"), "Cancelar aborta a geração");
  ok(page.indexOf("controle.signal.aborted") > -1 && page.indexOf("controle.signal.aborted") < page.indexOf("window.print()"),
    "cancelado: não monta as folhas");
  ok(!quadro.includes("disabled={gerando} className") && !quadro.includes("if (!gerando) onCancelar()"),
    "o Cancelar e o Esc funcionam durante o Preparando");
  ok(page.includes("catch (e)") && page.includes("setErroDoPapel("), "erro ao montar as folhas aparece no quadro");

  // A MEMÓRIA (Gabriel, 23/12/2026, spec relatorio-mais-rapido): a resposta leva custo, margem, faturamento e
  // contatos. Depois de imprimir ou cancelar ela sai na hora, sem os 5 minutos do React Query.
  const corpoDoImprimir = page.slice(page.indexOf("const imprimirRelatorio = () => {"), page.indexOf("const montarOPapel"));
  ok(/finally \{[\s\S]*?relatorio\.limpar\(\);[\s\S]*?\n {4}\}/.test(corpoDoImprimir), "depois de imprimir, a tela descarta a resposta (mesmo se a impressão falhar)");
  const corpoDoFechar = page.slice(page.indexOf("const fecharRelatorio = () => {"), page.indexOf("const imprimirRelatorio"));
  ok(corpoDoFechar.includes("relatorio.limpar()"), "ao cancelar, a tela descarta a resposta");
  ok(/useMutation\(\{[\s\S]*?gcTime: 0,/.test(hook), "o React Query não guarda a resposta depois do uso (gcTime 0)");
  ok(!/localStorage|sessionStorage/.test(hook), "nada do relatório vai ao navegador");

  if (rel && typeof rel.regiaoNoPapel === "function") {
    const { regiaoNoPapel } = rel;
    eq(regiaoNoPapel([{ codFilial: "7", numRegiao: 1, nome: "MINAS GERAIS" }, { codFilial: "27", numRegiao: 1, nome: "MINAS GERAIS" }]),
      "1 — MINAS GERAIS", "região única: número e nome");
    eq(regiaoNoPapel([{ codFilial: "7", numRegiao: 1, nome: null }, { codFilial: " 27", numRegiao: 83, nome: null }]),
      "F7: 1 · F27: 83", "regiões diferentes: por filial");
    eq(regiaoNoPapel([{ codFilial: "7", numRegiao: 90, nome: null }]), "90", "região sem nome: só o número");
  } else {
    ok(false, "existe regiaoNoPapel");
  }
}

// ── Cores por etapa, linhas e rótulos (Gabriel, 15/12/2026, depois da conferência) ──
{
  const { readFileSync } = await import("node:fs");
  const papel = await importar("@/components/simulador-preco/relatorio/formatoDoPapel.ts");
  if (papel) {
    const { LARGURAS_MM, ETAPAS_DAS_COLUNAS, rotulosDosMeses, MARGEM_LATERAL_MM } = papel;
    eq([LARGURAS_MM?.length, ETAPAS_DAS_COLUNAS?.length], [26, 26], "26 colunas, cada uma com a sua etapa");
    // Letra de 8pt (Gabriel, 16/12/2026). O maior conteúdo de cada coluna, medido na Geist a 8pt no
    // navegador (mm; negrito onde a célula pode sair colorida ou digitada). A coluna tem de caber ele
    // + 1,2mm de recuo + 0,2mm de fio: um número que não cabe é cortado PELA ESQUERDA ("1.234,56"
    // viraria "234,56"). null = coluna de texto curto, sem medida.
    const MAIOR = [7.13, 7.1, null, 11.29, 12.87, 11.29, 9.03, 9.03, 9.03, 9.03, 9.03, 10.21, 8.31, 11.29,
      12.1, 7.53, 9.03, 9.64, 12.1, 8.0, 8.0, 8.5, 8.5, 11.29, 11.29, 10.7];
    const apertadas = (LARGURAS_MM ?? []).flatMap((mm, i) => (MAIOR[i] != null && mm < MAIOR[i] + 1.4 ? [i] : []));
    eq(apertadas, [], "a 8pt, toda coluna cabe o seu maior número (data, R$ 1.234,56, s/giro em negrito)");
    const soma = Math.round((LARGURAS_MM ?? []).reduce((a, b) => a + b, 0) * 10) / 10;
    ok(MARGEM_LATERAL_MM === 6 && soma <= 297 - 2 * 6, `as larguras (${soma}mm) cabem nos 285mm da A4 deitada com margem lateral de 6mm`);
    const faixa = (etapa) => ETAPAS_DAS_COLUNAS?.flatMap((e, i) => (e === etapa ? [i] : []));
    eq(faixa("hoje"), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13], "Hoje: Fil até PV·MC");
    eq(faixa("simulado"), [14], "Simulado: Fut/Fin");
    eq(faixa("tributacao"), [15, 16], "Tributação: %IPI/%ST e %IVA");
    eq(faixa("negociacao"), [17, 18, 19, 20], "Negociação: Compra e Verba");
    eq(faixa("reforma"), [21, 22, 23, 24, 25], "Reforma: as 5 colunas");
    // Gabriel, 15/12/2026: "Atual" e os três anteriores pelo NOME do mês da emissão.
    eq(rotulosDosMeses?.(new Date(2026, 11, 15)), ["Atual", "Nov", "Out", "Set"], "dezembro: Atual · Nov · Out · Set");
    eq(rotulosDosMeses?.(new Date(2027, 0, 5)), ["Atual", "Dez", "Nov", "Out"], "janeiro volta ao ano anterior");
  }
  const css = readFileSync("client-new-kpi/app/globals.css", "utf8");
  const cssDoPapel = css.slice(css.indexOf("O RELATÓRIO PRÉ-COMPRA"));
  ok(/\.relatorio-pre-compra \{[^}]*font-size: 8pt;/.test(cssDoPapel), "os números do papel em 8pt (Gabriel, 16/12/2026; eram 7pt)");
  ok(/\.rpc-colunas th \{[^}]*font-size: 7pt;/.test(cssDoPapel), "os títulos das colunas ficam em 7pt: não cortam nas colunas estreitas");
  const rel = readFileSync("client-new-kpi/components/simulador-preco/relatorio/RelatorioPreCompra.tsx", "utf8");
  ok(rel.includes("MARGEM_LATERAL_MM"), "a margem lateral do @page vem da mesma constante das larguras");
  ok(/"--rpc-respiro": `\$\{folha\.respiro\}mm`/.test(rel), "cada folha passa o seu respiro ao CSS");
  ok(/"--rpc-vao": `\$\{folha\.vao\}mm`/.test(rel), "cada folha passa o seu vão ao CSS");
  ok(/"--rpc-aperto": String\(folha\.aperto\)/.test(rel), "cada folha passa o seu aperto ao CSS");
  ok(/\.rpc-produto tbody td \{[^}]*line-height: calc\(1\.15 - 0\.15 \* var\(--rpc-aperto, 0\)\)/.test(cssDoPapel), "o aperto encolhe a entrelinha dos números de 1,15 até 1,0");
  ok(/\.rpc-produto tbody tr\.rpc-rotulos th \{[^}]*line-height: calc\(1\.05 - 0\.05 \* var\(--rpc-aperto, 0\)\)[^}]*padding-top: calc\(0\.3mm \* \(1 - var\(--rpc-aperto, 0\)\)\)/.test(cssDoPapel),
    "o aperto encolhe a entrelinha dos rótulos até 1,0 e tira a folga de cima");
  ok(/\.rpc-produto \{[^}]*margin-top: calc\(1\.4mm \+ var\(--rpc-vao/.test(cssDoPapel), "o vão abre acima de cada produto");
  // COR POR LINHA (Gabriel, 18/12/2026; substitui as filiais alternadas de 16/12): a linha 1 — no título
  // e nos números — leva um fundo mais escuro; a linha 2, nenhum. Um fio fino separa as duas linhas; um
  // fio mais forte separa as filiais.
  const blocoLinhas = readFileSync("client-new-kpi/components/simulador-preco/relatorio/BlocoDoProduto.tsx", "utf8");
  ok(!/cinza/.test(blocoLinhas) && !/rpc-cinza/.test(cssDoPapel), "acabou a alternância de cor por filial");
  const ESCURO = /background: rgb\(0 0 0 \/ 0\.0\d\)/;
  const regra = (seletor) => (cssDoPapel.match(new RegExp(seletor.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + " \\{[^}]*\\}")) ?? [""])[0];
  ok(ESCURO.test(regra(".rpc-produto tbody tr.rpc-l1 td")), "linha 1 dos números: fundo mais escuro, semitransparente");
  ok(ESCURO.test(regra(".rpc-produto tbody tr.rpc-r1 th")), "rótulos da linha 1: o mesmo fundo mais escuro");
  ok(!/background/.test(regra(".rpc-produto tbody tr.rpc-l2 td")), "linha 2 dos números: sem fundo");
  ok(/border-bottom: 0\.2mm solid #b8bec6/.test(regra(".rpc-produto tbody tr.rpc-l1 td")), "fio fino entre a linha 1 e a 2 dos números");
  ok(/border-bottom: 0\.3mm solid #6b7280/.test(regra(".rpc-produto tbody tr.rpc-l2 td")), "fio mais forte entre as filiais");
  ok(regra(".rpc-produto tbody tr.rpc-l1 td").match(ESCURO)?.[0] === regra(".rpc-produto tbody tr.rpc-r1 th").match(ESCURO)?.[0], "rótulos e números da linha 1 com o MESMO tom");
  ok(/\.rpc-produto tbody td \{[^}]*var\(--rpc-respiro/.test(cssDoPapel), "as linhas das filiais abrem o respiro da folha");
  const bloco = readFileSync("client-new-kpi/components/simulador-preco/relatorio/BlocoDoProduto.tsx", "utf8");
  for (const [etapa, cor] of [["simulado", "#e8f6ef"], ["tributacao", "#f1f3f5"], ["negociacao", "#e9f0fd"], ["reforma", "#f1ecfb"]]) {
    ok(css.includes(`col.rpc-e-${etapa} {`) && css.includes(cor), `a etapa ${etapa} pinta a coluna de ${cor}`);
  }
  ok(!css.includes("#eef3fb"), "a Reforma deixou o azul parecido com o da Compra");
  ok(css.includes("col.rpc-inicio-etapa") && css.includes("0.4mm"), "fio de 0,4mm entre etapas");
  ok(css.includes("0.2mm solid #b8bec6"), "fio fino de 0,2mm entre colunas");
  ok(css.includes(".rpc-produto {") && css.includes("border-top: 0.5mm solid #000"), "fio preto de 0,5mm entre produtos");
  ok(bloco.includes("rpc-e-${ETAPAS_DAS_COLUNAS[i]}"), "o <col> leva a classe da etapa");
  // Os títulos não quebram linha (o cabeçalho em cada produto tem de ser baixo): "Últ. compra" no grupo,
  // e NET/GROSS em cima com "dep." embaixo.
  ok(bloco.includes(">Últ. compra<") && !bloco.includes("Ult.Pr Compra"), "o grupo Últ. compra, curto");
  ok(bloco.includes(">P.Pend<") && !bloco.includes(">P:<"), "o pedido pendente se chama P.Pend (Gabriel, 16/12/2026; era P:)");
  ok(bloco.includes(">NET<") && bloco.includes(">GROSS<") && (bloco.match(/>dep\.</g) ?? []).length === 2, "NET e GROSS com dep. na segunda linha");
  const { LARGURAS_MM: L } = (await importar("@/components/simulador-preco/relatorio/formatoDoPapel.ts")) ?? {};
  ok((L?.[21] ?? 0) >= 9.02 + 1.4 && (L?.[22] ?? 0) >= 9.02 + 1.4, "CBS R$ e IBS R$ (9,02mm a 7pt negrito) cabem sem quebrar");
  ok(css.includes("white-space: normal") && css.includes(".rpc-colunas th"), "o título da coluna quebra linha em vez de cortar");
}

// ── Cor no número (Gabriel, 15/12/2026): cobertura, simulado × PV, Dif da Reforma, o digitado ──
{
  const { readFileSync } = await import("node:fs");
  const r = rel ?? {};
  const { coberturaEmMeses, sinalDaCobertura, sinalDoPreco, sinalDaDiferenca, COBERTURA_MINIMA, COBERTURA_MAXIMA } = r;
  if (typeof coberturaEmMeses === "function") {
    eq([COBERTURA_MINIMA, COBERTURA_MAXIMA], [1, 3], "limites fixos: 1 e 3 meses");
    eq(coberturaEmMeses(360, 60), 6, "Disp 360 ÷ G. Mês 60 = 6 meses");
    eq(coberturaEmMeses(0, 60), 0, "sem estoque e com giro: 0 mês");
    eq(coberturaEmMeses(188, 0), Infinity, "com estoque e sem giro: parado");
    eq(coberturaEmMeses(0, 0), null, "sem estoque e sem giro: nada a dizer");
    eq(coberturaEmMeses(null, 60), null, "sem disponível: nada");
    eq([sinalDaCobertura(0.5), sinalDaCobertura(1), sinalDaCobertura(3), sinalDaCobertura(3.01), sinalDaCobertura(Infinity), sinalDaCobertura(null)],
      ["falta", null, null, "parado", "parado", null], "menos de 1 mês: falta; mais de 3 (ou sem giro): parado");
    eq([sinalDoPreco(28.495, 33.98), sinalDoPreco(35, 33.98), sinalDoPreco(33.98, 33.98), sinalDoPreco(null, 33.98), sinalDoPreco(30, null), sinalDoPreco(30, 0)],
      ["desce", "sobe", null, null, null, null], "simulado abaixo do PV: desce; acima: sobe");
    eq([sinalDaDiferenca(-0.6795), sinalDaDiferenca(0.2), sinalDaDiferenca(0), sinalDaDiferenca(null)],
      ["barateia", "encarece", null, null], "Reforma: negativa barateia, positiva encarece");
  } else {
    ok(false, "existem coberturaEmMeses e os sinais");
  }
  const css = readFileSync("client-new-kpi/app/globals.css", "utf8");
  const bloco = readFileSync("client-new-kpi/components/simulador-preco/relatorio/BlocoDoProduto.tsx", "utf8");
  for (const classe of ["rpc-falta", "rpc-parado", "rpc-desce", "rpc-sobe", "rpc-barateia", "rpc-encarece", "rpc-digitado"]) {
    ok(css.includes(`.${classe}`) && bloco.includes(classe.replace("rpc-", "")), `a cor ${classe} existe e é usada`);
  }
  ok(bloco.includes(">Cobe<"), "a coluna Estoque ganha o rótulo Cobe");
  // As duas coberturas (Gabriel, 17/12/2026): a dos 3 meses na Cobe (linha 1); a do ritmo na linha 2
  // da coluna Res, no lugar do Furo (sempre 0 na 9815). "6,5 m · 4,3 m" não cabia nos 9,8mm da Cobe
  ok(!bloco.includes(">Furo<") && bloco.includes(">Cobe.R<"), "a linha 2 da coluna Res troca Furo por Cobe.R");
  ok(!/qtFuro/.test(bloco), "o Furo não sai mais no papel");
  ok(!bloco.includes('{" · "}'), "nenhuma célula junta duas contas com ' · '");
  ok(/textoDoRitmo\(l\.ritmo, noRitmo, "papel"\)/.test(bloco), "a linha mostra a cobertura no ritmo com o texto curto do papel");
  ok(/t\.coberturaRitmo/.test(bloco), "o TOTAL também tem a cobertura no ritmo");
  ok((bloco.match(/cor\(sinalDaCobertura\(/g) ?? []).length >= 2, "cada cobertura com a sua cor");
  {
    const l2 = (bloco.match(/<tr className="rpc-l2">[\s\S]*?<\/tr>/) ?? [""])[0];
    const celulas = l2.match(/<td\b|<CelulaDoRitmo\b/g) ?? [];
    // A Fil ocupa as duas linhas (rowSpan 2, Gabriel 18/12/2026): a linha 2 começa no %CKT, uma célula a menos.
    ok(celulas[9] === "<CelulaDoRitmo", "na linha 2 da filial, a Cobe.R é a 10ª célula (a coluna Res; a Fil vem da linha 1)", String(celulas[9]));
    const l1 = (bloco.match(/<tr className="rpc-l1">[\s\S]*?<\/tr>/) ?? [""])[0];
    ok(/<RotulosDasColunas linha=\{1\}[^>]*>\s*(?:\{\/\*[\s\S]*?\*\/\}\s*)?<td rowSpan=\{4\} className="rpc-fil">/.test(bloco), "a Fil é a 1ª célula da filial e ocupa as 4 linhas (rótulos e números)");
    ok(/<small>#\{/.test(bloco), "o '#2' vai embaixo do número, menor");
    const cssFil = (css.match(/\.rpc-produto td\.rpc-fil \{[^}]*\}/) ?? [""])[0];
    ok(/font-size: 10pt/.test(cssFil) && /font-weight: 700/.test(cssFil) && /vertical-align: middle/.test(cssFil) && /text-align: center/.test(cssFil),
      "a Fil em destaque: 10pt, negrito, no meio das duas linhas");
    ok(/\.rpc-produto tbody tr\.rpc-r1 td\.rpc-fil \{[^}]*background: none/.test(css), "a Fil não leva o fundo escuro da linha 1 (é das 4 linhas)");
    // RÓTULO EM CADA FILIAL (Gabriel, 21/12/2026): rótulo da linha 1, números da linha 1, rótulo da
    // linha 2, números da linha 2. O cabeçalho do produto fica só com os grupos; o TOTAL, sem rótulos.
    const fonteN = bloco.replace(/\r\n/g, "\n");
    const cabecalho = (fonteN.match(/function CabecalhoDasColunas[\s\S]*?<\/thead>/) ?? [""])[0];
    ok(cabecalho.includes("rpc-grupos") && !cabecalho.includes("rpc-rotulos"), "o cabeçalho do produto tem só a faixa dos grupos");
    const filial = (fonteN.match(/function LinhasDaFilial[\s\S]*?\n\}\n/) ?? [""])[0];
    const ordem = ["<RotulosDasColunas linha={1}", '<tr className="rpc-l1">', "<RotulosDasColunas linha={2}", '<tr className="rpc-l2">'].map((x) => filial.indexOf(x));
    ok(ordem.every((p, i) => p >= 0 && (i === 0 || p > ordem[i - 1])), "cada filial: rótulos 1, números 1, rótulos 2, números 2", ordem.join(","));
    const rot = (fonteN.match(/function RotulosDasColunas[\s\S]*?\n\}\n/) ?? [""])[0];
    ok(/<tr className="rpc-rotulos rpc-r1">/.test(rot) && /<tr className="rpc-rotulos rpc-r2">/.test(rot), "as duas linhas de rótulos com as classes rpc-r1 e rpc-r2");
    ok(/rowSpan=\{4\} className="rpc-reforma rpc-motivo"/.test(rot), "sem Reforma, o motivo ocupa as 4 linhas da filial");
    // O TOTAL COM TÍTULOS (Gabriel, 21/12/2026): como as filiais — rótulos 1, somas 1, rótulos 2, somas 2.
    const total = (fonteN.match(/function LinhasDoTotal[\s\S]*?\n\}\n/) ?? [""])[0];
    const ordemT = ["<RotulosDoTotal linha={1}", '<tr className="rpc-total rpc-l1">', "<RotulosDoTotal linha={2}", '<tr className="rpc-total rpc-l2">'].map((x) => total.indexOf(x));
    ok(ordemT.every((p, i) => p >= 0 && (i === 0 || p > ordemT[i - 1])), "o TOTAL: rótulos 1, somas 1, rótulos 2, somas 2", ordemT.join(","));
    const rotT = (fonteN.match(/function RotulosDoTotal[\s\S]*?\n\}\n/) ?? [""])[0];
    const titulos = (trecho) => [...trecho.matchAll(/<th[^>]*>([^<{]*)<\/th>|<th[^>]*\/>/g)].map((m) => (m[1] ?? "").trim());
    const r1T = (rotT.match(/<tr className="rpc-total rpc-rotulos rpc-r1">[\s\S]*?<\/tr>/) ?? [""])[0];
    const r2T = (rotT.match(/<tr className="rpc-total rpc-rotulos rpc-r2">[\s\S]*?<\/tr>/) ?? [""])[0];
    ok(/\{meses\.map\(\(m\) => \(\s*<th key=\{m\}>\{m\}<\/th>/.test(r1T), "linha 1: os 4 meses com o nome de cada um");
    eq(titulos(r1T), ["Res", "Disp", "Cobe", "Qde"], "linha 1: Res, Disp, Cobe e a Qde da Compra");
    eq(titulos(r2T), ["P.Pend", "Tr:", "G. Mês", "", "Cobe.R", "Avar", "Venc", "Bonif"], "linha 2: os títulos das filiais, a Bonif no fim");
    ok(/<td colSpan=\{4\} rowSpan=\{4\} className="rpc-anotacoes">\s*<small>Anotações:<\/small>\s*<\/td>/.test(r1T), "Anotações de PV · MC até Tributação, nas 4 linhas do TOTAL");
    ok(/<td colSpan=\{8\} rowSpan=\{4\} className="rpc-anotacoes">\s*<small>Anotações:<\/small>\s*<\/td>/.test(r1T), "Anotações do Preço da Compra ao fim da Reforma, nas 4 linhas");
    ok(/<RotulosDoTotal linha=\{1\} meses=\{meses\}>\s*<td colSpan=\{6\} rowSpan=\{4\} className="rpc-total-rotulo">\{rotulo\}<\/td>/.test(total), "o TOTAL ocupa 6 colunas e as 4 linhas");
    const t1 = (total.match(/<tr className="rpc-total rpc-l1">[\s\S]*?<\/tr>/) ?? [""])[0];
    const t2 = (total.match(/<tr className="rpc-total rpc-l2">[\s\S]*?<\/tr>/) ?? [""])[0];
    ok(t1 !== "" && t2 !== "" && !/colSpan/.test(t1 + t2), "as linhas das somas não repetem o TOTAL nem as caixas");
    ok(/<CelulaDoRitmo/.test(t2), "na linha 2 do TOTAL também");
    ok(!bloco.includes("rpc-total-legenda") && !css.includes("rpc-total-legenda"), "os rótulos da %IVA saíram: os títulos estão nas linhas cinza");
    ok(/\.rpc-produto tr\.rpc-total\.rpc-r1 > \* \{[^}]*border-top: 0\.2mm solid #000/.test(css), "o fio preto em cima do TOTAL, agora na linha dos rótulos");
    const resumoF = readFileSync(new URL("../../../../client-new-kpi/components/simulador-preco/relatorio/ResumoDoFornecedor.tsx", import.meta.url), "utf8");
    ok(/<LinhasDoTotal [^>]*meses=\{/.test(resumoF), "o TOTAL FORNECEDOR também com os títulos");
    const cinza = (css.match(/\.rpc-produto tbody tr\.rpc-rotulos th \{[^}]*\}/) ?? [""])[0];
    ok(/color: #000/.test(cinza) && /font-size: 6pt/.test(cinza) && /font-weight: 700/.test(cinza), "rótulos em preto, 6pt, em negrito (Gabriel, 21/12/2026)");
    const anot = (css.match(/\.rpc-produto \.rpc-total td\.rpc-anotacoes \{[^}]*\}/) ?? [""])[0];
    ok(/vertical-align: top/.test(anot) && /text-align: left/.test(anot) && /background: #fff/.test(anot), "a caixa: em branco, com o texto no canto de cima à esquerda");
    ok(/\.rpc-produto \.rpc-total td\.rpc-anotacoes small \{[^}]*font-size: 5\.5pt/.test(css), '"Anotações:" pequeno (5,5pt)');
    ok(/\.rpc-produto \.rpc-total td\.rpc-total-rotulo \{[^}]*text-align: center;[^}]*vertical-align: middle;/.test(css), "o TOTAL centralizado, na horizontal e na vertical");
  }
}

// ── O TRAÇO NO ZERO (Gabriel, 21/12/2026): a célula que sairia zerada sai com "-"; a vazia continua vazia ──
{
  const papel = await importar("@/components/simulador-preco/relatorio/formatoDoPapel.ts");
  if (papel) {
    const { ouTraco, num, qtd } = papel;
    eq(["0", "0,00", "0,0000", "0,00%", "0,000%", "-0,00", "−0,00", "+0,000%"].map(ouTraco), Array(8).fill("-"), "zero em qualquer formato vira -");
    eq(["", "1", "0,01", "10,00", "−0,0826", "0,8 m", "s/vnd", "—", "09/10/26", "ST"].map(ouTraco),
      ["", "1", "0,01", "10,00", "−0,0826", "0,8 m", "s/vnd", "—", "09/10/26", "ST"], "o resto fica como está (vazio, número, cobertura, data, texto)");
    eq([ouTraco(num(0.001, 2)), ouTraco(qtd(0)), ouTraco(num(null, 2))], ["-", "-", ""], "zero depois de arredondar também; nulo continua vazio");
  }
  const { readFileSync } = await import("node:fs");
  const bloco = readFileSync(new URL("../../../../client-new-kpi/components/simulador-preco/relatorio/BlocoDoProduto.tsx", import.meta.url), "utf8");
  ok(/const num = \([^)]*\)[^\n]*ouTraco\(/.test(bloco) && /const qtd = \([^)]*\)[^\n]*ouTraco\(/.test(bloco), "no produto, num e qtd passam pelo traço");
  ok(/const pct = [^\n]*ouTraco\(/.test(bloco) && /const v4 = [^\n]*ouTraco\(/.test(bloco), "no produto, pct e v4 passam pelo traço");
  ok((bloco.match(/ouTraco\(textoDiferenca\(/g) ?? []).length === 2, "a Dif % e a Dif R$ zeradas também");
  // O traço CENTRALIZADO (Gabriel, 21/12/2026): numa célula de número, alinhado à direita, o "-" ficava colado na borda.
  ok(/const TRACO = <span className="rpc-traco">-<\/span>/.test(bloco), "o traço sai num span próprio");
  const cssTraco = readFileSync(new URL("../../../../client-new-kpi/app/globals.css", import.meta.url), "utf8").match(/\.rpc-produto td \.rpc-traco \{[^}]*\}/)?.[0] ?? "";
  ok(/display: block/.test(cssTraco) && /text-align: center/.test(cssTraco), "o traço fica no meio da célula");
  // COMPRA E VERBA sem nada digitado também com o traço (Gabriel, 21/12/2026: antes, em branco).
  for (const campo of ["l.compra.qde", "l.compra.preco", "l.verba.pct", "l.verba.valor", "l.compra.bonif"]) {
    ok(new RegExp(`semDado\\([^)]*${campo.replace(/\./g, "\\.")}`).test(bloco), `${campo} sem valor sai com o traço`);
  }
  ok(!bloco.includes("t.compraQde || null") && !bloco.includes("t.compraBonif || null"), "no TOTAL, a Compra zerada também sai com o traço");
}
// ── TUDO CENTRALIZADO (Gabriel, 21/12/2026): os dados das células do produto e do TOTAL no meio ──
{
  const { readFileSync } = await import("node:fs");
  const css = readFileSync(new URL("../../../../client-new-kpi/app/globals.css", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const regra = css.match(/\n\.relatorio-pre-compra \.rpc-produto td \{[^}]*\}/)?.[0] ?? "";
  ok(/text-align: center/.test(regra), "as células do produto ficam centralizadas");
  // Mais forte que o .relatorio-pre-compra .rpc-num (à direita), que segue valendo no resumo do fornecedor.
  ok(/\.relatorio-pre-compra \.rpc-num \{\s*text-align: right;/.test(css), "o resumo do fornecedor continua com os números à direita");
  ok(/\.rpc-produto \.rpc-total td\.rpc-anotacoes \{[^}]*text-align: left/.test(css), "as Anotações continuam no canto esquerdo");
}
console.log(`sp67: ${conferencias - falhas}/${conferencias} conferências OK`);
process.exit(falhas === 0 ? 0 : 1);
