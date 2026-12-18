/**
 * sp83: o nome das coberturas é "Cobe" (Gabriel, 18/12/2026). Na grade, "Cobe / 3 m fechados" (a média
 * dos 3 meses fechados, sem o mês atual) e "Cobe / ritmo"; no papel, "Cobe" e "Cobe.R". A conta não muda.
 * Sem banco.
 *
 *   node --experimental-strip-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/simulador-preco/validacao/sp83_nome_cobe.mjs
 */
import { readFileSync } from "node:fs";

const ler = (c) => readFileSync(c, "utf8");
const tabela = ler("client-new-kpi/components/simulador-preco/TabelaSimulador.tsx");
const bloco = ler("client-new-kpi/components/simulador-preco/relatorio/BlocoDoProduto.tsx");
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
ok(/title=\{TEXTO_DA_COBERTURA\} > (?:\{\/\*[^*]*\*\/\} )?Cobe <span className="block font-normal normal-case tracking-normal">3 m fechados<\/span>/.test(t),
  "o título da cobertura na grade: Cobe / 3 m fechados");
ok(/title=\{TEXTO_DA_COBERTURA_NO_RITMO\} > Cobe <span className="block font-normal normal-case tracking-normal">ritmo<\/span>/.test(t),
  "o título da cobertura no ritmo na grade: Cobe / ritmo");
const { COLUNAS_DA_GRADE } = await import("@/lib/colunasDaGrade");
eq(COLUNAS_DA_GRADE.find((c) => c.id === "cobertura")?.rotulo, "Cobe 3 m fechados", "o painel de colunas: Cobe 3 m fechados");
eq(COLUNAS_DA_GRADE.find((c) => c.id === "coberturaRitmo")?.rotulo, "Cobe ritmo", "o painel de colunas: Cobe ritmo");

// ── O papel ──
ok(/<th>Cobe<\/th>/.test(bloco) && /<th>Cobe\.R<\/th>/.test(bloco), "o papel: Cobe (linha 1) e Cobe.R (linha 2)");

// ── A Tabela gabarito ──
const g = await import("@/lib/gabaritoDoRelatorio");
const campos = g.CAMPOS_DO_GABARITO.map((c) => c.campo);
ok(campos.includes("Cobe") && campos.includes("Cobe.R"), "o gabarito tem os campos Cobe e Cobe.R");
const contas = g.CONTAS_DO_GABARITO.map((c) => c.nome);
ok(contas.includes("Cobe") && contas.includes("Cobe.R"), "As contas: Cobe e Cobe.R");
ok(g.buscarCampos("cobe").length >= 2, "a busca acha \"cobe\"");
ok(/ex\.: Cobe\)/.test(painel), "o exemplo da busca é Cobe");

// ── Nada visível com o nome velho ──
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
