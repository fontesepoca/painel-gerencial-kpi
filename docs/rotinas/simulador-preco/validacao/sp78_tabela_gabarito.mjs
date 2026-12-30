/**
 * sp78: a Tabela gabarito do Relatório Pré-Compra (plano 2026-12-17-simulador-tabela-gabarito).
 * Sem banco e sem rede. Guarda principal: toda coluna que o papel imprime tem a sua explicação no
 * gabarito, e o gabarito não fala de campo que o papel não tem mais (o Furo). Também confere a
 * linguagem (nada de nome de tabela do banco), a busca e os números do exemplo (65118/7, sp75).
 * Desde 29/12/2026 (seção 10) confere também o que muda sem a coluna mudar: os nomes que a grade usa, lidos do
 * catálogo dela, e os exemplos do Fut e do GROSS dep., refeitos com as contas do simulador.
 *
 *   node --experimental-strip-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs \
 *     docs/rotinas/simulador-preco/validacao/sp78_tabela_gabarito.mjs
 */
import { readFileSync, existsSync } from "node:fs";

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

const ler = (caminho) => (existsSync(caminho) ? readFileSync(caminho, "utf8").replace(/\r\n/g, "\n") : "");
const bloco = ler("client-new-kpi/components/simulador-preco/relatorio/BlocoDoProduto.tsx");
const grade = ler("client-new-kpi/components/simulador-preco/TabelaSimulador.tsx");

// Os rótulos das colunas do papel: desde 30/12/2026 saem da lista única das colunas (COLUNAS_DO_PAPEL), a mesma que o
// papel desenha. Nenhum fica de fora. Os meses estão nela como "Atual" e "(mês −1..3)", e o papel os troca pelo nome.
const papel = await import("@/components/simulador-preco/relatorio/formatoDoPapel.ts");
const celulas = await import("@/components/simulador-preco/relatorio/celulasDoPapel.ts").catch(() => ({}));
const fonteDasCelulas = ler("client-new-kpi/components/simulador-preco/relatorio/celulasDoPapel.ts");
ok(bloco.includes("COLUNAS_DO_PAPEL") && !/<th[^>]*>[A-Z%]/.test(bloco), "o papel tira os títulos da lista: nenhum escrito à mão no desenho");
const MESES = ["Atual", "(mês −1)", "(mês −2)", "(mês −3)"];
const TITULO = ["PesoBr", "Repos", "Cx", "Palet", "Alt", "Las", "Pick", "Pis/Cof"];

let g = null;
try {
  g = await import("@/lib/gabaritoDoRelatorio.ts");
} catch (e) {
  ok(false, "importa @/lib/gabaritoDoRelatorio.ts", e.message.split("\n")[0]);
}

