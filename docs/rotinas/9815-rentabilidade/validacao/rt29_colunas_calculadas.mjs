/**
 * rt29 — as colunas calculadas na tela, sem navegador e sem API (ESPECIFICACAO_COLUNAS_CALCULADAS §5 a §7): a conta e as mensagens
 * dela, as colunas no resultado, o rodapé, a comparação de períodos e o Excel.
 *
 *   node --experimental-transform-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/9815-rentabilidade/validacao/rt29_colunas_calculadas.mjs
 *
 * Nunca chama a API nem o Oracle.
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  avisoDeContagem,
  chaveDaCalculada,
  colunaSemAcesso,
  comColunasCalculadas,
  contagensDoPedido,
  nomeDaColuna,
} from "../../../../client-new-kpi/lib/rentabilidade/colunasCalculadas.ts";
import { calcular, interpretar, textoDaConta } from "../../../../client-new-kpi/lib/rentabilidade/conta.ts";
import {
  RASCUNHO_VAZIO,
  apagar,
  buscar,
  comColuna,
  comMudanca,
  confirmar,
  digitar,
  exemplo,
  inserir,
  itensDoRascunho,
  mover,
  nomeAoSalvar,
  nomeSugerido,
  numeroDigitado,
  rascunhoDe,
  remover,
  semColuna,
  sobraDoCampo,
} from "../../../../client-new-kpi/lib/rentabilidade/editorDaConta.ts";
import { gravacoesDasCalculadas } from "../../../../client-new-kpi/lib/rentabilidade/gravacoesDasCalculadas.ts";
import { gerarPlanilha } from "../../../../client-new-kpi/lib/rentabilidade/exportar.ts";
import { formatar } from "../../../../client-new-kpi/lib/rentabilidade/formato.ts";
import { ordenar } from "../../../../client-new-kpi/lib/rentabilidade/ordenacao.ts";
import {
  alternarMetrica,
  esquecerCalculada,
  metricasForaDoPadrao,
  metricasVisiveis,
  tabelaDaGrade,
} from "../../../../client-new-kpi/lib/rentabilidade/tabelaDaGrade.ts";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
let n = 0;
const eq = (achou, esperado, oque) => {
  n++;
  assert.deepEqual(achou, esperado, oque);
};
const ok = (cond, oque) => {
  n++;
  assert.ok(cond, oque);
};

const catalogo = {
  colunas: [
    ["RECEITA_BRUTA", "Receita Bruta"], ["ABAT_DESC", "Abat./Desc."], ["DEVOLUCAO", "Devolução"], ["RECEITA_LIQUIDA", "Receita Líq."],
    ["VLST_LIQ", "ST Liq."], ["CMV_LIQ", "CMV Liq.", true], ["LB", "Lucro Bruto", true], ["QDE", "QDE Fat."], ["QDECX", "QDE CX"],
    ["QDE_DEV", "QDE Dev."], ["pesobruto", "Peso Br."],
  ].map(([chave, rotulo, precisaDeCusto = false]) => ({ chave, rotulo, precisaDeCusto })),
  contagens: [["CODCLI", "Clientes"], ["CODPROD", "Mix"], ["NUMPED", "Pedidos"]].map(([campo, rotulo]) => ({ campo, rotulo })),
};

/** "LB / #CODCLI" em partes, como a API as manda (o mesmo jeito de escrever do rt28). */
const itens = (texto) =>
  texto.split(" ").filter(Boolean).map((v) =>
    v.startsWith("#") ? { tipo: "contagem", valor: v.slice(1) }
    : /^[\d.]+$/.test(v) ? { tipo: "numero", valor: v }
    : /^[-+*/(),]$/.test(v) ? { tipo: "operador", valor: v }
    : ["NULLIF", "DECODE", "TRUNC"].includes(v) ? { tipo: "funcao", valor: v }
    : { tipo: "coluna", valor: v });

