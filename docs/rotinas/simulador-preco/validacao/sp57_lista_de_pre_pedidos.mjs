/**
 * sp57: a lista de pré-pedidos e a exportação, no front (spec docs/superpowers/specs/2026-12-11-simulador-exportar-pre-pedido-design.md).
 * Sem banco e sem rede: posições, quando dá para exportar, filtros na URL, % do ST, totais por filial,
 * o link do carrinho e os textos da exportação.
 *
 *   node --experimental-strip-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs \
 *     docs/rotinas/simulador-preco/validacao/sp57_lista_de_pre_pedidos.mjs
 */
import {
  filtrosDaUrl, linkDaLista, mensagemDaExportacao, mensagemDeFalha, motivoSemExportar, nomeDaPosicao, percentualDoSt,
  totaisPorFilial, urlDosFiltros,
} from "@/lib/prePedido.ts";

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

// ── 1. Posições (D9) ──
eq(["L", "E", "C", "D", "A", "X"].map(nomeDaPosicao),
  ["Liberado", "Exportado", "Cancelado", "Em digitação", "Em análise", "X"], "nomes das posições");

// ── 2. Quando dá para exportar (D7, D11) ──
eq(motivoSemExportar({ posicao: "L" }, true), null, "Liberado com a chave ligada: exporta");
eq(/liberado/i.test(motivoSemExportar({ posicao: "E" }, true) ?? ""), true, "Exportado: só liberado exporta");
eq(/desligada/i.test(motivoSemExportar({ posicao: "L" }, false) ?? ""), true, "chave desligada: diz que está desligada");

// ── 3. Filtros na URL (D14, D18) ──
const hoje = new Date(2026, 11, 11);
eq(filtrosDaUrl(new URLSearchParams(""), hoje), { de: "2026-12-01", ate: "2026-12-11", numero: null, pagina: 1 },
  "sem filtro: do dia 1 do mês até hoje, página 1");
eq(filtrosDaUrl(new URLSearchParams("de=2026-10-16&ate=2026-10-16&numero=44207&pagina=3"), hoje),
  { de: "2026-10-16", ate: "2026-10-16", numero: 44207, pagina: 3 }, "filtros lidos da URL");
eq(filtrosDaUrl(new URLSearchParams("numero=abc&pagina=0"), hoje).numero, null, "número inválido: nulo");
eq(filtrosDaUrl(new URLSearchParams("numero=abc&pagina=0"), hoje).pagina, 1, "página menor que 1: 1");
eq(filtrosDaUrl(new URLSearchParams("de=lixo"), hoje).de, "2026-12-01", "data inválida: o padrão");
{
  const f = { de: "2026-10-16", ate: "2026-12-11", numero: 44207, pagina: 2 };
  eq(filtrosDaUrl(new URLSearchParams(urlDosFiltros(f)), hoje), f, "ida e volta pela URL");
  eq(urlDosFiltros({ ...f, numero: null, pagina: 1 }).includes("numero"), false, "sem número: fora da URL");
}

// ── 4. % do ST de entrada, pelos percentuais gravados ──
eq(percentualDoSt(58.72, 25, 12), 27.68, "% do ST: (1 + 58,72%) × 25 − 12 = 27,68");
eq(percentualDoSt(0, 0, 0), 0, "sem ST: 0");

// ── 5. Totais por filial (D19), em ordem numérica ──
{
  const item = (codFilial, qtPedida, prFinal) => ({
    codFilial, codProd: 1, descricao: "", prCompra: prFinal, prNet: prFinal, vlSt: 0, percIva: 0,
    percAliqInt: 0, percAliqExt: 0, qtPedida, vlIpi: 0, prFinal,
  });
  eq(totaisPorFilial([item("27", 2, 10.5), item("7", 100, 7.125056), item("27", 1, 3)]),
    [{ codFilial: "7", total: 712.51 }, { codFilial: "27", total: 24 }], "7 antes da 27; Σ qtd × preço final");
}

// ── 6. O link do carrinho (Review Focus 5) ──
{
  const link = linkDaLista(44266, hoje);
  eq(link.startsWith("/simulador-preco/pre-pedidos?"), true, "link para a página");
  eq(["numero=44266", "de=2026-12-11", "ate=2026-12-11"].every((p) => link.includes(p)), true, "número e o período do dia");
}

// ── 7. Os textos da exportação ──
eq(mensagemDaExportacao({ tipo: "exportado", sugestoes: [{ codFilial: "7", numSugestao: 42650 }, { codFilial: "27", numSugestao: 42651 }] }, 44266),
  "Pré-pedido 44266 exportado: sugestões 42650 (filial 7), 42651 (filial 27).", "exportado");
{
  const ja = mensagemDaExportacao({ tipo: "jaTemSugestao", sugestoes: [{ codFilial: "7", numSugestao: 42643 }] }, 44266);
  eq(ja.startsWith("Já existe sugestão no WinThor para o pré-pedido 44266"), true, "já tem sugestão: começo");
  eq(ja.endsWith("Confira na 220 antes de exportar de novo."), true, "já tem sugestão: fim");
}
eq(/Exportado/.test(mensagemDaExportacao({ tipo: "naoLiberado", posicao: "E" }, 44266)), true, "não liberado cita a posição");

// ── 8. As falhas da exportação (spec 6): a mesma função da gravação, com o verbo da exportação ──
eq(/não dá para saber se exportou/.test(mensagemDeFalha(0, "", "exportacao")), true, "sem resposta: não afirma que não exportou");
eq(/lista/.test(mensagemDeFalha(0, "", "exportacao")), true, "sem resposta: manda conferir a lista");
eq(mensagemDeFalha(409, "O banco estava ocupado. Nada foi exportado; tente de novo.", "exportacao"),
  "Não exportou: O banco estava ocupado. Nada foi exportado; tente de novo.", "com resposta: a mensagem da API");
eq(mensagemDeFalha(409, "x."), "Não gravou: x. O carrinho continua como estava.", "a gravação continua igual");

console.log(`${conferencias - falhas}/${conferencias} conferências ${falhas ? `— ${falhas} FALHA(S)` : "OK"}`);
process.exit(falhas ? 1 : 0);
