/**
 * sp83: o nome das coberturas. Na grade e no painel de colunas, "Meses de estoque / pela média de 3 meses" (os 3 meses
 * fechados, sem o mês atual) e "Meses de estoque / pela venda deste mês" (a do mês projetada; antes, "ritmo"). Nomes de
 * 30/12/2026, aprovados pelo Gabriel; foi "Cobertura" em 29/12/2026 e "Cobe" desde 18/12/2026. No papel e no gabarito dele, "Cobe" e "Cobe.R", porque a coluna da folha é estreita. A conta não muda. Sem banco.
 *
 *   node --experimental-strip-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/simulador-preco/validacao/sp83_nome_cobe.mjs
 */
import { readFileSync } from "node:fs";

const ler = (c) => readFileSync(c, "utf8");
const tabela = ler("client-new-kpi/components/simulador-preco/TabelaSimulador.tsx");
const bloco = ler("client-new-kpi/components/simulador-preco/relatorio/BlocoDoProduto.tsx") + ler("client-new-kpi/components/simulador-preco/relatorio/formatoDoPapel.ts");
const painel = ler("client-new-kpi/components/simulador-preco/PainelDoGabarito.tsx");
const relatorioMd = ler("docs/rotinas/simulador-preco/RELATORIO_PRE_COMPRA.md");

let conferencias = 0;
let falhas = 0;
function ok(condicao, descricao, detalhe = "") {
  conferencias++;
  if (!condicao) {
    falhas++;
    console.log(`FALHA  ${descricao}${detalhe ? `\n       ${detalhe}` : ""}`);
  }
}
const eq = (a, b, d) => ok(JSON.stringify(a) === JSON.stringify(b), d, `esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`);
/** Tira comentários de JS/TSX: só o que a pessoa vê conta. */
const semComentarios = (t) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

// ── A grade ──
const t = tabela.replace(/\s+/g, " ");
ok(/title=\{TEXTO_DA_COBERTURA\} > (?:\{\/\*[^*]*\*\/\} )?Meses de <br \/> estoque <span className="block font-normal normal-case tracking-normal">pela média de 3 meses<\/span>/.test(t),
  "o título na grade: Meses de estoque / pela média de 3 meses");
ok(/title=\{TEXTO_DA_COBERTURA_NO_RITMO\} > Meses de <br \/> estoque <span className="block font-normal normal-case tracking-normal">pela venda deste mês<\/span>/.test(t),
  "o título no ritmo na grade: Meses de estoque / pela venda deste mês");
const { COLUNAS_DA_GRADE } = await import("@/lib/colunasDaGrade");
eq(COLUNAS_DA_GRADE.find((c) => c.id === "cobertura")?.rotulo, "Meses de estoque pela média de 3 meses", "o painel de colunas: Meses de estoque pela média de 3 meses");
eq(COLUNAS_DA_GRADE.find((c) => c.id === "coberturaRitmo")?.rotulo, "Meses de estoque pela venda deste mês", "o painel de colunas: Meses de estoque pela venda deste mês");
ok(!/\bCobe\b/.test(semComentarios(tabela)), "a grade não mostra mais o nome curto");
ok(!/\bCobertura\b/.test(semComentarios(tabela)), "nem o nome de 29/12/2026, nos títulos e nas dicas do Total");
const { TEXTO_DA_COBERTURA, TEXTO_DA_COBERTURA_NO_RITMO } = await import("@/lib/coberturaDoEstoque");
ok(TEXTO_DA_COBERTURA.startsWith("Meses de estoque pela média de 3 meses: "), "a dica do título começa pelo nome da coluna");
ok(TEXTO_DA_COBERTURA_NO_RITMO.startsWith("Meses de estoque pela venda deste mês: "), "a dica do título do ritmo também");
ok(/projetada/.test(TEXTO_DA_COBERTURA_NO_RITMO), "e diz que a venda do mês é projetada");

// ── O papel ──
const { COLUNAS_DO_PAPEL } = await import("@/components/simulador-preco/relatorio/formatoDoPapel");
ok(COLUNAS_DO_PAPEL.some((c) => c.cima === "Cobe") && COLUNAS_DO_PAPEL.some((c) => c.baixo === "Cobe.R"), "o papel: Cobe (linha 1) e Cobe.R (linha 2)");

// ── A Tabela gabarito ──
const g = await import("@/lib/gabaritoDoRelatorio");
const campos = g.CAMPOS_DO_GABARITO.map((c) => c.campo);
ok(campos.includes("Cobe") && campos.includes("Cobe.R"), "o gabarito tem os campos Cobe e Cobe.R");
const contas = g.CONTAS_DO_GABARITO.map((c) => c.nome);
ok(contas.includes("Cobe") && contas.includes("Cobe.R"), "As contas: Cobe e Cobe.R");
ok(g.buscarCampos("cobe").length >= 2, "a busca acha \"cobe\"");
// Quem vem da grade procura pelo nome da grade: a busca do gabarito tem de achar as duas do papel.
const pelaGrade = g.buscarCampos("cobertura").map((c) => c.campo);
ok(pelaGrade.includes("Cobe") && pelaGrade.includes("Cobe.R"), "a busca por \"cobertura\" acha Cobe e Cobe.R", JSON.stringify(pelaGrade));
const peloNomeNovo = g.buscarCampos("meses de estoque").map((c) => c.campo);
ok(peloNomeNovo.includes("Cobe") && peloNomeNovo.includes("Cobe.R"), "a busca por \"meses de estoque\" também", JSON.stringify(peloNomeNovo));
ok(/ex\.: Cobe\)/.test(painel), "o exemplo da busca é Cobe");

const nomesNoGabarito = JSON.stringify(g.CAMPOS_DO_GABARITO);
ok(/Na grade é a Meses de estoque pela venda deste mês\./.test(nomesNoGabarito) && /Na grade é a Meses de estoque pela média de 3 meses\./.test(nomesNoGabarito),
  "o gabarito diz o nome que está na grade");

// ── Nada visível com o nome velho ──
for (const [nome, texto] of [["a grade", semComentarios(tabela)], ["o gabarito", nomesNoGabarito], ["o RELATORIO_PRE_COMPRA.md", relatorioMd]])
  ok(!/Meses de estoque (?:3 m fechados|ritmo)|>3 m fechados<|>ritmo</.test(texto), `${nome}: sem "3 m fechados" e "ritmo" no nome`);
const velho = /\bCob\.(?!e)|Cob\.R\b|"Cob\b/;
const textoGabarito = JSON.stringify([g.CAMPOS_DO_GABARITO, g.CONTAS_DO_GABARITO, g.CORES_DO_GABARITO]);
ok(!velho.test(textoGabarito), "o gabarito não fala mais em Cob. / Cob.R", textoGabarito.match(velho)?.[0] ?? "");
for (const [nome, texto] of [["TabelaSimulador", tabela], ["BlocoDoProduto", bloco], ["PainelDoGabarito", painel]]) {
  const visivel = semComentarios(texto);
  ok(!velho.test(visivel), `${nome}: sem Cob. / Cob.R fora dos comentários`, visivel.match(velho)?.[0] ?? "");
}
ok(/\bCobe\.R\b/.test(relatorioMd) && !/Cob\.R\b/.test(relatorioMd), "RELATORIO_PRE_COMPRA.md usa Cobe.R");

console.log(falhas === 0
  ? `sp83: ${conferencias} conferências, todas passaram.`
  : `sp83: ${falhas} de ${conferencias} conferências FALHARAM.`);
process.exit(falhas === 0 ? 0 : 1);
