/**
 * sp67: o Relatório Pré-Compra no front (plano 2026-12-15, Tasks 3 a 6). Sem banco e sem rede.
 *
 *   Task 3 — a linha do papel (digitado, NET, preço simulado, Reforma) e as folhas (2 por folha, nenhum produto partido,
 *            fornecedor novo = folha nova, a sobra da folha vira espaço para anotar).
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
const { reformaDaLinha, chaveRtcDoProduto, aliquotaEfetiva } = await import("@/lib/reformaDaLinha.ts");
const { percentuaisEfetivos, stEfetivo } = await import("@/lib/simuladorPreco.ts");

if (rel) {
  const {
    ALTURA_UTIL_DA_FOLHA_MM, ALTURA_FIXA_DO_PRODUTO_MM, ALTURA_MINIMA_DA_FILIAL_MM, ALTURA_MAXIMA_DA_FILIAL_MM, VAO_ENTRE_PRODUTOS_MM,
    ANOTACOES_MINIMAS_MM, PRODUTOS_POR_FOLHA, linhaDoRelatorio, agruparProdutos, totalDoProduto, montarFolhas,
  } = rel;

  // ── Constantes ──
  // A 7pt, com o nome em cima de cada valor (Gabriel, 30/12/2026), medido no navegador: cabeçalho da folha 13,3mm; por
  // produto, os grupos (3,8), o TOTAL (10) e os fios (0,8); cada filial, de 9,4 a 12,4mm. O resto da folha é espaço para
  // anotar, pelo menos 7mm por produto.
  eq([ALTURA_UTIL_DA_FOLHA_MM, ALTURA_FIXA_DO_PRODUTO_MM, ALTURA_MINIMA_DA_FILIAL_MM, ALTURA_MAXIMA_DA_FILIAL_MM, VAO_ENTRE_PRODUTOS_MM, ANOTACOES_MINIMAS_MM, PRODUTOS_POR_FOLHA],
    [179.5, 14.6, 9.4, 12.4, 2.4, 7, 2], "as alturas da folha a 7pt; até 2 produtos por folha");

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
      aliquotaEfetiva: aliquotaEfetiva(r), cbsIbs: Number((r.cbs + r.ibs).toFixed(10)), net: r.baseSaida, gross: r.precoNovo,
      difValor: esperado.difReais, difPct: esperado.difPct,
    }, "Reforma calculada: os mesmos números da grade");
    // UMA COLUNA SÓ (Gabriel, 29/12/2026): CBS e IBS somados. O cenário do teste é o de 2027: 11,2% e 0,1%.
    eq(comAjuste.reforma.aliquotaEfetiva, 11.3, "Alíquota Efetiva: 11,2 + 0,1 = 11,3%");
    ok(comAjuste.reforma.cbsIbs > 0 && Math.abs(comAjuste.reforma.cbsIbs - comAjuste.reforma.net * 0.113) < 1e-4, "CBS+IBS R$: 11,3% do NET dep.", comAjuste.reforma.cbsIbs);
  }
  // A ST DE ENTRADA NO PAPEL (Gabriel, 23/12/2026): o valor e o % são os da coluna "ST entrada" da grade.
  {
    // O 48446 na F24, lido na homologação: custo 15,360334, IVA 51,19, alíquotas 18 e 12.
    const comSt = { vlUltPCompra: 15.360334, percIva: 51.19, percAliqInt: 18, percAliqExt: 12, percSt: 0 };
    const doSql = linhaDoRelatorio(produto(comSt), undefined, undefined, ctx(), null);
    eq(doSql.stEntrada, { valor: 2.336952, pct: 15.2142 }, "ST ult ent: 15,360334 × 15,2142%, mesmo com o PERCST do cadastro zerado");
    const digitado = linhaDoRelatorio(produto({ ...comSt, percIpi: 0 }), { preco: "10", precoNet: true }, undefined, ctx(), null);
    eq(digitado.stEntrada, { valor: 1.52142, pct: 15.2142 }, "com o NET digitado, a ST acompanha o digitado, como na grade");
    eq(linhaDoRelatorio(p, undefined, undefined, ctx(), null).stEntrada, { valor: 0, pct: 0 }, "sem ST na última entrada: zero (sai o traço)");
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
  // 2 PRODUTOS POR FOLHA (Gabriel, 23/12/2026; eram até 3 desde 16/12), mesmo quando caberiam mais. Desde 30/12/2026,
  // com o nome em cima de cada valor, dois produtos cabem juntos até 7 filiais cada: a empresa inteira tem 6.
  for (const n of [1, 2, 3, 4, 5, 6, 7]) eq(folhas(5, n).map((f) => f.produtos.length), [2, 2, 1], `${n} filial(is): 2 produtos por folha`);
  for (const n of [8, 12]) eq(folhas(2, n).map((f) => f.produtos.length), [1, 1], `${n} filiais: 1 por folha, porque 2 não deixariam espaço para anotar`);

  // A COR PADRÃO DA FILIAL (Gabriel, 23/12/2026: "independente da ordem"): sai só do código dela.
  const { corDaFilial } = rel;
  if (typeof corDaFilial === "function") {
    eq(["7", "12", "24", "25", "27", "34"].map(corDaFilial), [7, 4, 0, 1, 3, 2], "as seis filiais do simulador, cada uma com a sua cor");
    eq(corDaFilial.length, 1, "a cor só depende do código: não há como a consulta ou a ordem mudarem a cor");
    eq([" 7", "7 ", "07"].map(corDaFilial), [7, 7, 7], "código com espaço ou zero à esquerda: a mesma filial, a mesma cor");
    ok(Array.from({ length: 99 }, (_, i) => corDaFilial(String(i + 1))).every((n) => Number.isInteger(n) && n >= 0 && n <= 7), "toda filial de 1 a 99 tem uma das 8 cores");
    eq(["", "ABC"].map(corDaFilial), [0, 0], "filial sem código, ou com letra, não quebra o papel");
    ok(!("coresDasFiliais" in rel), "acabou a cor pela ordem das filiais da consulta");
  } else {
    ok(false, "existe corDaFilial");
  }

  // A ALTURA DE CADA PRODUTO (Gabriel, 30/12/2026: "2 produtos por página, para aproveitar melhor o espaço", com espaços em
  // branco para anotações). A filial tem de 9,4 a 12,4mm, a mesma nos dois produtos da folha; o que sobra vira
  // anotações, dividido igual. Não há mais aperto, respiro nem vão.
  const nove = Array.from({ length: 9 }, (_, i) => prod(i + 1, 234, 4));
  const f9 = montarFolhas(nove, fornecedores);
  const perto = (a, b) => Array.isArray(a) && a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 0.02);
  const alturas = (f, esperado, texto) => ok(perto([f.linha, ...(f.alturas ?? [])], esperado), texto, JSON.stringify([f.linha, f.alturas]));
  eq(f9.map((f) => f.produtos.length), [2, 2, 2, 2, 1], "9 produtos de 4 filiais: 2 por folha");
  alturas(f9[0], [12.4, 88.55, 88.55], "2 × 4 filiais: 12,4mm por filial e meia folha para cada produto");
  alturas(f9[4], [12.4, 121.85], "sozinho, o produto fica com metade da sobra para anotar: 14,6 + 49,6 + 57,65");
  alturas(folhas(2, 6)[0], [10.32, 88.55, 88.55], "2 × 6 filiais, a empresa inteira: 10,32mm por filial e 12mm de anotações em cada");
  alturas(folhas(2, 7)[0], [9.4, 88.55, 88.55], "2 × 7 filiais: a filial no mínimo de 9,4mm, e ainda 8mm de anotações");
  alturas(montarFolhas([prod(1, 234, 1), prod(2, 234, 6)], fornecedores)[0], [12.4, 57.55, 119.55], "1 e 6 filiais: a mesma altura de filial, e a mesma área de anotações, nos dois");
  alturas(folhas(1, 40)[0], [9.4, 390.6], "maior que a folha: sozinho, no mínimo, sem anotações");
  for (const f of [f9[0], folhas(2, 6)[0], folhas(2, 7)[0]]) {
    const usada = (f.alturas ?? []).reduce((s, h) => s + h, 0) + 2.4;
    ok(usada <= ALTURA_UTIL_DA_FOLHA_MM + 1e-9 && usada > ALTURA_UTIL_DA_FOLHA_MM - 0.1, "a folha de 2 produtos fica cheia, sem passar", String(usada));
    ok(Math.abs(f.alturaUsada - usada) < 0.02, "a altura usada conta os produtos e o espaço entre eles", String(f.alturaUsada));
  }
  ok(!("respiro" in f9[0]) && !("vao" in f9[0]) && !("aperto" in f9[0]), "acabaram o respiro, o vão e o aperto");
  eq(f9.map((f) => [f.numero, f.total]), [[1, 5], [2, 5], [3, 5], [4, 5], [5, 5]], "numeração: Página X de 5");
  eq(f9[0].fornecedor.contato, "JOSE EUCLIDES", "a folha leva o cabeçalho do fornecedor");
  eq(f9.flatMap((f) => f.produtos.map((x) => x.codProd)), [1, 2, 3, 4, 5, 6, 7, 8, 9], "a ordem é a de entrada");

  const dez = montarFolhas(Array.from({ length: 5 }, (_, i) => prod(i + 1, 234, 10)), fornecedores);
  eq(dez.map((f) => f.produtos.length), [1, 1, 1, 1, 1], "10 filiais: 1 produto por folha");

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
  // Os grupos e os nomes saem da lista (formatoDoPapel), conferida na seção das colunas. Cada produto tem os seus grupos
  // no topo (Gabriel, 16/12/2026: ninguém se perde), e não uma vez por folha.
  ok(/<CabecalhoDosGrupos[^>]*\/>/.test(bloco.slice(bloco.indexOf("export function BlocoDoProduto"))), "cada produto tem os seus grupos no topo");
  ok(!folha.includes("<CabecalhoDosGrupos"), "a folha não repete os grupos em cima");
  ok(bloco.includes("TOTAL"), "a linha de TOTAL");
  ok(bloco.includes("#{l.produto.ocorrencia}"), 'a linha "#2" marcada embaixo da filial');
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

// ── As colunas, a letra, a cor por filial e as linhas (Gabriel, 15 e 23/12/2026; o modelo é o de 30/12/2026) ──
{
  const { readFileSync } = await import("node:fs");
  const papel = await importar("@/components/simulador-preco/relatorio/formatoDoPapel.ts");
  const { COLUNAS_DO_PAPEL: COLUNAS = [], TITULO_DO_GRUPO = {}, LARGURA_DO_PAINEL_MM, titulosDoPapel, rotulosDosMeses, MARGEM_LATERAL_MM, escalaNoPapel, larguraNoPapel, tituloDaSoma, LETRA_DO_PAPEL_PT, LETRA_DO_RESUMO_PT } = papel ?? {};
  // UMA LISTA SÓ (Gabriel, 30/12/2026): os dois nomes, a largura e o grupo de cada coluna. O lugar do nome é do desenho, e
  // não daqui.
  eq(COLUNAS.map((c) => [c.cima, c.baixo]), [
    ["Fil", ""], ["ICMS", "%CKT"],
    ["Ult.Pr", "Cla"], ["NET", "ST ult ent"], ["Valor", "Data"], ["Qde", "C.Méd.F"],
    ["Atual", "P.Pend"], ["(mês −1)", "Tr:"], ["(mês −2)", "G. Mês"], ["(mês −3)", ""],
    ["Res", "Cobe.R"], ["Disp", "Avar"], ["Cobe", "Venc"],
    ["PV", "MC"], ["P.Revista", "P.Oferta"], ["Fut", "Fin"],
    ["%IPI", "%ST"], ["%IVA", ""],
    ["Qde", "Bonif"], ["Preço", ""], ["%", "R$"],
    ["Alíquota Efetiva", "CBS+IBS R$"], ["NET dep.", "GROSS dep."], ["Dif %", "Dif R$"],
  ], "as 24 colunas do modelo escolhido, com os títulos de cima e de baixo");
  eq(new Set(COLUNAS.map((c) => c.id)).size, 24, "cada coluna com o seu id");
  const grupos = COLUNAS.map((c) => c.grupo).filter((g, i, t) => g !== t[i - 1]);
  eq(grupos.map((g) => TITULO_DO_GRUPO[g]), ["", "", "Última compra e entrada", "Qt. fat. mês", "Estoque", "Preço de venda", "Simulado", "Tributação", "Compra", "Verba", "Reforma"], "os grupos, na ordem da 9815");
  eq(COLUNAS.filter((c) => c.escrever).map((c) => [c.grupo, c.cima]), [["compra", "Qde"], ["compra", "Preço"], ["verba", "%"]], "Compra e Verba são para escrever à mão");
  const soma = Math.round(COLUNAS.reduce((s, c) => s + c.mm, 0) * 10) / 10;
  eq([soma, LARGURA_DO_PAINEL_MM, MARGEM_LATERAL_MM], [253.2, 31.6, 6], "colunas 253,2mm e painel do produto 31,6mm");
  ok(soma + LARGURA_DO_PAINEL_MM <= 284.8 + 1e-9, "somam até 284,8mm: mais que a folha, e o Chrome encolhe a página inteira");
  if (typeof titulosDoPapel === "function") {
    const t = titulosDoPapel(["Atual", "Nov", "Out", "Set"]);
    eq(t.slice(6, 10), [["Atual", "P.Pend"], ["Nov", "Tr:"], ["Out", "G. Mês"], ["Set", ""]], "no papel, os meses saem pelo nome");
    eq([t.length, t[0], t[3]], [24, ["Fil", ""], ["NET", "ST ult ent"]], "e os outros títulos ficam como na lista");
  } else {
    ok(false, "existe titulosDoPapel");
  }
  // No TOTAL, o nome da soma leva "T." (Gabriel, 23/12/2026); as coberturas são divisão, e não soma.
  eq(["Disp", "G. Mês", "P.Pend", "Out", "Bonif", "Cobe", "Cobe.R", ""].map((t) => tituloDaSoma?.(t)), ["T.Disp", "T.G. Mês", "T.P.Pend", "T.Out", "T.Bonif", "Cobe", "Cobe.R", ""], "no TOTAL, o nome de cada soma leva T.; Cobe e Cobe.R, não");
  // Gabriel, 15/12/2026: "Atual" e os três anteriores pelo NOME do mês da emissão.
  eq(rotulosDosMeses?.(new Date(2026, 11, 15)), ["Atual", "Nov", "Out", "Set"], "dezembro: Atual · Nov · Out · Set");
  eq(rotulosDosMeses?.(new Date(2027, 0, 5)), ["Atual", "Dez", "Nov", "Out"], "janeiro volta ao ano anterior");

  // NENHUM NÚMERO SAI CORTADO (23/12/2026): o que não cabe diminui. A letra é uma só, Arial 7pt (Gabriel, 30/12/2026: "letras
  // menores e padronizadas"), e a largura de cada caractere é a da própria Arial.
  eq([LETRA_DO_PAPEL_PT, LETRA_DO_RESUMO_PT], [7, 7], "produto e resumo do fornecedor na mesma letra, 7pt");
  if (typeof escalaNoPapel === "function") {
    // [texto, negrito, mm medidos no navegador em 30/12/2026]
    const medidos = [["1.234,56", false, 9.61], ["12.345", true, 7.55], ["164.110", true, 8.79], ["1.234.567", true, 10.98], ["18,4 m", true, 7.69], ["s/giro", false, 6.04], ["s/vnd", false, 5.9],
      ["−0,3604%", false, 11.19], ["+10,3604%", false, 12.56], ["114,7487", false, 10.12], ["TRIB-E18%/S18%", false, 20.31], ["ST-E12%/S12%", false, 17.7], ["ST-IMPORTADO", false, 18.56], ["10/10/26", false, 9.61]];
    eq(medidos.filter(([t, n, mm]) => Math.abs(larguraNoPapel(t, n) - mm) > mm * 0.03).map(([t]) => t), [], "a largura calculada fica a menos de 3% da medida");
    const mm = Object.fromEntries(COLUNAS.map((c) => [c.id, c.mm]));
    // O conteúdo comum de cada coluna, no tamanho normal.
    const comuns = [["99,99", "ultPr"], ["99,9999", "net"], ["10/10/26", "ultEnt"], ["12.345", "qtUltEnt"], ["12.345", "mes0"], ["12.345", "mes1"], ["1.526,33", "mes2"], ["12.345", "res"], ["164.110", "disp"], ["18,4 m", "cobe"], ["100,00", "pv"], ["99,99", "revista"],
      ["99,9999", "fut"], ["99,99", "ipi"], ["58,72", "iva"], ["123.456", "compraQde"], ["99,9999", "compraPreco"], ["9,1234", "verba"], ["105,8672", "netDep"], ["−0,3604%", "dif"]];
    eq(comuns.filter(([t, c]) => escalaNoPapel(t, mm[c], false) !== 1).map(([t, c]) => `${c} ${t}`), [], "o conteúdo comum fica no tamanho normal");
    const cabe = ([t, c, n]) => larguraNoPapel(t, n) * escalaNoPapel(t, mm[c], n) <= mm[c] - 0.7 + 1e-9;
    eq([["1.234,56", "ultPr", false], ["1.234,5678", "net", false], ["1.234.567", "mes0", true], ["1.234.567", "disp", true], ["177,0 m", "cobe", true], ["1.234,5678", "fut", false], ["+110,3604%", "dif", false]].filter((x) => !cabe(x)), [], "o raro diminui e cabe na sua coluna, sem cortar");
    eq([escalaNoPapel("X".repeat(80), mm.icms, false), escalaNoPapel("", mm.icms, false)], [0.55, 1], "o piso é 55%; célula vazia, normal");
    // O ICMS comprido diminui, numa linha só: o nome em cima do valor não deixa altura para ele quebrar em duas.
    const doIcms = (t) => 7 * escalaNoPapel(t, mm.icms, false);
    eq(["ST", "ST-ME/PR"].map(doIcms), [7, 7], "ICMS curto: tamanho normal");
    ok(doIcms("ST-E12%/S12%") >= 6.3 && doIcms("TRIB-E18%/S18%") >= 5.5, "o ICMS comprido ainda se lê: perto do tamanho do nome", [doIcms("ST-E12%/S12%"), doIcms("TRIB-E18%/S18%")].map((v) => v.toFixed(2)).join());
    ok(papel.icmsNoPapel === undefined, "acabou a quebra do ICMS em duas linhas");
    // NENHUM NOME SAI CORTADO: eles não diminuem, então a coluna tem de caber o seu, inclusive com o "T." do TOTAL.
    const css = readFileSync("client-new-kpi/app/globals.css", "utf8").replace(/\r\n/g, "\n");
    const letraDosNomes = Number((css.match(/\.rpc-produto \.rpc-nomes td \{[^}]*font-size: ([\d.]+)pt/) ?? [])[1] ?? 7);
    const SOMADAS = ["mes0", "mes1", "mes2", "mes3", "res", "disp", "cobe", "compraQde"];
    const nomes = titulosDoPapel(["Atual", "Nov", "Out", "Mar"]).flatMap((par, i) => par.flatMap((t) => [[t, i], ...(SOMADAS.includes(COLUNAS[i].id) ? [[tituloDaSoma?.(t) ?? t, i]] : [])]));
    eq(nomes.filter(([t, i]) => (larguraNoPapel(t, false) * letraDosNomes) / 7 > COLUNAS[i].mm - 0.7).map(([t]) => t), [], "todo nome cabe em cima do seu valor, sem cortar");
  } else {
    ok(false, "existe escalaNoPapel");
  }

  const css = readFileSync("client-new-kpi/app/globals.css", "utf8").replace(/\r\n/g, "\n");
  const cssDoPapel = css.slice(css.indexOf("O RELATÓRIO PRÉ-COMPRA"), css.indexOf("A TABELA GABARITO IMPRESSA"));
  const regra = (seletor) => (cssDoPapel.match(new RegExp("\\n" + seletor.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + " \\{[^}]*\\}")) ?? [""])[0];
  ok(/font-family: Arial, /.test(regra(".relatorio-pre-compra")) && /font-size: 7pt;/.test(regra(".relatorio-pre-compra")), "Arial 7pt no papel inteiro");
  ok(/font-size: 6\.5pt;/.test(regra(".rpc-produto th")) && /font-weight: 700;/.test(regra(".rpc-produto th")), "os grupos em 6,5pt, em negrito");
  ok(/font-size: 5\.8pt;/.test(regra(".rpc-produto .rpc-nomes td")), "os nomes em 5,8pt: menores que os valores");
  ok(/font-size: 7pt;/.test(regra(".rpc-resumo")), "o resumo do fornecedor em 7pt");
  const soltos = [...cssDoPapel.matchAll(/font-size: ([\d.]+)pt/g)].map((m) => Number(m[1]));
  ok(soltos.length > 0 && Math.max(...soltos) <= 9.5, "nenhuma letra acima de 9,5pt (só o código do produto)", String(Math.max(...soltos)));
  const rel = readFileSync("client-new-kpi/components/simulador-preco/relatorio/RelatorioPreCompra.tsx", "utf8");
  const bloco = readFileSync("client-new-kpi/components/simulador-preco/relatorio/BlocoDoProduto.tsx", "utf8").replace(/\r\n/g, "\n");
  ok(rel.includes("MARGEM_LATERAL_MM"), "a margem lateral do @page vem da mesma constante das larguras");
  ok(/linha=\{folha\.linha\}/.test(rel) && /altura=\{folha\.alturas\[i\]/.test(rel), "cada produto recebe a altura da filial e a dele");
  ok(!/--rpc-(?:respiro|vao|aperto)/.test(cssDoPapel + rel + bloco), "o respiro, o vão e o aperto saíram do desenho");
  ok(/minHeight: `\$\{altura\}mm`/.test(bloco), "a altura do produto é um mínimo: nada é cortado se passar");
  ok(/flex: 1 1 0/.test(regra(".rpc-notas")) && />Anotações</.test(bloco), "as Anotações ocupam o que sobra embaixo da tabela");
  ok(/\.rpc-produto \+ \.rpc-produto \{[^}]*margin-top: 2\.4mm/.test(cssDoPapel), "2,4mm entre os dois produtos, como na conta das folhas");
  // O PAINEL DO PRODUTO, à esquerda, como na 9815: nome, dados e o resto em branco para escrever.
  ok(/className="rpc-painel" style=\{\{ width: `\$\{LARGURA_DO_PAINEL_MM\}mm` \}\}/.test(bloco), "o painel do produto, com a largura da lista");

  // TÍTULO, VALOR, TÍTULO, VALOR (Gabriel, 30/12/2026: "Pode alterar para a versão com titulos - valores - titulos -
  // valores"): em cada filial, o nome em cinza e pequeno em cima do valor em preto. No topo do produto, só os grupos.
  ok(/text-align: right/.test(regra(".rpc-produto th,\n.rpc-produto td")), "nomes e números à direita");
  const cinzaDosNomes = (regra(".rpc-produto .rpc-nomes td").match(/color: (#[0-9a-f]{6})/) ?? [])[1];
  ok(cinzaDosNomes === "#5b636d", "os nomes em cinza", cinzaDosNomes);
  ok(!/color:/.test(regra(".rpc-produto .rpc-l1 td") + regra(".rpc-produto .rpc-l2 td")) && regra(".rpc-produto .rpc-l2 td") !== "", "os números das duas linhas em preto");
  const linhasDe = (funcao) => [...bloco.slice(bloco.indexOf("function " + funcao)).split("\n}\n")[0].matchAll(/<tr className=(?:\{cn\()?"([^"]+)"/g)].map((m) => m[1].replace("rpc-total ", ""));
  eq(linhasDe("LinhasDaFilial"), ["rpc-nomes", "rpc-l1", "rpc-nomes", "rpc-l2"], "a filial: nomes, valores, nomes, valores");
  eq(linhasDe("LinhasDoTotal"), ["rpc-nomes", "rpc-l1", "rpc-nomes", "rpc-l2"], "o TOTAL também");
  ok(/tituloDaSoma\(/.test(bloco), "no TOTAL, os nomes com o T. das somas");
  ok(!/rpc-titulos-[12]/.test(cssDoPapel + bloco), "no topo do produto, só os grupos");
  ok(!/rgb\(0 0 0 \/ 0\.0\d\)/.test(cssDoPapel), "a linha 1 não tem mais o fundo escurecido");
  // As quatro linhas somam a altura da filial, qualquer que seja ela.
  const emMm = (seletor, linha) => {
    const [, base, vezes = "0"] = regra(seletor).match(/height: (?:calc\()?([\d.]+)mm(?: \+ \(var\(--rpc-linha\) - 9\.4mm\) \* ([\d.]+)\))?/) ?? [];
    return Number(base) + (linha - 9.4) * Number(vezes);
  };
  for (const l of [9.4, 10.32, 12.4]) {
    const soma4 = 2 * emMm(".rpc-produto .rpc-nomes td", l) + emMm(".rpc-produto .rpc-l1 td", l) + emMm(".rpc-produto .rpc-l2 td", l);
    ok(Math.abs(soma4 - l) < 0.011, `as quatro linhas somam os ${l}mm da filial`, String(soma4));
  }

  // ── A COR É DA FILIAL (Gabriel, 23/12/2026), bem mais suave (30/12/2026): cheia na Fil, 28% e 60% nas linhas ──
  const paleta = [...cssDoPapel.matchAll(/\.rpc-produto tr\.rpc-cor-(\d) \{\s*--rpc-fil: (#[0-9a-f]{6});\s*--rpc-claro: (#[0-9a-f]{6});\s*--rpc-forte: (#[0-9a-f]{6});\s*\}/g)]
    .map(([, n, fil, claro, forte]) => ({ n: Number(n), fil, claro, forte }));
  eq(paleta.map((p) => p.n), [0, 1, 2, 3, 4, 5, 6, 7], "8 cores de filial, cada uma com os três tons");
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const mistura = (h, q) => rgb(h).map((c) => 255 - (255 - c) * q);
  const longe = (h, q, tom) => Math.max(...mistura(h, q).map((c, i) => Math.abs(c - rgb(tom)[i])));
  eq(paleta.filter((p) => longe(p.fil, 0.28, p.claro) > 1.01 || longe(p.fil, 0.6, p.forte) > 1.01).map((p) => p.n), [], "o tom da linha é 28% da cor no 1º produto e 60% no 2º");
  ok(/tr\[class\*="rpc-cor-"\] > td \{\s*background: var\(--rpc-claro\)/.test(cssDoPapel) && /\.rpc-tom-forte tr\[class\*="rpc-cor-"\] > td \{\s*background: var\(--rpc-forte\)/.test(cssDoPapel), "a filial pinta a linha: claro, e o forte no 2º produto");
  ok(/tr\[class\*="rpc-cor-"\] > td\.rpc-fil \{\s*background: var\(--rpc-fil\)/.test(cssDoPapel), "a cor cheia só na Fil");
  ok(/tr\[class\*="rpc-cor-"\] > td\.rpc-escrever \{\s*background: #fff/.test(cssDoPapel), "Compra e Verba brancas, para escrever à mão");
  // O contraste, lido do próprio CSS: cada cor de número sobre todos os fundos onde ele sai.
  {
    const lin = (c) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    const luz = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    const contraste = (a, b) => (Math.max(luz(a), luz(b)) + 0.05) / (Math.min(luz(a), luz(b)) + 0.05);
    // Matiz e croma no OKLab, onde a distância acompanha o que o olho vê.
    const ab = (h) => {
      const [r, g, b] = rgb(h).map(lin);
      const [l, m, s] = [[0.4122214708, 0.5363325363, 0.0514459945], [0.2119034982, 0.6806995451, 0.1073969566], [0.0883024619, 0.2817188376, 0.6299787005]]
        .map(([x, y, z]) => Math.cbrt(x * r + y * g + z * b));
      return [1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
    };
    const croma = (h) => Math.hypot(...ab(h));
    const matiz = (h) => (Math.atan2(ab(h)[1], ab(h)[0]) * 180) / Math.PI;
    const distancia = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
    const doCss = (classe) => (cssDoPapel.match(new RegExp("\\.rpc-" + classe + " \\{\\s*color: (#[0-9a-f]{6})")) ?? [])[1];
    for (const [nome, cor] of [["vermelho", doCss("encarece")], ["verde", doCss("barateia")], ["âmbar", doCss("parado")], ["azul", doCss("digitado")], ["cinza dos nomes", cinzaDosNomes]]) {
      const pior = Math.min(...paleta.flatMap((p) => [p.claro, p.forte]).map((f) => contraste(rgb(cor ?? "#ffffff"), rgb(f))));
      ok(paleta.length === 8 && pior >= 5, `o ${nome} (${cor}) se lê em toda filial`, "pior contraste " + pior.toFixed(2));
    }
    // E NÃO SE CONFUNDE COM O FUNDO (Gabriel, 23/12/2026): nada de verde no verde. A cor cheia fica a 28° ou mais do
    // número no círculo das cores, ou é neutra (quase sem cor: o cinza e o areia).
    for (const [nome, classe] of [["vermelho", "encarece"], ["verde", "barateia"], ["âmbar", "parado"], ["azul", "digitado"]]) {
      const iguais = paleta.filter((p) => croma(p.fil) > 0.025 && distancia(matiz(p.fil), matiz(doCss(classe) ?? "#ffffff")) < 28);
      eq(iguais.map((p) => p.n), [], `nenhuma filial tem o fundo da cor do número ${nome}`);
    }
  }
  ok(/rpc-cor-\$\{corDaFilial\(/.test(bloco) && /forte=\{i % 2 === 1\}/.test(rel) && /rpc-tom-forte/.test(bloco), "a cor sai do código da filial; o 2º produto da folha sai no tom forte");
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
  const fonteDasCelulas = readFileSync("client-new-kpi/components/simulador-preco/relatorio/celulasDoPapel.ts", "utf8");
  for (const classe of ["rpc-falta", "rpc-parado", "rpc-desce", "rpc-sobe", "rpc-barateia", "rpc-encarece", "rpc-digitado"]) {
    ok(css.includes(`.${classe}`), `a cor ${classe} existe`);
  }
  ok(/sinalDaCobertura\(/.test(fonteDasCelulas) && /sinalDoPreco\(/.test(fonteDasCelulas) && /sinalDaDiferenca\(/.test(fonteDasCelulas), "as células usam os sinais da lib");

  // ── AS CÉLULAS (30/12/2026): o que vai escrito em cada coluna, em cima e embaixo ──
  const cel = await importar("@/components/simulador-preco/relatorio/celulasDoPapel.ts");
  if (cel && rel) {
    const { celulasDaFilial, celulasDoTotal, painelDoProduto } = cel;
    const p = {
      codFilial: "25", codProd: 65120, descricao: "CD", codFornec: 1, ocorrencia: 1, vlUltPCompra: 4.420719, vlSt: 1.5974, percIpi: 0, percIcmsEnt: 12, percBaseRedEnt: 0,
      perPisEnt: 0, perCofinsEnt: 0, percFreteFobEnt: 0, percCbs: 0, margem: 20, percIcmsSaid: 0, percIva: 58.72, percAliqInt: 25, percAliqExt: 12, ncm: null, cst: null, cClassTrib: null,
      simplesNacional: "N", prFuturo: 7.4837, prFinal: 9.0812, qtVendMes: 0, qtVendMes1: 23748, qtVendMes2: 44904, qtVendMes3: 2868, qtReserv: 0, estoqueDisponivel: 128235,
      precoRevista: 9.51, precoOferta: 0, diasUteisPassados: 12, diasUteisMes: 21,
    };
    const x = {
      codFilial: "25", codProd: 65120, pesoBruto: 0.199, qtUnitCx: 72, qtTotPal: 40, alturaPal: 5, lastroPal: 8, capacidadePicking: 24, repos: 0, pisCofins: "RET", icms: "ST", percCkt: 4.07, classe: "A",
      valorUltEnt: 7.92, qtUltEnt: 37440, dtUltEnt: "2026-09-21T00:00:00", custoFin: 7.75, pendente: 0, transito: 12, qtAvaria: 3, qtFuro: 9, qtVencido: 0, prVenda: 10.79, margem: 28.21, precoSugFornec: null, prConcorrente: null,
    };
    const reforma = { aliquotaEfetiva: 0.4, cbsIbs: 0.0298, net: 7.4507, gross: 9.0781, difValor: -0.0031, difPct: -0.0345 };
    const ctx = { cenario: "2026", mudancas: {}, creditoSimples: 0, porChave: new Map(), carregando: false, disponivel: true };
    const linha = { ...rel.linhaDoRelatorio(p, undefined, undefined, ctx, x), simulado: { futuro: 7.4837, final: 9.0812 }, reforma };
    const c = celulasDaFilial(linha);
    const textos = Object.fromEntries(Object.entries(c).map(([id, par]) => [id, [par.cima.texto, par.baixo.texto]]));
    eq(textos, {
      fil: ["25", ""], icms: ["ST", "4,07"], ultPr: ["4,42", "A"], net: ["3,1971", "1,2237"], ultEnt: ["7,92", "21/09/26"], qtUltEnt: ["37.440", "7,75"],
      mes0: ["-", "-"], mes1: ["23.748", "12"], mes2: ["44.904", "23.840"], mes3: ["2.868", ""], res: ["-", "s/vnd"], disp: ["128.235", "3"], cobe: ["5,4 m", "-"],
      pv: ["10,79", "28,21"], revista: ["9,51", "-"], fut: ["7,4837", "9,0812"], ipi: ["-", "27,68"], iva: ["58,72", ""],
      compraQde: ["", ""], compraPreco: ["", ""], verba: ["", ""], aliquota: ["0,40%", "0,0298"], netDep: ["7,4507", "9,0781"], dif: ["−0,0345%", "−0,0031"],
    }, "a filial, coluna a coluna: o NET com o ST ult ent embaixo, Compra e Verba vazias, zero com traço");
    const { COLUNAS_DO_PAPEL = [] } = (await importar("@/components/simulador-preco/relatorio/formatoDoPapel.ts")) ?? {};
    eq(Object.keys(c), COLUNAS_DO_PAPEL.map((k) => k.id), "uma célula para cada coluna da lista, na mesma ordem");
    // O NET (Gabriel, 30/12/2026: "trazer nela o preço net como coluna"): a coluna NET (sem ST) da grade.
    const { compraDaLinha } = await import("@/lib/stEntrada.ts");
    eq(linha.net, compraDaLinha(p, undefined).net, "o NET é o da grade");
    ok(Math.abs(linha.net + linha.stEntrada.valor - p.vlUltPCompra) < 1e-6, "NET + ST ult ent = Ult.Pr");
    const digitada = rel.linhaDoRelatorio(p, { preco: "3,05", precoNet: true }, { qtdComprada: 720, qtdBonificada: 72, verbaPct: 2, verbaFixa: 0.18 }, ctx, x);
    const d = celulasDaFilial(digitada);
    eq([d.net.cima.texto, d.compraPreco.cima.texto, d.compraQde.cima.texto, d.compraQde.baixo.texto, d.verba.cima.texto, d.verba.baixo.texto], ["3,0500", "3,0500", "720", "72", "2,00", "0,1800"], "com o NET digitado, ele sai no NET e na Compra; a quantidade e a verba também");
    eq([d.compraPreco, d.compraQde, d.verba].map((k) => k.cima.cor), ["digitado", "digitado", "digitado"], "o digitado em azul");
    eq([linha.reforma && c.fut.cima.cor, c.dif.cima.cor, c.cobe.cima.cor, c.net.cima.cor], ["desce", "barateia", "parado", undefined], "a cor só no que pede ação");
    const semCusto = celulasDaFilial(rel.linhaDoRelatorio({ ...p, vlUltPCompra: null }, undefined, undefined, ctx, null));
    eq([semCusto.ultPr.cima.texto, semCusto.net.cima.texto, semCusto.icms.cima.texto], ["", "", ""], "sem custo e sem os dados da 9815: vazio, e não zero");
    eq(celulasDaFilial(rel.linhaDoRelatorio({ ...p, vlUltPCompra: 0 }, undefined, undefined, ctx, x)).net.cima.texto, "-", "custo zero: o traço, como no Ult.Pr");
    eq([d.aliquota.cima.texto, d.dif.baixo.texto, cel.motivoDaReforma(digitada), cel.motivoDaReforma(linha)], ["", "", "Sem tributação RTC", null], "sem Reforma, as três colunas dão lugar ao motivo");
    eq(celulasDaFilial(rel.linhaDoRelatorio({ ...p, diasUteisMes: null, diasUteisPassados: null }, undefined, undefined, ctx, x)).res.baixo.texto, "", "sem calendário: a Cobe.R em branco");
    ok(!/percSt\b|qtFuro/.test((await import("node:fs")).readFileSync("client-new-kpi/components/simulador-preco/relatorio/celulasDoPapel.ts", "utf8")), "nem o PERCST do cadastro nem o Furo saem no papel");

    // O TOTAL: só as somas e as duas coberturas.
    const t = rel.totalDoProduto([linha, { ...digitada, produto: { ...p, codFilial: "27" } }]);
    const tot = celulasDoTotal(t);
    eq(Object.fromEntries(Object.entries(tot).map(([id, par]) => [id, [par.cima.texto, par.baixo.texto]])), {
      mes0: ["-", "-"], mes1: ["47.496", "24"], mes2: ["89.808", "47.680"], mes3: ["5.736", ""], res: ["-", "—"], disp: ["256.470", "6"], cobe: ["5,4 m", "-"], compraQde: ["720", "72"],
    }, "o TOTAL, coluna a coluna");
    eq(celulasDoTotal(rel.totalDoProduto([linha])).compraQde, { cima: { texto: "", cor: "digitado" }, baixo: { texto: "", cor: "digitado" } }, "sem nada negociado, a Compra do TOTAL também fica vazia, para escrever");

    // O TOTAL FORNECEDOR não tem as coberturas (não faz sentido somar o fornecedor inteiro): nem o número, nem o título.
    const { totalDoFornecedor } = await import("@/lib/resumoDoFornecedor.ts");
    const doFornecedor = celulasDoTotal(totalDoFornecedor([{ codProd: 1, descricao: "CD", codFornec: 1, linhas: [linha], total: rel.totalDoProduto([linha]) }]), { coberturas: false });
    eq([doFornecedor.cobe.cima.texto, doFornecedor.res.baixo.texto, doFornecedor.disp.cima.texto], ["", "", "128.235"], "TOTAL FORNECEDOR: Cobe e Cobe.R em branco, e não um traço");

    // O PAINEL DO PRODUTO.
    {
      const css = (await import("node:fs")).readFileSync("client-new-kpi/app/globals.css", "utf8").replace(/\r\n/g, "\n");
      const doPainel = css.slice(css.indexOf(".rpc-painel dl {"), css.indexOf(".rpc-notas {"));
      const [, a, b] = doPainel.match(/grid-template-columns: ([\d.]+)fr ([\d.]+)fr/) ?? [];
      const letraDoRotulo = Number((doPainel.match(/dt \{[^}]*font-size: ([\d.]+)pt/) ?? [])[1] ?? 7);
      const { larguraNoPapel, LARGURA_DO_PAINEL_MM } = await importar("@/components/simulador-preco/relatorio/formatoDoPapel.ts");
      // Sem o recuo dos lados (1,5), o fio (0,3) e o espaço entre as duas colunas do painel (1,1).
      const cabe = (fr) => ((LARGURA_DO_PAINEL_MM - 2.9) * Number(fr)) / (Number(a) + Number(b));
      const usa = (rotulo, valor) => (larguraNoPapel(rotulo, false) * letraDoRotulo) / 7 + larguraNoPapel(valor, false) + 0.6;
      ok(usa("PesoBr", "12,500") <= cabe(a), "painel: um peso de 12,500 kg cabe ao lado do rótulo, sem colar", `${usa("PesoBr", "12,500").toFixed(2)} em ${cabe(a).toFixed(2)}mm`);
      ok(usa("Pis/Cof", "RET") <= cabe(b), "painel: o RET cabe ao lado do Pis/Cof", `${usa("Pis/Cof", "RET").toFixed(2)} em ${cabe(b).toFixed(2)}mm`);
    }
    eq(painelDoProduto(x), [["PesoBr", "0,199"], ["Repos", "-"], ["Cx", "72"], ["Palet", "40"], ["Alt", "5"], ["Las", "8"], ["Pick", "24"], ["Pis/Cof", "RET"]], "os oito dados do produto, na ordem da 9815");
    eq(painelDoProduto(null).map(([, v]) => v), Array(8).fill(""), "sem os dados da 9815: os campos em branco");
  }
  const { readFileSync: lerArquivo } = await import("node:fs");
  const bloco = lerArquivo("client-new-kpi/components/simulador-preco/relatorio/BlocoDoProduto.tsx", "utf8").replace(/\r\n/g, "\n");
  const resumoF = lerArquivo("client-new-kpi/components/simulador-preco/relatorio/ResumoDoFornecedor.tsx", "utf8");
  ok(/<td rowSpan=\{4\} className="rpc-fil">/.test(bloco) && /<small>#\{/.test(bloco), "a Fil ocupa as quatro linhas da filial, com o '#2' embaixo, menor");
  ok(/<TotalDoFornecedor /.test(resumoF) && /soAsSomadas/.test(bloco), "o TOTAL FORNECEDOR no mesmo desenho, só com os grupos do que soma");
  ok(/coberturas=\{false\}/.test(bloco) && /!coberturas && /.test(bloco), "  e sem os nomes das coberturas, que ele não tem");
  ok(/colSpan=\{3\} rowSpan=\{4\} className="rpc-motivo/.test(bloco), "sem Reforma, o motivo ocupa as 3 colunas dela, na filial inteira");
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
  const bloco = readFileSync("client-new-kpi/components/simulador-preco/relatorio/BlocoDoProduto.tsx", "utf8");
  ok(/<i className="rpc-traco">–<\/i>/.test(bloco), "o traço sai claro, num elemento próprio");
}
console.log(`sp67: ${conferencias - falhas}/${conferencias} conferências OK`);
process.exit(falhas === 0 ? 0 : 1);