// ── A conta ──────────────────────────────────────────────────────────────────
const valores = { RECEITA_BRUTA: 1000, ABAT_DESC: 100, DEVOLUCAO: 50, RECEITA_LIQUIDA: 850, LB: 170, QDE: 10, QDE_DEV: 10, pesobruto: 0, "#CODCLI": 4, VLST_LIQ: null };
const conta = (texto, v = valores) => {
  const r = interpretar(itens(texto), catalogo);
  assert.ok(!("erro" in r), `${texto}: ${r.erro}`);
  return calcular(r.arvore, (i) => v[(i.tipo === "contagem" ? "#" : "") + i.valor] ?? null);
};
eq(conta("RECEITA_BRUTA - ABAT_DESC - DEVOLUCAO"), 850, "da esquerda para a direita");
eq(conta("RECEITA_BRUTA - ( ABAT_DESC + DEVOLUCAO )"), 850, "parênteses");
eq(conta("RECEITA_BRUTA - ( ABAT_DESC - DEVOLUCAO )"), 950, "parênteses que mudam a conta");
eq(conta("RECEITA_BRUTA + ABAT_DESC * 2 / 4"), 1050, "× e ÷ antes de + e −");
eq(conta("RECEITA_BRUTA / QDE / 5"), 20, "divisões da esquerda para a direita");
eq(conta("QDE * 1.20"), 12, "número com ponto");
eq(conta("- LB * - 2"), 340, "sinal na frente");
eq(conta("5 + 5"), 10, "só números");
eq(conta("RECEITA_LIQUIDA / #CODCLI"), 212.5, "com contagem");
eq(conta("RECEITA_LIQUIDA / pesobruto"), null, "÷ 0 é vazio");
eq(conta("LB + RECEITA_LIQUIDA / ( QDE - QDE_DEV )"), null, "e esvazia a conta inteira");
eq(conta("LB + VLST_LIQ"), null, "valor vazio também");
eq(conta("RECEITA_LIQUIDA / 0.00"), null, "÷ 0,00");
eq(conta("TRUNC ( - 2.7 )"), -2, "TRUNC corta, não arredonda");
eq(conta("NULLIF ( QDE , QDE_DEV )"), null, "NULLIF de iguais");
eq(conta("NULLIF ( QDE , 5 )"), 10, "NULLIF de diferentes");
eq(conta("DECODE ( pesobruto , 0 , 0 , RECEITA_LIQUIDA / pesobruto )"), 0, "o DECODE que há na tabela, com peso zero");
eq(conta("DECODE ( pesobruto , 0 , 0 , RECEITA_LIQUIDA / pesobruto )", { ...valores, pesobruto: 85 }), 10, "e com peso");
eq(conta("DECODE ( QDE , 1 , 100 , 10 , 200 , 300 )"), 200, "segundo caso");
eq(conta("DECODE ( QDE , 1 , 100 )"), null, "nenhum caso e sem o senão");
eq(conta("DECODE ( VLST_LIQ , NULLIF ( 1 , 1 ) , 7 , 8 )"), 7, "no DECODE do Oracle, vazio é igual a vazio");
ok(Math.abs(conta("RECEITA_BRUTA - 999.9") - 0.1) < 1e-9, "decimais");

const erro = (texto) => interpretar(itens(texto), catalogo).erro;
for (const [texto, mensagem] of [
  ["", ""],
  ["RECEITA_LIQUIDA #CODCLI", 'Falta um operador entre "Receita Líq." e "Clientes".'],
  ["LB (", 'Falta um operador entre "Lucro Bruto" e (.'],
  ["( LB + QDE", "Falta fechar o parêntese."],
  ["( LB QDE )", 'Falta um operador entre "Lucro Bruto" e "QDE Fat.".'],
  ["LB )", "Há um parêntese fechado a mais."],
  [")", "Há um parêntese fechado a mais."],
  ["( )", "Falta um valor dentro do parêntese."],
  ["LB /", "Falta um valor depois de ÷."],
  ["( LB + )", "Falta um valor depois de +."],
  ["* LB", "Falta um valor antes de ×."],
  ["LB + / QDE", "Falta um valor entre + e ÷."],
  ["LB , QDE", "Há um ; fora de uma função."],
  ["DECODE ( LB , 0 )", "A função DECODE está incompleta."],
  ["TRUNC", "A função TRUNC está incompleta."],
  ["TRUNC ( LB", "Falta fechar o parêntese."],
]) eq(erro(texto), mensagem, `"${texto}"`);

const texto = (t) => textoDaConta(itens(t), catalogo);
eq(texto("RECEITA_LIQUIDA / #CODCLI"), "Receita Líq. ÷ Clientes", "a conta por extenso");
eq(texto("( RECEITA_LIQUIDA - LB ) / QDE"), "(Receita Líq. − Lucro Bruto) ÷ QDE Fat.", "parênteses colados");
eq(texto("- LB * - 1.5"), "−Lucro Bruto × −1,5", "o sinal fica colado no valor");
eq(texto("DECODE ( pesobruto , 0 , 0 , LB / pesobruto )"), "DECODE(Peso Br.; 0; 0; Lucro Bruto ÷ Peso Br.)", "função");