if (g) {
  const { ABAS_DO_GABARITO, CAMPOS_DO_GABARITO, CONTAS_DO_GABARITO, CORES_DO_GABARITO, buscarCampos } = g;
  const campos = new Set(CAMPOS_DO_GABARITO.map((c) => c.campo));
  const rotulos = (papel.COLUNAS_DO_PAPEL ?? []).flatMap((c) => [c.cima, c.baixo]).filter((r) => r !== "" && r !== "Fil" && !MESES.includes(r));

  // ── 1. Toda coluna do papel tem explicação ──
  ok(rotulos.length >= 30, "achou os rótulos do cabeçalho do papel", String(rotulos.length));
  for (const r of rotulos) ok(campos.has(r), `o gabarito explica a coluna "${r}" do papel`);
  for (const m of MESES) ok(campos.has(m), `o gabarito explica a coluna de venda "${m}"`);
  for (const t of TITULO) {
    ok((celulas.painelDoProduto?.(null) ?? []).some(([campo]) => campo === t), `o painel do produto no papel tem "${t}"`);
    ok(campos.has(t), `o gabarito explica "${t}" do título do produto`);
  }

  // ── 2. E nada além do papel ──
  ok(!campos.has("Furo"), "o Furo saiu do papel e não está no gabarito");
  const extras = new Set([...MESES, "Fil", "TOTAL", "— (motivo)", "Anotações", "-"]); // Fil fica na linha dos grupos
  for (const c of CAMPOS_DO_GABARITO.filter((c) => c.aba === "colunas")) {
    ok(rotulos.includes(c.campo) || extras.has(c.campo), `"${c.campo}" da aba Colunas existe no papel`);
  }

  // ── 3. Linguagem de comprador ──
  const PROIBIDO = /\bPC[A-Z]{3,}|TAB_|Da 9815|Da grade|DIVERGENCIAS/;
  const textos = [
    ...CAMPOS_DO_GABARITO.flatMap((c) => [c.campo, c.significado, c.explicacao]),
    ...CONTAS_DO_GABARITO.flatMap((c) => [c.nome, c.conta, c.exemplo, c.porque]),
    ...CORES_DO_GABARITO.flatMap((c) => [c.onde, c.cor, c.quando]),
  ];
  for (const t of textos) ok(!PROIBIDO.test(t), "sem nome de tabela nem jargão interno", t.slice(0, 60));
  for (const t of textos) ok(t.trim() !== "", "nenhum texto vazio");

  // ── 4. As abas ──
  eq(ABAS_DO_GABARITO.map((a) => a.rotulo), ["Cabeçalho e produto", "Colunas", "Resumo do fornecedor", "As contas", "As cores"], "as cinco abas, na ordem do papel");

  // ── 5. A busca: todas as abas de campos, sem acento nem maiúscula ──
  const achou = (busca) => buscarCampos(busca).map((c) => c.campo);
  ok(achou("cob").includes("Cobe") && achou("cob").includes("Cobe.R"), "'cob' acha Cobe e Cobe.R", JSON.stringify(achou("cob")));
  ok(achou("DISPONIVEL").includes("Disp"), "'DISPONIVEL' acha Disp", JSON.stringify(achou("DISPONIVEL")));
  ok(achou("medio").includes("C.Méd.F"), "'medio' acha C.Méd.F", JSON.stringify(achou("medio")));
  ok(achou("palete").includes("Palet"), "a busca acha campo da aba Cabeçalho e produto");
  eq(buscarCampos(""), [], "busca vazia: nada (a tela mostra a aba)");
  eq(buscarCampos("   "), [], "busca só de espaços: nada");
  eq(buscarCampos("xyz"), [], "busca sem resultado: lista vazia");
  // O papel imprime o NOME do mês ("Nov"): quem busca pelo que vê tem de achar (revisão final).
  for (const mes of ["nov", "Dez", "set"]) ok(achou(mes).includes("(mês −1)"), `'${mes}' acha as colunas de venda dos meses`, JSON.stringify(achou(mes)));

  // ── 6. O exemplo das contas: o 65118/7 medido em produção (sp75 bloco 3) ──
  const conta = (nome) => CONTAS_DO_GABARITO.find((c) => c.nome === nome);
  ok(conta("Cobe")?.exemplo.includes("11.355 ÷ 1.752") && conta("Cobe")?.exemplo.includes("6,5"), "Cobe: 11.355 ÷ 1.752 = 6,5");
  ok(conta("Cobe.R")?.exemplo.includes("2.667") && conta("Cobe.R")?.exemplo.includes("4,3"), "Cobe.R: 11.355 ÷ 2.667 = 4,3");
  ok(conta("Ritmo")?.exemplo.includes("1.524 ÷ 12 × 21"), "Ritmo: 1.524 ÷ 12 × 21");
  ok(conta("G. Mês")?.exemplo.includes("1.752"), "G. Mês: 1.752");
  ok(conta("TOTAL") !== undefined, "a conta do TOTAL do produto");
  // A regra inteira do TOTAL (revisão final): Cobe.R só com as filiais que têm ritmo; Disp negativo = 0.
  ok(/só as filiais que já têm ritmo/.test(conta("TOTAL")?.conta ?? ""), "TOTAL: a Cobe.R usa só as filiais com ritmo");
  ok(/negativo conta como zero/.test(conta("TOTAL")?.conta ?? ""), "TOTAL: Disp negativo conta como zero nas coberturas");
  const cobR = CAMPOS_DO_GABARITO.find((c) => c.campo === "Cobe.R");
  ok(/sem calendário/.test(cobR?.explicacao ?? ""), "Cobe.R: '—' também é filial sem calendário");
}

