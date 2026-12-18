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
    ALTURA_UTIL_DA_FOLHA_MM, ALTURA_DA_LINHA_DUPLA_MM, ALTURA_FIXA_DO_PRODUTO_MM, PRODUTOS_POR_FOLHA, linhaDoRelatorio, agruparProdutos, totalDoProduto,
    montarFolhas, estimarFolhas, RESPIRO_MAXIMO_MM, VAO_MAXIMO_MM, FOLGA_DA_FOLHA_MM,
  } = rel;

  // ── Constantes ──
  // Medido no navegador a 8pt (16/12/2026): cabeçalho da folha 11,6mm; por produto, título 4,2 +
  // cabeçalho das colunas 8,9 + fio e margem 1,9; a linha dupla 6,62mm.
  eq([ALTURA_UTIL_DA_FOLHA_MM, ALTURA_DA_LINHA_DUPLA_MM, ALTURA_FIXA_DO_PRODUTO_MM, PRODUTOS_POR_FOLHA], [180, 6.7, 15.5, 3],
    "180mm para os produtos (194 − 12 do cabeçalho − 2 de folga); produto = 15,5 + (filiais + TOTAL) × 6,7; até 3 por folha");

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
  const nove = Array.from({ length: 9 }, (_, i) => prod(i + 1, 234, 4));
  const f9 = montarFolhas(nove, fornecedores);
  eq(f9.map((f) => f.produtos.length), [3, 3, 3], "9 produtos de 4 filiais: 3 folhas (3, 3, 3)");
  // Revisão final (15/12/2026): 4 produtos × 6 filiais (custo 32) davam ~198mm na A4 de 194mm úteis.
  eq(montarFolhas(Array.from({ length: 4 }, (_, i) => prod(i + 1, 234, 6)), fornecedores).map((f) => f.produtos.length), [2, 2],
    "6 filiais: 2 produtos por folha (3 dariam 195,6mm, com o cabeçalho das colunas em cada produto)");
  eq(montarFolhas(Array.from({ length: 4 }, (_, i) => prod(i + 1, 234, 5)), fornecedores).map((f) => f.produtos.length), [3, 1],
    "5 filiais: 3 produtos por folha (o teto)");
  eq(montarFolhas(Array.from({ length: 3 }, (_, i) => prod(i + 1, 234, 7)), fornecedores).map((f) => f.produtos.length), [2, 1],
    "7 filiais (custo 9): 2 produtos por folha, a letra de 8pt não diminui");
  eq(f9.map((f) => [f.numero, f.total]), [[1, 3], [2, 3], [3, 3]], "numeração: Página X de 3");
  // Gabriel, 16/12/2026: os 3 produtos ocupam a folha. A sobra de altura (180 − o que os produtos
  // usam) vira respiro em cada linha dupla, em décimos de mm para baixo, até RESPIRO_MAXIMO_MM.
  // Gabriel, 17/12/2026: com 3 produtos de uma filial a folha ainda sobrava; o respiro vai até 5mm.
  // Gabriel, 17/12/2026: "expande mais e distribua uniformemente, sem beirar as margens". A conta
  // estica até 180 − a folga de 6mm; o respiro vai até 8mm e o vão até 25mm.
  // Gabriel, 17/12/2026 (rascunho com 3 retângulos): cada produto ocupa o seu terço, com só um vão
  // pequeno entre eles. Primeiro o vão (até 3mm), depois o resto vai para as linhas (até 15mm).
  eq([RESPIRO_MAXIMO_MM, VAO_MAXIMO_MM, FOLGA_DA_FOLHA_MM], [15, 3, 6], "respiro até 15mm, vão até 3mm, folga de 6mm embaixo");
  eq(f9.map((f) => f.respiro), [1.2, 1.2, 1.2], "3 produtos de 4 filiais: (174 − 3 × 49 − 3 × 3) ÷ 15 linhas = 1,2mm por linha dupla");
  eq(montarFolhas(Array.from({ length: 3 }, (_, i) => prod(i + 1, 234, 5)), fornecedores).map((f) => f.respiro), [0],
    "3 produtos de 5 filiais: o vão leva os 6,9mm que sobram, sem respiro");
  eq(montarFolhas([prod(1, 234, 4)], fornecedores).map((f) => f.respiro), [15], "um produto sozinho: o respiro para no máximo");
  // O VÃO (Gabriel, 17/12/2026: "dividir melhor o espaçamento entre os itens"): o que ainda sobra
  // depois do respiro vira espaço acima de cada produto, em décimos de mm para baixo, até VAO_MAXIMO_MM.
  // (o mesmo vão acima de cada produto: o quadro distribuído por igual)
  const tresDeUma = montarFolhas(Array.from({ length: 3 }, (_, i) => prod(i + 1, 234, 1)), fornecedores);
  eq(tresDeUma.map((f) => [f.respiro, f.vao]), [[13, 3]],
    "3 produtos de 1 filial: vão 3mm e respiro 13mm ((174 − 3 × 28,9 − 3 × 3) ÷ 6)");
  eq(f9.map((f) => f.vao), [3, 3, 3], "3 produtos de 4 filiais: o vão pequeno de sempre");
  eq(montarFolhas(Array.from({ length: 3 }, (_, i) => prod(i + 1, 234, 5)), fornecedores).map((f) => f.vao), [2.3],
    "3 produtos de 5 filiais: sobram 6,9mm, 2,3 por produto");
  eq(montarFolhas([prod(1, 234, 40)], fornecedores).map((f) => f.vao), [0], "maior que a folha: sem vão");
  eq(montarFolhas([prod(1, 234, 4)], fornecedores).map((f) => f.vao), [3], "um produto sozinho: o vão para no máximo");
  eq(montarFolhas([prod(1, 234, 40)], fornecedores).map((f) => f.respiro), [0], "maior que a folha: sem respiro");
  eq(f9[0].fornecedor.contato, "JOSE EUCLIDES", "a folha leva o cabeçalho do fornecedor");
  eq(f9.flatMap((f) => f.produtos.map((x) => x.codProd)), [1, 2, 3, 4, 5, 6, 7, 8, 9], "a ordem é a de entrada");

  const dez = montarFolhas(Array.from({ length: 5 }, (_, i) => prod(i + 1, 234, 10)), fornecedores);
  eq(dez.map((f) => f.produtos.length), [2, 2, 1], "10 filiais (custo 12): 2 produtos por folha");

  const grande = montarFolhas([prod(1, 234, 2), prod(2, 234, 31), prod(3, 234, 2)], fornecedores);
  eq(grande.map((f) => f.produtos.map((x) => x.codProd)), [[1], [2], [3]],
    "um produto maior que a folha sai sozinho, nunca partido");

  const dois = montarFolhas([...Array.from({ length: 5 }, (_, i) => prod(i + 1, 234, 4)), prod(10, 500, 4), prod(11, 500, 4)], fornecedores);
  eq(dois.map((f) => [f.fornecedor.codFornec, f.produtos.length]), [[234, 3], [234, 2], [500, 2]],
    "fornecedor novo começa folha nova, com o cabeçalho dele");

  const semCadastro = montarFolhas([prod(1, 999, 1)], fornecedores);
  eq([semCadastro[0].fornecedor.codFornec, semCadastro[0].fornecedor.fornecedor], [999, ""],
    "fornecedor sem cabeçalho: folha com o código e o resto em branco");

  eq([estimarFolhas(132, 4), estimarFolhas(132, 6), estimarFolhas(132, 10), estimarFolhas(0, 6), estimarFolhas(3, 40)], [44, 66, 66, 0, 3],
    "estimativa de folhas para o quadro");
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
  ok(page.includes("estimarFolhas("), "o quadro mostra a estimativa de folhas");
  ok(quadro.includes("Relatório Pré-Compra") && quadro.includes("Preparando o relatório"), "o quadro: título e o Preparando");
  ok(quadro.includes("showModal") && quadro.includes("Cancelar") && quadro.includes("Imprimir"), "o quadro: dialog com Imprimir e Cancelar");
  ok(quadro.includes("{textoProdutos}") && quadro.includes("{textoFolhas}"), "o quadro: N produtos · M folhas");

  // Revisão final (15/12/2026): o "Preparando" tem saída — Cancelar aborta e a impressão não abre depois.
  const hook = ler("client-new-kpi/hooks/useRelatorioPreCompra.ts");
  ok(hook.includes("signal }: { pedido: PedidoDePagina; signal: AbortSignal }"), "o hook recebe o sinal de cancelar");
  ok(hook.includes("filtro, { signal })") && hook.includes("relatorio.linhas, signal)"), "o sinal vai ao POST e à calculadora");
  ok(page.includes("new AbortController()") && page.includes("geracao.current?.abort()"), "Cancelar aborta a geração");
  ok(page.indexOf("controle.signal.aborted") > -1 && page.indexOf("controle.signal.aborted") < page.indexOf("window.print()"),
    "cancelado: não abre a impressão");
  ok(!quadro.includes("disabled={gerando} className") && !quadro.includes("if (!gerando) onCancelar()"),
    "o Cancelar e o Esc funcionam durante o Preparando");
  ok(page.includes("catch (e)") && page.includes("setErroDoPapel("), "erro ao montar as folhas aparece no quadro");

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
  ok(/\.rpc-produto \{[^}]*margin-top: calc\(1\.4mm \+ var\(--rpc-vao/.test(cssDoPapel), "o vão abre acima de cada produto");
  // COR POR LINHA (Gabriel, 18/12/2026; substitui as filiais alternadas de 16/12): a linha 1 — no título
  // e nos números — leva um fundo mais escuro; a linha 2, nenhum. Um fio fino separa as duas linhas; um
  // fio mais forte separa as filiais.
  const blocoLinhas = readFileSync("client-new-kpi/components/simulador-preco/relatorio/BlocoDoProduto.tsx", "utf8");
  ok(!/cinza/.test(blocoLinhas) && !/rpc-cinza/.test(cssDoPapel), "acabou a alternância de cor por filial");
  const ESCURO = /background: rgb\(0 0 0 \/ 0\.0\d\)/;
  const regra = (seletor) => (cssDoPapel.match(new RegExp(seletor.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + " \\{[^}]*\\}")) ?? [""])[0];
  ok(ESCURO.test(regra(".rpc-produto tbody tr.rpc-l1 td")), "linha 1 dos números: fundo mais escuro, semitransparente");
  ok(ESCURO.test(regra(".rpc-colunas .rpc-rotulos:not(.rpc-rotulos-fim) th")), "linha 1 do título: o mesmo fundo mais escuro");
  ok(!/background/.test(regra(".rpc-produto tbody tr.rpc-l2 td")), "linha 2 dos números: sem fundo");
  ok(/border-bottom: 0\.2mm solid #b8bec6/.test(regra(".rpc-produto tbody tr.rpc-l1 td")), "fio fino entre a linha 1 e a 2 dos números");
  ok(/border-bottom: 0\.2mm solid #b8bec6/.test(regra(".rpc-colunas .rpc-rotulos:not(.rpc-rotulos-fim) th")), "fio fino entre a linha 1 e a 2 do título");
  ok(/border-bottom: 0\.3mm solid #6b7280/.test(regra(".rpc-produto tbody tr.rpc-l2 td")), "fio mais forte entre as filiais");
  ok(regra(".rpc-produto tbody tr.rpc-l1 td").match(ESCURO)?.[0] === regra(".rpc-colunas .rpc-rotulos:not(.rpc-rotulos-fim) th").match(ESCURO)?.[0], "título e números com o MESMO tom");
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
    ok(/^<tr className="rpc-l1">\s*(?:\{\/\*[\s\S]*?\*\/\}\s*)?<td rowSpan=\{2\} className="rpc-fil">/.test(l1), "a Fil é a 1ª célula da linha 1 e ocupa as duas linhas");
    ok(/<small>#\{/.test(l1), "o '#2' vai embaixo do número, menor");
    const cssFil = (css.match(/\.rpc-produto td\.rpc-fil \{[^}]*\}/) ?? [""])[0];
    ok(/font-size: 10pt/.test(cssFil) && /font-weight: 700/.test(cssFil) && /vertical-align: middle/.test(cssFil) && /text-align: center/.test(cssFil),
      "a Fil em destaque: 10pt, negrito, no meio das duas linhas");
    ok(/\.rpc-produto tbody tr\.rpc-l1 td\.rpc-fil \{[^}]*background: none/.test(css), "a Fil não leva o fundo escuro da linha 1 (é das duas linhas)");
    const t2 = (bloco.match(/<tr className="rpc-total rpc-l2">[\s\S]*?<\/tr>/) ?? [""])[0];
    ok(/<CelulaDoRitmo/.test(t2), "na linha 2 do TOTAL também");
  }
}

console.log(`sp67: ${conferencias - falhas}/${conferencias} conferências OK`);
process.exit(falhas === 0 ? 0 : 1);