// ── As colunas no resultado ──────────────────────────────────────────────────
const calculada = (codigo, nome, conta, resto = {}) => ({
  codigo, nome, ativa: true, soNaWeb: false, itens: conta === null ? null : itens(conta), textoOriginal: conta === null ? "SUM(QT*PUNIT)" : null, ...resto,
});
const dados = (...calculadas) => ({ disponivel: true, calculadas, ...catalogo });
const col = (chave, rotulo, tipo, casas = 2) => ({ chave, rotulo, tipo, casas });
const pedido = {
  filiais: ["7"], inicio: "2026-11-01", fim: "2026-11-30", tipoAnalise: "faturamento", situacaoVenda: [], clienteEspecial: "nao", fCont: false,
  deduzirDevolucao: true, ckt: false, tiposCliente: ["F", "J"], tiposVenda: [1], agrupamentos: ["rca"], filtros: {}, limiteGrafico: 10,
  fornecedorExclusivo: false, comparacao: null,
};
const resultado = {
  colunas: [
    col("RCA", "RCA", "texto", 0), col("RECEITA_LIQUIDA", "Receita Líq.", "valor"), col("LB", "Lucro Bruto", "valor"),
    col("pesobruto", "Peso Br.", "quantidade"), col("CONT_CODCLI", "Clientes", "quantidade", 0),
  ],
  linhas: [["ANA", 3624679.88, 100, 10, 91], ["BIA", -30, 6, 0, 0]],
  rodape: [null, 3624649.88, 106, 10, null],
  percentualDespesas: null, estoqueApuradoEm: null, filtroAplicado: pedido, base: { id: "Epoca", rotulo: "Época Distribuição" }, comparacao: null,
};
{
  const r = comColunasCalculadas(resultado, dados(
    calculada(10, "Clientes ", "#CODCLI"),
    calculada(11, "Venda/cliente", "RECEITA_LIQUIDA / #CODCLI", { soNaWeb: true }),
    calculada(12, "NOVOCAMPO", "RECEITA_LIQUIDA / pesobruto"),
    calculada(13, "Desligada", "LB", { ativa: false }),
    calculada(14, "Ilegível", null),
    calculada(15, "Mix", "#CODPROD"),
    calculada(16, "Sem a coluna", "CMV_LIQ + LB"),
  ));
  eq(r.colunas.map((c) => c.chave), ["RCA", "RECEITA_LIQUIDA", "LB", "pesobruto", "CALC_10", "CALC_11", "CALC_12"], "no fim, na ordem do código, sem a CONT_");
  eq(r.colunas.slice(4).map((c) => [c.rotulo, c.tipo, c.casas]), [["Clientes", "quantidade", 0], ["Venda/cliente", "calculada", 2], ["Receita Líq. ÷ Peso Br.", "calculada", 2]],
    "contagem sem casas, conta com duas, e o NOVOCAMPO com a própria conta");
  eq(r.linhas[0].slice(4).map((v, i) => formatar(v, r.colunas[4 + i])), ["91", "39.831,65", "362.467,99"], "a primeira linha do R56: 39.831,65 por cliente");
  eq(r.linhas[1].slice(4).map((v, i) => formatar(v, r.colunas[4 + i])), ["0", "—", "—"], "divisão por zero");
  eq(r.rodape.slice(4), ["", "", 362464.988], "o total refaz a conta; o que usa contagem fica vazio");
  eq(r.rodape.slice(4).map((v, i) => formatar(v, r.colunas[4 + i])), ["", "", "362.464,99"], "e aparece vazio, não como traço");
  ok(r.colunas[4].dicaDoTotal.startsWith("Sem total") && r.colunas[5].dicaDoTotal && !r.colunas[6].dicaDoTotal, "a razão do total vazio");
  eq(r.colunas[5].dica, "Venda/cliente = Receita Líq. ÷ Clientes", "a conta no title");
  eq(ordenar(r.linhas, 5, "asc").map((l) => l[0]), ["ANA", "BIA"], "o vazio fica no fim da ordenação");
  eq(resultado.linhas[0].length, 5, "o resultado da API não é alterado");

  const semCusto = { ...resultado, colunas: resultado.colunas.filter((c) => c.chave !== "LB"), linhas: resultado.linhas.map((l) => l.toSpliced(2, 1)), rodape: resultado.rodape.toSpliced(2, 1) };
  eq(comColunasCalculadas(semCusto, dados(calculada(1, "A", "LB * 2"), calculada(2, "B", "RECEITA_LIQUIDA * 2"))).colunas.map((c) => c.chave),
    ["RCA", "RECEITA_LIQUIDA", "pesobruto", "CALC_2"], "a conta com custo não aparece para quem não vê o custo");

  const semContagem = { ...resultado, colunas: resultado.colunas.slice(0, 4), linhas: resultado.linhas.map((l) => l.slice(0, 4)), rodape: resultado.rodape.slice(0, 4) };
  ok(comColunasCalculadas(semContagem, dados()) === semContagem && comColunasCalculadas(semContagem, undefined) === semContagem, "sem coluna calculada, o mesmo objeto");
  eq(comColunasCalculadas(resultado, undefined).colunas.length, 4, "a contagem não aparece crua se a lista falhar");
  eq(comColunasCalculadas({ ...resultado, linhas: [], rodape: [null, 0, 0, 0, null] }, dados(calculada(1, "x", "LB / pesobruto"))).rodape.at(-1), null, "sem linhas");

  eq(avisoDeContagem(resultado, dados(calculada(1, "Clientes", "#CODCLI"))), null, "tudo contado: sem aviso");
  eq(avisoDeContagem(resultado, dados(calculada(1, "Mix", "#CODPROD"), calculada(2, "NOVOCAMPO", "#NUMPED / #CODCLI"), calculada(3, "x", "#NUMPED", { ativa: false }))),
    'Apure de novo para ver "Mix" e "Pedidos ÷ Clientes": esta apuração não contou Mix e Pedidos.', "o aviso diz qual coluna e qual contagem");
  eq(avisoDeContagem(resultado, undefined), null, "sem a lista, sem aviso");
}
eq(nomeDaColuna(calculada(1, "", "RECEITA_BRUTA - ( ABAT_DESC + DEVOLUCAO ) + VLST_LIQ"), catalogo), "Receita Bruta − (Abat./Desc. + Devoluçã…", "título até 40 letras");
eq(nomeDaColuna(calculada(1, "novocampo", null), catalogo), "SUM(QT*PUNIT)", "a que a web não lê mostra o original");