// ── 7. A grade usa os mesmos textos ──
for (const nome of ["TEXTO_DO_MES", "TEXTO_DO_GMES", "TEXTO_DA_COBERTURA", "TEXTO_DA_COBERTURA_NO_RITMO"]) {
  ok(grade.includes(nome), `a grade usa ${nome} nos títulos`);
}
ok(!/const TITULO_DO_MES/.test(grade), "a grade não tem mais o texto do mês solto");

// ── 8. O painel e o item do ⋯ (Task 2) ──
const painel = ler("client-new-kpi/components/simulador-preco/PainelDoGabarito.tsx");
const barra = ler("client-new-kpi/components/simulador-preco/BarraDeAcoes.tsx");
const pagina = ler("client-new-kpi/app/simulador-preco/page.tsx");
ok(painel.includes("export function PainelDoGabarito"), "existe o PainelDoGabarito");
ok(painel.includes("<ControlesDeExibicao"), "o painel tem os controles de exibição");
ok(painel.includes('aria-modal="true"'), "o painel é modal para o leitor de tela");
ok(painel.includes("Voltar à simulação"), "o painel tem o 'Voltar à simulação'");
ok(painel.includes('"Escape"'), "o Esc fecha o painel");
ok(/useState<AbaDoGabarito>\("colunas"\)/.test(painel), "abre na aba Colunas");
ok(!/localStorage|sessionStorage/.test(painel), "nada guardado no navegador");
ok(painel.includes("Nenhum campo com"), "a mensagem da busca sem resultado");
ok(painel.includes("buscarCampos("), "a busca usa buscarCampos");
const iGab = barra.indexOf('<span className="font-medium">Tabela gabarito</span>');
const iDesc = barra.indexOf("<span className=\"font-medium\">Descartar edições</span>");
ok(iGab > 0 && iDesc > 0 && iGab < iDesc, "o item Tabela gabarito vem antes do Descartar edições");
ok(barra.includes("O que é cada campo do Relatório Pré-Compra e como se calcula"), "a linha de apoio do item");
const antes = barra.slice(0, iGab);
const item = iGab > 0 ? antes.slice(antes.lastIndexOf("<button")) : "";
ok(item !== "" && !/disabled/.test(item), "o item do gabarito nunca fica desabilitado (abre sem consulta)");
ok(barra.includes("onAbrirGabarito"), "a barra recebe onAbrirGabarito");
ok(/vendoGabarito && \(?\s*<PainelDoGabarito/.test(pagina), "a página mostra o painel quando vendoGabarito");

// ── 9. A impressão do gabarito (17/12/2026): página própria, A4 em pé, preto no branco ──
{
  const impressa = ler("client-new-kpi/app/simulador-preco/gabarito/page.tsx");
  const css = ler("client-new-kpi/app/globals.css");
  const { CORES_DO_GABARITO: cores, CAMPOS_DO_GABARITO: CAMPOS_DO_PAPEL } = await import("@/lib/gabaritoDoRelatorio");
  ok(impressa !== "", "a página de impressão existe em /simulador-preco/gabarito");
  ok(/export default function/.test(impressa), "a página exporta o componente padrão");
  ok(impressa.includes("<BarraDaImpressao") && ler("client-new-kpi/components/simulador-preco/BarraDaImpressao.tsx").includes("<ControlesDeExibicao"),
    "a página de impressão leva os ControlesDeExibicao, pela barra comum");
  ok(/size: 210mm 297mm/.test(impressa), "A4 em pé, em milímetros (o @page da página)");
  ok(/window\.print\(\)/.test(impressa), "a caixa de impressão abre (e o botão imprime de novo)");
  for (const nome of ["CAMPOS_DO_GABARITO", "CONTAS_DO_GABARITO", "CORES_DO_GABARITO", "ABAS_DO_GABARITO"])
    ok(impressa.includes(nome), `a impressão lê ${nome} (o mesmo texto do painel)`);
  ok(!/localStorage|sessionStorage|useCarrinho/.test(impressa), "a impressão não depende do navegador nem da consulta");
  ok(painel.includes('"/simulador-preco/gabarito"') && /window\.open\(/.test(painel), "o painel abre a impressão numa aba nova");
  ok(/>\s*Imprimir\s*</.test(painel), "o botão Imprimir no painel");
  ok(/@media print[\s\S]*\.pagina-gabarito[\s\S]*#fff/.test(css), "no papel, preto no branco");
  ok(/\.gabarito-impresso thead\s*\{[^}]*table-header-group/.test(css), "o cabeçalho da tabela se repete em cada folha");
  ok(/\.gabarito-impresso tr\s*\{[^}]*break-inside: avoid/.test(css), "nenhuma linha partida entre duas folhas");
  // A cor é da filial (23/12/2026): uma linha para os tons claros e outra para os fortes, e nada das etapas.
  // Desde 30/12/2026, bem mais suaves: a cor cheia só na Fil, e dois tons claros nas linhas.
  const daFilial = cores.filter((c) => /^Fundo da (Fil|linha)/.test(c.onde));
  eq(daFilial.map((c) => c.tons.length), [8, 8, 8], "As cores mostram as 8 cores de filial: na Fil, na linha do 1º produto e na do 2º");
  // O nome sai em cima de cada valor (Gabriel, 30/12/2026), também no TOTAL, onde a soma leva o "T." (23/12/2026).
  ok(/"T\."/.test((await import("@/lib/gabaritoDoRelatorio")).CAMPOS_DO_GABARITO.find((c) => c.campo === "TOTAL")?.explicacao ?? ""), "o gabarito explica o T. das somas");
  ok(!CAMPOS_DO_PAPEL.some((c) => /topo do produto/.test(c.explicacao)) && !cores.some((c) => /topo do produto/.test(c.quando)), "e não fala mais em títulos no topo do produto");
  // A cor padrão (23/12/2026): o gabarito diz a cor de cada filial da Época, na ordem das amostras.
  ok(/7 azul-céu, 12 amarelo, 24 lilás, 25 verde-limão, 27 rosa e 34 turquesa/.test(daFilial[0]?.quando ?? ""), "o gabarito diz a cor de cada filial", daFilial[0]?.quando);
  {
    const { corDaFilial } = await import("@/lib/relatorioPreCompra");
    const papelCss = readFileSync("client-new-kpi/app/globals.css", "utf8").replace(/\r\n/g, "\n");
    const doCss = (cod, tom) => (papelCss.match(new RegExp(`tr\\.rpc-cor-${corDaFilial(cod)} \\{[^}]*--rpc-${tom}: (#[0-9a-f]{6})`)) ?? [])[1];
    for (const [i, tom] of [[0, "fil"], [1, "claro"], [2, "forte"]]) {
      eq(["7", "12", "24", "25", "27", "34"].map((cod) => doCss(cod, tom)), daFilial[i]?.tons.slice(0, 6), `as 6 primeiras amostras (tom ${tom}) são as das filiais 7, 12, 24, 25, 27 e 34, nesta ordem`);
    }
  }
  ok(!cores.some((c) => /^Fundo: /.test(c.onde)), "as cores por etapa saíram do gabarito");
  // O nome cinza em cima do valor preto (30/12/2026). O fundo escuro da linha 1 saiu.
  ok(cores.some((c) => /^Nome das colunas/.test(c.onde) && c.tons.includes("#5b636d")), "As cores explicam o cinza dos nomes");
  ok(!cores.some((c) => /^Linha de baixo/.test(c.onde)), "e o número de baixo não é mais cinza");
  ok(!cores.some((c) => c.tons.some((t) => /^rgb\(0 0 0/.test(t))), "e não falam mais no fundo escurecido da linha 1");
  ok(!cores.some((c) => /filia(l|is) altern/i.test(c.onde + c.quando)), "nada de filiais alternadas no gabarito");
  ok(/quatro linhas/.test((await import("@/lib/gabaritoDoRelatorio")).CAMPOS_DO_GABARITO.find((c) => c.campo === "Fil")?.explicacao ?? ""), "a Fil explica que ocupa as quatro linhas da filial");
  // A amostra de cor é a cor DO PAPEL: cada tom tem de existir no CSS do relatório.
  for (const c of cores) {
    ok(Array.isArray(c.tons), `a cor "${c.onde} · ${c.cor}" tem os tons da amostra`);
    for (const tom of c.tons ?? []) ok(css.toLowerCase().includes(tom.toLowerCase()), `o tom ${tom} (${c.cor}) é o do papel`);
    ok((c.cor === "sem cor") === ((c.tons ?? []).length === 0), `"${c.cor}": amostra só quando há cor`);
  }
}

// ── 10. O que muda sem a coluna mudar (Gabriel, 29/12/2026: "verifique se a tabela gabarito está atualizada") ──
if (g) {
  const { COLUNAS_DA_GRADE } = await import("@/lib/colunasDaGrade.ts");
  const { calcular } = await import("@/lib/simuladorPreco.ts");
  const { calcularReforma, diferencas, TEXTO_ICMS_SOBRE_CBS } = await import("@/lib/precoReforma.ts");
  const campo = (nome, linha) => g.CAMPOS_DO_GABARITO.find((c) => c.campo === nome && (linha === undefined || c.linha === linha));
  const texto = (nome, linha) => campo(nome, linha)?.explicacao ?? "";
  const doCampo = (nome, aba) => g.CAMPOS_DO_GABARITO.filter((c) => c.campo === nome && c.aba === aba);
  const acha = (busca) => g.buscarCampos(busca).map((c) => c.campo);

  // O papel e a grade dão nomes diferentes ao mesmo número: o gabarito diz os dois, e a busca acha pelo da grade.
  // O nome sai do catálogo da grade: trocou lá, este teste cobra o texto daqui.
  for (const [doPapel, id] of [["Cobe", "cobertura"], ["Cobe.R", "coberturaRitmo"], ["Fin", "precoAntes"], ["Bonif", "qtdBonificada"], ["NET", "custoNet"], ["Alíquota Efetiva", "aliquotaEfetiva"], ["NET dep.", "net"], ["GROSS dep.", "precoSugerido"]]) {
    const rotulo = COLUNAS_DA_GRADE.find((c) => c.id === id)?.rotulo ?? "(sumiu da grade)";
    ok(texto(doPapel).includes(rotulo), `${doPapel}: diz o nome da grade, "${rotulo}"`, texto(doPapel));
    ok(acha(rotulo).includes(doPapel), `a busca por "${rotulo}" acha ${doPapel}`, JSON.stringify(acha(rotulo)));
  }
  const caixaDaGrade = COLUNAS_DA_GRADE.find((c) => c.id === "qtUnitCx")?.rotulo ?? "(sumiu da grade)";
  ok(texto("Cx").includes(caixaDaGrade) && /cadastro/.test(texto("Cx")) && !/trocada/.test(texto("Cx")), "Cx: a do cadastro, a mesma da grade", texto("Cx"));
  ok(/\["Cx", qtd\(x\?\.qtUnitCx\)\]/.test(fonteDasCelulas), "  e o papel lê mesmo a do cadastro");
  ok(/em revisão/i.test(texto("Palet")), "Palet: em revisão, como a grade avisa", texto("Palet"));

  // O NET (Gabriel, 30/12/2026) e o ST ult ent, que passou para baixo dele.
  ok(campo("NET")?.linha === 1 && campo("ST ult ent")?.linha === 2, "NET em cima, ST ult ent embaixo");
  ok(/Ult\.Pr − ST ult ent/.test(texto("NET")) && /digitad/.test(texto("NET")), "NET: a conta, e o que sai com o NET digitado", texto("NET"));

  // A compra e a reforma.
  const qdeDaCompra = doCampo("Qde", "colunas").find((c) => /Compra/.test(c.significado))?.explicacao ?? "";
  ok(/unidades/.test(qdeDaCompra) && /caixas, camadas ou paletes/.test(qdeDaCompra), "Qde da Compra: sempre em unidades", qdeDaCompra);
  for (const imposto of ["CBS", "IBS", "ICMS", "PIS", "COFINS", "ST"]) ok(new RegExp(`\\b${imposto}\\b`).test(texto("NET dep.")), `NET dep.: sem ${imposto}`, texto("NET dep."));
  for (const imposto of ["CBS", "IBS", "ICMS", "PIS", "COFINS", "ST"]) ok(new RegExp(`\\b${imposto}\\b`).test(texto("GROSS dep.")), `GROSS dep.: com ${imposto}`, texto("GROSS dep."));
  for (const c of ["Dif %", "Dif R$"]) ok(/GROSS dep\. − Fin/.test(texto(c)), `${c}: GROSS dep. − Fin`, texto(c));
  ok(/sem o ST/.test(`${campo("Fut")?.significado} ${texto("Fut")}`), "Fut: sem o ST");
  for (const c of ["CBS+IBS R$"]) ok(/da venda/.test(texto(c)) && /crédito da compra/.test(texto(c)), `${c}: o da venda, e não o crédito da compra`, texto(c));
  // CBS e IBS numa coluna só (Gabriel, 29/12/2026): a soma, já com a redução; e quem procura por um dos dois a acha.
  ok(/redução/.test(texto("Alíquota Efetiva")) && /CBS/.test(texto("Alíquota Efetiva")) && /IBS/.test(texto("Alíquota Efetiva")), "Alíquota Efetiva: CBS + IBS, já com a redução", texto("Alíquota Efetiva"));
  for (const b of ["CBS %", "IBS %"]) ok(acha(b).includes("Alíquota Efetiva"), `a busca por "${b}" acha a Alíquota Efetiva`, JSON.stringify(acha(b)));
  for (const b of ["CBS R$", "IBS R$"]) ok(acha(b).includes("CBS+IBS R$"), `a busca por "${b}" acha o valor somado`, JSON.stringify(acha(b)));

  // O que o papel imprime fora das colunas.
  const cabecalho = ler("client-new-kpi/components/simulador-preco/relatorio/CabecalhoDoRelatorio.tsx");
  const doCabecalho = g.CAMPOS_DO_GABARITO.filter((c) => c.aba === "cabecalho").map((c) => `${c.campo} ${c.explicacao}`).join("\n");
  ok(cabecalho.includes("{cenario.icms}"), "o cabeçalho da folha imprime a conta da Reforma usada");
  for (const t of Object.values(TEXTO_ICMS_SOBRE_CBS)) ok(doCabecalho.includes(t), `o gabarito explica "${t}"`);
  ok(acha("icms sobre").length > 0, "a busca acha o ICMS sobre a CBS");
  ok(bloco.includes(">Anotações<") && campo("Anotações") !== undefined && acha("anota").includes("Anotações"), "as caixas de Anotações têm a sua linha");
  ok(bloco.includes("rpc-traco") && campo("-") !== undefined && acha("traço").includes("-") && /zero/i.test(texto("-")), "o traço no lugar do zero tem a sua linha");
  ok(/vazi|em branco/.test(texto("-")) && /embaixo de cada produto/.test(texto("Anotações")), "Compra e Verba em branco, e as anotações embaixo de cada produto");

  // O Resumo Impostos: a 1ª PIS/COF é a tributação, e os percentuais não saem nos totais.
  const resumo = (nome) => doCampo(nome, "resumo")[0]?.explicacao ?? "";
  ok(/Resumo Impostos/.test(resumo("PIS/COFINS")) && /D\/C/.test(resumo("PIS/COF")), "PIS/COF: a do começo da linha é a tributação, a do mês é o valor", resumo("PIS/COF"));
  for (const c of ["%LB", "%ST", "%P/C"]) ok(/em branco/i.test(resumo(c)), `${c}: em branco nos totais do Resumo Impostos`, resumo(c));

  // Os exemplos, refeitos com as contas do simulador: custo 7,00, margem 20%, ICMS 10%, ST 1,00, CBS 0,9% e IBS 0,1%.
  const contaDe = (nome) => g.CONTAS_DO_GABARITO.find((c) => c.nome === nome);
  const zero = { percIpi: 0, percIcmsEnt: 0, percBaseRedEnt: 0, perPis: 0, perCofins: 0, percFreteFob: 0, percCbs: 0 };
  const percentuais = { ...zero, margem: 20, percIcmsSaid: 10 };
  const linha = calcular(7, percentuais, 1);
  const semReducao = (nominal) => ({ aliquota: nominal, reducao: 0 });
  const r = calcularReforma({
    linha, percentuais, st: 1, campos: {}, simplesNacional: "S", creditoSimples: 0, cst: "000",
    aliquota: { cbs: semReducao(0.9), ibsUf: semReducao(0.1), ibsMun: semReducao(0) },
    cenario: { cbs: 0.9, ibsUf: 0.1, ibsMun: 0, fatorIcmsSt: 1, pisCofinsAtivo: true },
  });
  const br = (v, casas) => (v ?? Number.NaN).toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
  eq([linha.prFuturo, linha.prFinal], [10, 11], "a conta do Fut e do Fin do exemplo");
  eq([r.custoLiquido, r.baseSaida, r.icmsSaida, r.cbs, r.ibs, r.precoNovo], [7, 9, 1, 0.081, 0.009, 11.09], "a conta do NET dep. e do GROSS dep. do exemplo");
  const dif = diferencas(r.precoNovo, linha.prFinal);
  const exFut = contaDe("Fut e Fin")?.exemplo ?? "";
  // O nome da conta não quebra linha no painel: comprido, espremia as outras três colunas (visto na tela).
  for (const c of g.CONTAS_DO_GABARITO) ok(c.nome.length <= 12, `conta "${c.nome}": nome curto, até 12 letras`);
  const exGross = contaDe("GROSS dep.")?.exemplo ?? "";
  for (const v of [br(linha.prFuturo, 2), br(linha.prFinal, 2)]) ok(exFut.includes(v), `o exemplo do Fut e Fin traz ${v}`, exFut);
  for (const v of [br(r.baseSaida, 2), br(r.cbs, 4), br(r.ibs, 4), br(r.precoNovo, 2), br(dif.reais, 2), br(dif.pct, 2)]) ok(exGross.includes(v), `o exemplo do GROSS dep. traz ${v}`, exGross);
  ok(/verba/.test(contaDe("Fut e Fin")?.porque ?? "") && /bonificação/.test(contaDe("Fut e Fin")?.porque ?? ""), "diz que a verba e a bonificação não mudam o Fut");
}

console.log(`sp78: ${conferencias - falhas}/${conferencias} conferências OK`);
process.exit(falhas === 0 ? 0 : 1);