// ── O que a apuração tem de contar ───────────────────────────────────────────
{
  const lista = dados(calculada(1, "a", "#CODCLI"), calculada(2, "b", "LB / #NUMPED"), calculada(3, "c", "QDE / #CODCLI"), calculada(4, "d", "#CODPROD", { ativa: false }), calculada(5, "e", null));
  eq(contagensDoPedido(lista, true), ["CODCLI", "NUMPED"], "as das ativas, cada uma uma vez");
  eq(contagensDoPedido(lista, false), ["CODCLI"], "sem contar para uma coluna que o acesso não mostra");
  eq(contagensDoPedido(undefined, true), [], "sem a lista, nenhuma");
  eq([colunaSemAcesso(itens("QDE + LB"), catalogo, false), colunaSemAcesso(itens("QDE + LB"), catalogo, true), colunaSemAcesso(itens("QDE"), catalogo, false)], ["Lucro Bruto", null, null], "a coluna que falta");
}

// ── Na comparação de períodos ────────────────────────────────────────────────
const comparado = {
  ...resultado,
  filtroAplicado: { ...pedido, comparacao: { inicio: "2026-10-01", fim: "2026-10-31" } },
  // Só as métricas, como a API manda.
  comparacao: { linhas: [[1000, 50, 5, 10], [0, 0, 0, 0]], rodape: [1000, 50, 5, null], percentualDespesas: null, estoqueApuradoEm: null },
};
const lista = dados(calculada(10, "Clientes", "#CODCLI"), calculada(11, "Venda/cliente", "RECEITA_LIQUIDA / #CODCLI"));
{
  const r = comColunasCalculadas(comparado, lista);
  eq(r.comparacao.linhas, [[1000, 50, 5, 10, 100], [0, 0, 0, 0, null]], "o outro período, sem a CONT_ e com as contas dele");
  eq(r.comparacao.rodape, [1000, 50, 5, "", ""], "e o rodapé");
  const t = tabelaDaGrade(r, ["LB"]);
  eq(t.grupos.map((g) => [g.rotulo, g.dica]), [["Lucro Bruto", undefined], ["Clientes", "Contagem sem repetir: Clientes"], ["Venda/cliente", "Venda/cliente = Receita Líq. ÷ Clientes"]], "as calculadas entram mesmo com uma escolha guardada");
  const ana = t.linhas[0].slice(4);
  eq(ana.map((v, i) => formatar(v, t.colunas[4 + i])), ["91", "10", "+810,0", "39.831,65", "100,00", "+39.731,6"], "os dois períodos e a variação em %");
  eq(t.rodape.slice(4), ["", "", "", "", "", ""], "sem total nos três");
  eq(t.linhas[1].slice(7).map((v, i) => formatar(v, t.colunas[7 + i])), ["—", "—", ""], "sem número não há variação");
}
{
  const metricas = comColunasCalculadas(comparado, lista).colunas.slice(1);
  eq(metricasVisiveis(metricas, null), ["RECEITA_LIQUIDA", "LB", "CALC_10", "CALC_11"], "no padrão, todas as calculadas");
  const sem10 = alternarMetrica(metricas, null, "CALC_10", false);
  eq(sem10, ["RECEITA_LIQUIDA", "LB", "CALC_11", "-CALC_10"], "a desmarcada fica guardada como desmarcada");
  eq(metricasVisiveis(metricas, sem10), ["RECEITA_LIQUIDA", "LB", "CALC_11"], "e continua fora");
  eq(metricasForaDoPadrao(metricas, sem10), 1, "o balão conta uma");
  eq(metricasVisiveis([...metricas, col("CALC_12", "Nova", "calculada")], sem10).at(-1), "CALC_12", "a criada depois entra marcada");
  eq(alternarMetrica(metricas, sem10, "CALC_10", true), ["RECEITA_LIQUIDA", "LB", "CALC_10", "CALC_11"], "marcar de novo tira a marca");
  const so = ["RECEITA_LIQUIDA", "LB", "CALC_10"].reduce((e, c) => alternarMetrica(metricas, e, c, false), null);
  eq(metricasVisiveis(metricas, so), ["CALC_11"], "dá para ficar só com a calculada");
  eq(alternarMetrica(metricas, so, "CALC_11", false), so, "a última não sai");
  eq(alternarMetrica(metricas.slice(0, 3), sem10, "LB", false), ["RECEITA_LIQUIDA", "CALC_11", "-CALC_10"], "o que não está neste resultado continua guardado");
  eq(esquecerCalculada(sem10, chaveDaCalculada(10)), ["RECEITA_LIQUIDA", "LB", "CALC_11"], "excluir esquece a marca");
  eq(esquecerCalculada(["CALC_9"], "CALC_9"), null, "sem mais nada, volta ao padrão");
  ok(esquecerCalculada(sem10, "CALC_99") === sem10 && esquecerCalculada(null, "CALC_1") === null, "sem marca, nada muda");
}

// ── No Excel ─────────────────────────────────────────────────────────────────
{
  const ExcelJS = createRequire(path.join(raiz, "client-new-kpi", "package.json"))("exceljs");
  const opcoes = {
    dimensoes: [], filiais: [], acessos: { veCusto: true, filtrosTravados: {} },
    padroes: { tipoAnalise: "faturamento", clienteEspecial: "nao", deduzirDevolucao: true, tiposCliente: ["F", "J"], tiposVenda: [1], limiteGrafico: 10 },
  };
  const abrir = async (r, metricas) => {
    const livro = new ExcelJS.Workbook();
    await livro.xlsx.load(await gerarPlanilha(r, metricas, new Date(2026, 11, 28, 10, 0), { opcoes, ordem: null }));
    const linhas = [];
    livro.worksheets[0].eachRow({ includeEmpty: true }, (l) => linhas.push(l.values.slice(1)));
    const topo = linhas.findIndex((l) => l[0] === "Rank");
    return { titulos: linhas[topo], corpo: linhas.slice(topo + 1), celula: (l, c) => livro.worksheets[0].getCell(topo + 1 + l, c) };
  };
  const um = await abrir(comColunasCalculadas(resultado, dados(...lista.calculadas, calculada(12, "NOVOCAMPO", "RECEITA_LIQUIDA / pesobruto"))), null);
  eq(um.titulos.slice(5), ["Clientes", "Venda/cliente", "Receita Líq. ÷ Peso Br."], "os títulos da grade");
  eq(um.corpo[0].slice(5), [91, 3624679.88 / 91, 362467.988], "os números inteiros");
  eq(um.celula(1, 7).numFmt, "#,##0.00;(#,##0.00)", "com duas casas");
  eq([um.celula(2, 7).value, um.celula(2, 8).value], [null, null], "÷ 0: célula vazia, sem traço nem zero");
  eq([um.celula(3, 6).value, um.celula(3, 7).value, um.celula(3, 8).value], [null, null, 362464.988], "o rodapé");
  const dois = await abrir(comColunasCalculadas(comparado, lista), ["LB"]);
  eq(dois.titulos.slice(5), ["Clientes nov/2026", "Clientes out/2026", "Clientes var. %", "Venda/cliente nov/2026", "Venda/cliente out/2026", "Venda/cliente var. %"], "na comparação, as três de cada uma");
}

// ── Montar a conta na janela ─────────────────────────────────────────────────
{
  const col = (valor) => ({ tipo: "coluna", valor });
  const conta = (r) => textoDaConta(r.itens, catalogo) + (r.campo ? ` [${r.campo}]` : "");
  /** Digita letra por letra, como o campo recebe. */
  const teclar = (r, texto) => [...texto].reduce((a, letra) => digitar(a, a.campo + letra), r);

  let r = inserir(RASCUNHO_VAZIO, col("QDE"));
  r = teclar(r, "*1,2");
  eq(conta(r), "QDE Fat. × [1,2]", "operador entra na hora; o número espera no campo");
  eq(textoDaConta(itensDoRascunho(r), catalogo), "QDE Fat. × 1,2", "mas a conta já o mostra");
  eq(conta(confirmar(r, [])), "QDE Fat. × 1,2", "Enter confirma o número");
  eq(conta(teclar(r, "+")), "QDE Fat. × 1,2 +", "o operador também");
  eq(conta(inserir(teclar(r, "/"), col("LB"))), "QDE Fat. × 1,2 ÷ Lucro Bruto", "e o clique numa coluna");
  eq(conta(teclar(RASCUNHO_VAZIO, "(2+3)*4/")), "(2 + 3) × 4 ÷", "uma conta inteira pelo teclado");
  eq(conta(digitar(RASCUNHO_VAZIO, " 10 − 2 ÷ 5")), "10 − 2 ÷ [5]", "ou colada");
  eq(conta(teclar(RASCUNHO_VAZIO, "abat./d")), " [abat./d]", "depois da primeira letra, o sinal é da busca");
  eq(conta(confirmar(teclar(RASCUNHO_VAZIO, "cli"), buscar("cli", catalogo, true).contagens.map((o) => o.item))), "Clientes", "Enter na busca escolhe a primeira");
  eq(conta(confirmar(teclar(RASCUNHO_VAZIO, "xyz"), [])), " [xyz]", "sem achados, o texto fica");
  eq(conta(inserir(teclar(RASCUNHO_VAZIO, "luc"), col("LB"))), "Lucro Bruto", "o clique limpa a busca");
  eq(confirmar(RASCUNHO_VAZIO, [col("LB")]), RASCUNHO_VAZIO, "Enter com o campo vazio não faz nada");

  r = rascunhoDe(itens("RECEITA_LIQUIDA / QDE + LB"));
  eq(conta(apagar(r)), "Receita Líq. ÷ QDE Fat. +", "Backspace tira a última");
  const semQde = remover(r, 2);
  eq(conta(inserir(semQde, { tipo: "contagem", valor: "CODCLI" })), "Receita Líq. ÷ Clientes + Lucro Bruto", "a parte nova entra no lugar da que saiu");
  eq(conta(inserir(mover(semQde, 99), { tipo: "operador", valor: "-" })), "Receita Líq. ÷ +Lucro Bruto −", "e o cursor volta ao fim");
  ok(apagar(RASCUNHO_VAZIO) === RASCUNHO_VAZIO && mover(r, -3).posicao === 0, "nos limites, nada quebra");

  eq(["1.500", "1.500,75", "1.2", "1,20", ",5", "12,", "007", "0,00", "1.234.567"].map(numeroDigitado), ["1500", "1500.75", "1.2", "1.20", "0.5", "12", "7", "0.00", "1234567"], "números em pt-BR");
  eq(["", "abc", "1,2,3", "1.2.3", ".", ",", "1234567890123456"].map(numeroDigitado), Array(7).fill(null), "o que não é número");
  eq(conta(teclar(RASCUNHO_VAZIO, "1,2,3+")), " [1,2,3+]", "número malfeito fica no campo, sem entrar na conta");
  eq(["0.975", "0.500", "0.125", "00.500", "0.123.456"].map(numeroDigitado), ["0.975", "0.500", "0.125", "0.500", null], "zero e ponto: é o decimal, como se escrevia na 9815");
  eq(conta(confirmar(teclar(rascunhoDe(itens("RECEITA_LIQUIDA")), "*0.975"), [])), "Receita Líq. × 0,975", "e assim vai à conta");
  eq(["", " ", "12", "12,"].map((campo) => sobraDoCampo({ ...RASCUNHO_VAZIO, campo })), Array(4).fill(null), "nada sobra no campo vazio, nem num número");
  eq(sobraDoCampo({ ...RASCUNHO_VAZIO, campo: "1,2,3" }), 'O número "1,2,3" está malfeito.', "número malfeito impede salvar");
  eq(sobraDoCampo({ ...RASCUNHO_VAZIO, campo: " cli " }), 'Escolha "cli" na lista ou apague o que está no campo.', "busca pela metade também");

  const nomes = (campo, veCusto = true) => { const b = buscar(campo, catalogo, veCusto); return [...b.colunas, ...b.contagens].map((o) => o.rotulo); };
  eq(nomes("liq"), ["Receita Líq.", "ST Liq.", "CMV Liq."], "busca sem acento");
  eq(nomes("DEVOLUÇ"), ["Devolução"], "com acento e maiúscula");
  eq(nomes("br"), ["Receita Bruta", "Lucro Bruto", "Peso Br."], "no meio do nome");
  eq(nomes("p"), ["Peso Br.", "Pedidos"], "colunas antes das contagens");
  eq(nomes("lucro", false), [], "o que o acesso não mostra não é oferecido");
  eq(nomes("12,5").length, 14, "com um número no campo, a lista inteira");

  eq(nomeSugerido(itens("RECEITA_LIQUIDA - LB"), catalogo), "Receita Líq. - Lucro Bruto", "o hífen no lugar do −, que o banco não tem");
  const longo = nomeSugerido(itens("RECEITA_BRUTA - ( ABAT_DESC + DEVOLUCAO )"), catalogo);
  ok(longo.length <= 30 && longo.endsWith("…"), `até 30 letras: "${longo}"`);

  const nova = itens("LB / QDE");
  const aoSalvar = (nome, conta) => nomeAoSalvar({ ...calculada(5, nome, conta) }, nova, catalogo);
  eq(nomeAoSalvar(null, nova, catalogo), "Lucro Bruto ÷ QDE Fat.", "coluna nova: a conta");
  eq(aoSalvar("Meu lucro", "LB"), "Meu lucro", "o nome que alguém deu fica");
  eq(aoSalvar("Lucro Bruto", "LB"), "Lucro Bruto ÷ QDE Fat.", "o que era a conta acompanha a nova");
  eq(aoSalvar("NOVOCAMPO", "LB"), "Lucro Bruto ÷ QDE Fat.", "e o da 9815 também");

  const partes = (conta, i = 0) => exemplo(resultado, i, itens(conta), catalogo);
  eq(partes("RECEITA_LIQUIDA / #CODCLI"), { linha: "ANA", partes: ["3.624.679,88", "", "91"], total: "39.831,65" }, "os números de uma linha de verdade");
  eq(partes("RECEITA_LIQUIDA / #CODCLI", 1), { linha: "BIA", partes: ["(30,00)", "", "0"], total: "—" }, "na outra linha, a divisão por zero");
  eq(partes("RECEITA_LIQUIDA / #CODPROD"), { linha: "ANA", partes: ["3.624.679,88", "", null], total: null }, "contagem não apurada");
  eq(partes("RECEITA_LIQUIDA /").total, null, "conta incompleta");
  eq(partes("#CODCLI").total, "91", "contagem sozinha sem casas");
  eq(exemplo({ ...resultado, linhas: [] }, 0, itens("LB"), catalogo), null, "sem linhas");

  const lista = dados(calculada(5, "a", "LB"), calculada(9, "b", "QDE"));
  eq(comMudanca(lista, 5, { ativa: false }).calculadas.map((c) => c.ativa), [false, true], "ligar e desligar na hora");
  eq(comColuna(lista, calculada(7, "c", "LB")).calculadas.map((c) => c.codigo), [5, 7, 9], "a nova na ordem do código");
  eq(semColuna(lista, 5).calculadas.map((c) => c.codigo), [9], "excluir");
  ok(lista.calculadas[0].ativa, "a lista de antes não muda: é a que volta se a gravação falhar");
}

// ── Centavos em ponto flutuante: o que o Oracle calcula em decimal ───────────
{
  const valor = (conta, linha) => calcular(interpretar(itens(conta), catalogo).arvore, (i) => linha[i.valor] ?? null);
  const divisor = "LB / ( RECEITA_BRUTA - ABAT_DESC - DEVOLUCAO )";
  eq(valor(divisor, { LB: 10, RECEITA_BRUTA: 100.1, ABAT_DESC: 33.4, DEVOLUCAO: 66.7 }), null, "tudo devolvido: o divisor é zero, e não 0,00000000000001");
  eq(valor(divisor, { LB: 10, RECEITA_BRUTA: 1000000.1, ABAT_DESC: 999999.1, DEVOLUCAO: 1 }), null, "também quando a sobra vem de um número grande");
  let sobras = 0;
  for (let k = 1; k <= 20000; k++) {
    const [abat, devolucao] = [(k * 7919) % 1000003, (k * 104729) % 9999991];
    if (valor(divisor, { LB: 10, RECEITA_BRUTA: (abat + devolucao) / 100, ABAT_DESC: abat / 100, DEVOLUCAO: devolucao / 100 }) !== null) sobras++;
  }
  eq(sobras, 0, "em 20 mil linhas todas devolvidas, nenhuma conta gigante");
  eq(valor(divisor, { LB: 1, RECEITA_BRUTA: 9999999999.99, ABAT_DESC: 9999999999.98, DEVOLUCAO: 0 }), 100, "um centavo de verdade continua um centavo");
  eq(valor("TRUNC ( QDE * 1.15 )", { QDE: 100 }), 115, "TRUNC não perde a unidade");
  eq(valor("TRUNC ( QDE * 1.15 )", { QDE: 99.99 }), 114, "nem ganha uma");
  eq(valor("NULLIF ( QDE * 1.1 , 121 )", { QDE: 110 }), null, "NULLIF acha o igual");
  eq(valor("DECODE ( QDE * 1.1 , 121 , 1 , 2 )", { QDE: 110 }), 1, "DECODE também");
  ok(Object.is(valor("LB - LB", { LB: 0.1 }), 0), "zero sem sinal");
}

// ── As gravações, com o React Query do projeto e a API de mentira ────────────
{
  const exigir = createRequire(path.join(raiz, "client-new-kpi/package.json"));
  const { QueryClient, QueryObserver, MutationObserver } = exigir("@tanstack/react-query");
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const montar = async () => {
    let banco = [calculada(5, "a", "LB"), calculada(9, "b", "QDE")];
    let leituras = 0;
    globalThis.fetch = async (url, { method = "GET", body } = {}) => {
      const responder = (status, corpo) => new Response(JSON.stringify(corpo), { status, headers: { "Content-Type": "application/json" } });
      await espera(15);
      if (method === "GET") {
        leituras++;
        return responder(200, { sucesso: true, dados: dados(...banco) });
      }
      const codigo = Number(String(url).split("/").at(-1));
      const mudanca = body ? JSON.parse(body) : {};
      if (mudanca.nome === "🙂") return responder(400, { sucesso: false, mensagem: "recusado" });
      if (method === "DELETE") banco = banco.filter((c) => c.codigo !== codigo);
      else banco = banco.map((c) => (c.codigo === codigo ? { ...c, ...mudanca } : c));
      return responder(200, { sucesso: true, dados: method === "DELETE" ? codigo : banco.find((c) => c.codigo === codigo) });
    };
    const cliente = new QueryClient();
    const queryKey = ["calculadas", "teste"];
    const { apiClient } = await import("../../../../client-new-kpi/services/apiClient.ts");
    const leitura = new QueryObserver(cliente, { queryKey, queryFn: () => apiClient.get("/api/rentabilidade/colunas-calculadas"), staleTime: 60000 });
    const parar = leitura.subscribe(() => {});
    await espera(40);
    const { mudar, excluir } = gravacoesDasCalculadas(cliente, queryKey);
    const tela = () => cliente.getQueryData(queryKey).calculadas.map((c) => [c.codigo, c.nome, c.ativa]);
    return {
      tela,
      banco: () => banco.map((c) => [c.codigo, c.nome, c.ativa]),
      leituras: () => leituras,
      mudar: (codigo, mudanca) => new MutationObserver(cliente, mudar).mutate({ codigo, mudanca }),
      excluir: (codigo) => new MutationObserver(cliente, excluir).mutate(codigo),
      fim: () => (parar(), cliente.clear()),
    };
  };

  const m = await montar();
  const recusada = m.mudar(5, { nome: "🙂" }).catch((e) => e.message);
  const seguinte = m.mudar(9, { ativa: false });
  await espera(5);
  eq(m.tela(), [[5, "🙂", true], [9, "b", false]], "as duas valem na tela na hora");
  eq(await recusada, "recusado", "a primeira é recusada");
  await seguinte;
  await espera(60);
  eq(m.banco(), [[5, "a", true], [9, "b", false]], "no banco, só a segunda");
  eq(m.tela(), m.banco(), "a tela termina igual ao banco, mesmo com a recusa no meio da fila");
  const antes = m.leituras();
  await Promise.all([m.mudar(5, { ativa: false }), m.mudar(5, { ativa: true }), m.excluir(9)]);
  await espera(60);
  eq([m.tela(), m.banco()], [[[5, "a", true]], [[5, "a", true]]], "três seguidas, na ordem dos cliques");
  eq(m.leituras() - antes, 1, "e uma leitura só, no fim da fila");
  m.fim();
}

console.log(`rt29: ${n} verificações ok`);
