/**
 * sp110 — O "GROSS depois reforma" virou "Preço sugerido sistema" e foi para a aba Preço; a Reforma vem antes do
 * Preço e, recolhida, fica com a Alíquota efetiva (CBS % + IBS %); a Situação RFB começa desmarcada no painel de
 * colunas (Gabriel, 29/12/2026). Nenhuma conta mudou: é o mesmo `precoNovo`. Sem banco.
 *
 *   node --experimental-strip-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs \
 *     docs/rotinas/simulador-preco/validacao/sp110_preco_sugerido_e_aliquota.mjs
 */
import { readFileSync } from "node:fs";
import * as catalogo from "@/lib/colunasDaGrade";
import { GRUPOS_RECOLHIVEIS, RECOLHIDOS_NO_INICIO } from "@/lib/gruposRecolhiveis";
import * as linha from "@/lib/reformaDaLinha";

let conferencias = 0;
let falhas = 0;
function eq(obtido, esperado, descricao) {
  conferencias++;
  const a = JSON.stringify(obtido);
  const b = JSON.stringify(esperado);
  if (a !== b) {
    falhas++;
    console.log(`FALHA  ${descricao}\n       esperado ${b}, veio ${a}`);
  }
}
const ok = (cond, descricao) => eq(!!cond, true, descricao);
const ler = (f) => readFileSync(`client-new-kpi/${f}`, "utf8").replace(/\r\n/g, "\n");
const { COLUNAS_DA_GRADE, GRUPOS_DA_GRADE, posicoesEscondidas } = catalogo;
const tabela = ler("components/simulador-preco/TabelaSimulador.tsx");
const celulas = ler("components/simulador-preco/CelulasReforma.tsx");

// ── 1. As abas: Reforma antes do Preço, e o preço dentro da aba Preço ──
eq(GRUPOS_DA_GRADE.map((g) => g.titulo).slice(-3), ["Saída", "Reforma", "Preço"], "a Reforma vem antes do Preço");
const doGrupo = (grupo) => COLUNAS_DA_GRADE.filter((c) => c.grupo === grupo).map((c) => c.rotulo);
eq(doGrupo("preco"), ["ST", "Preço antes reforma", "Preço oferta", "Preço revista", "Preço sugerido sistema"], "o Preço sugerido é a última coluna, com o Preço revista à esquerda (Gabriel, 29/12/2026)");
ok(!COLUNAS_DA_GRADE.some((c) => /GROSS/.test(c.rotulo)), "o nome GROSS saiu do painel de colunas");
ok(!doGrupo("reforma").some((r) => /Preço/.test(r)), "a Reforma ficou sem preço");

// ── 2. A Alíquota efetiva: CBS % + IBS % ──
const { aliquotaEfetiva = () => undefined } = linha;
eq(aliquotaEfetiva({ efetivaCbs: 0.9, efetivaIbs: 0.1 }), 1, "2026: 0,9 + 0,1 = 1");
eq(aliquotaEfetiva({ efetivaCbs: 8.8, efetivaIbs: 17.7 }), 26.5, "2033: 8,8 + 17,7 = 26,5");
eq(aliquotaEfetiva({ efetivaCbs: 0.36, efetivaIbs: 0.04 }), 0.4, "com redução de 60%: 0,36 + 0,04 = 0,4");
eq(aliquotaEfetiva({ efetivaCbs: 0.1, efetivaIbs: 0.2 }), 0.3, "sem a sujeira da vírgula binária (0,30000000000000004)");
eq(aliquotaEfetiva({ efetivaCbs: 0, efetivaIbs: 0 }), 0, "alíquota zero é zero, e não vazio");
eq([aliquotaEfetiva({ efetivaCbs: null, efetivaIbs: 0.1 }), aliquotaEfetiva({ efetivaCbs: 0.9, efetivaIbs: null })], [null, null], "faltando uma, não mostra a soma pela metade");
eq(GRUPOS_RECOLHIVEIS.find((g) => g.id === "reforma")?.fica, COLUNAS_DA_GRADE.find((c) => c.id === "aliquotaEfetiva")?.posicao, "recolhida, a Reforma fica com a Alíquota efetiva");
ok(/textoAliquota\(aliquotaEfetiva\(/.test(celulas) && /Alíquota\s*<br \/>\s*efetiva/.test(celulas), "a grade mostra a soma, com o título");

// ── 3. O cabeçalho e as células na mesma ordem do catálogo ──
const cabecalho = tabela.slice(tabela.indexOf('<th className="celula-descricao largura-codigo-e-produto'), tabela.indexOf("</thead>"));
const ordemDoTitulo = [">CMV</th>", "<CabecalhoReforma />", ">ST</th>", "Preço antes\n", "oferta\n", "revista\n", "<CabecalhoDoPrecoSugerido />"].map((t) => cabecalho.indexOf(t));
ok(ordemDoTitulo.every((p, i) => p > (ordemDoTitulo[i - 1] ?? 0)), `no cabeçalho, na mesma ordem: ${ordemDoTitulo}`);
const ordemDaCelula = ["<CelulasReforma reforma={reforma} />", "numero(prFinal)", "numero(p.precoOferta ?? null)", "numero(p.precoRevista ?? null)", "<CelulaDoPrecoSugerido reforma={reforma} />"].map((t) => tabela.indexOf(t));
ok(ordemDaCelula.every((p, i) => p > (ordemDaCelula[i - 1] ?? 0)), `nas linhas, na mesma ordem: ${ordemDaCelula}`);
const grupos = ['aVista("saida") > 0', 'aVista("reforma") > 0', 'aVista("preco") > 0'].map((t) => tabela.indexOf(t));
ok(grupos.every((p, i) => p > (grupos[i - 1] ?? 0)), "os títulos das abas, na mesma ordem");
const reformaTh = celulas.slice(celulas.indexOf("export function CabecalhoReforma"), celulas.indexOf("export function CabecalhoDoPrecoSugerido"));
eq(reformaTh.split("<th ").length - 1, 9, "a Reforma tem 9 títulos");
const reformaTd = celulas.slice(celulas.indexOf("export function CelulasReforma"), celulas.indexOf("export function CelulaDoPrecoSugerido"));
eq(reformaTd.split("<td").length - 1, 9, "e 9 células");
ok(!/precoNovo/.test(reformaTd), "sem o preço entre elas");
const sugerido = celulas.slice(celulas.indexOf("export function CelulaDoPrecoSugerido"), celulas.indexOf("function Situacao("));
ok(/r\.precoNovo/.test(sugerido) && /col-gross-reforma/.test(sugerido) && /AVISO_VERBA_PASSA_DO_CUSTO/.test(sugerido), "o preço é o mesmo precoNovo, com o verde e o aviso da verba");
ok(/Preço sugerido\s*<br \/>\s*sistema/.test(celulas) && !/GROSS depois\s*<br/.test(celulas), "o título é Preço sugerido sistema");

// O mesmo nome no quadro do produto, e a dica dos dois diz que é o GROSS depois reforma (Gabriel, 29/12/2026).
const dica = linha.DICA_DO_PRECO_SUGERIDO ?? "";
ok(/^É o GROSS depois reforma\b/.test(dica), "a dica começa dizendo que é o GROSS depois reforma");
ok(/todos os tributos/.test(dica) && /Preço de venda do quadro/.test(dica), "e diz o que ele soma e onde mais aparece");
const cabecalhoSugerido = celulas.slice(celulas.indexOf("export function CabecalhoDoPrecoSugerido"), celulas.indexOf("export function IconeAviso"));
ok(/title=\{DICA_DO_PRECO_SUGERIDO\}/.test(cabecalhoSugerido), "a grade usa essa dica no título da coluna");
const faixa = ler("components/simulador-preco/FaixaNetGross.tsx");
ok(faixa.includes('["Preço sugerido sistema", r.precoNovo, DICA_DO_PRECO_SUGERIDO]'), "o quadro usa o mesmo nome, o mesmo número e a mesma dica");
ok(!/"GROSS depois reforma"/.test(faixa) && /rotulo === "Preço sugerido sistema"/.test(faixa), "o nome antigo saiu do quadro, e o verde continua na linha certa");
ok(faixa.includes('["GROSS antes reforma", reforma.prFinal'), "o GROSS antes reforma continua com o nome dele");

// Recolhida, a aba Preço fica com o Preço sugerido sistema (Gabriel, 29/12/2026; era o Preço antes reforma).
const soPreco = posicoesEscondidas(new Set(), new Set(["preco"]));
eq(COLUNAS_DA_GRADE.filter((c) => c.grupo === "preco" && !soPreco.has(c.posicao)).map((c) => c.id), ["precoSugerido"], "recolhida, a aba Preço mostra só o Preço sugerido sistema");
ok(tabela.includes('"Encolher Preço: ficar só com o Preço sugerido sistema"'), "a dica do botão diz isso");
// Sozinha, a coluna verde perde a sombra dela para a da divisória do grupo: a linha branca entre os produtos tem de vir junto.
ok(/tbody > tr > td:nth-child\(69\) \{ box-shadow: [^;]*inset 0 -1px 0 var\(--linha-da-celula, transparent\);/.test(catalogo.cssDasColunas(soPreco)), "a divisória do grupo leva também a linha de baixo da célula");
ok(/tbody td\.col-gross-reforma \{[^}]*--linha-da-celula: rgb\(255 255 255 \/ 0\.35\);/.test(ler("app/globals.css")), "e a coluna verde diz qual é a linha dela");

// ── 4. A Situação RFB começa desmarcada no painel ──
const inicio = catalogo.OCULTAS_NO_INICIO ?? [];
eq([...inicio], ["situacaoRfb"], "só a Situação RFB começa escondida");
ok(/\[ocultas, setOcultas\] = useState<ReadonlySet<string>>\(\(\) => new Set\(OCULTAS_NO_INICIO\)\)/.test(ler("hooks/useColunasDaGrade.ts")), "a tela começa por essa lista");
const abrindo = posicoesEscondidas(new Set(inicio), new Set(RECOLHIDOS_NO_INICIO));
eq(COLUNAS_DA_GRADE.filter((c) => c.grupo === "reforma" && !abrindo.has(c.posicao)).map((c) => c.id), ["aliquotaEfetiva"], "na abertura, a Reforma mostra só a Alíquota efetiva");
const comMais = posicoesEscondidas(new Set(inicio), new Set());
eq(COLUNAS_DA_GRADE.filter((c) => comMais.has(c.posicao)).map((c) => c.id), ["situacaoRfb"], "com o + de todos, só a Situação RFB continua escondida");

// O aviso azul do botão conta o que a PESSOA escondeu: a Situação RFB, que já vem assim, não acende.
const { escondidasPelaPessoa = () => undefined } = catalogo;
eq([new Set(inicio), new Set([...inicio, "cst"]), new Set(["cst"]), new Set()].map((o) => escondidasPelaPessoa(o)), [0, 1, 1, 0], "o aviso do botão não conta a que já vem escondida");
const seletor = ler("components/simulador-preco/SeletorDeColunas.tsx");
ok(/escondidasPelaPessoa\(ocultas\)/.test(seletor), "o botão usa essa conta");
ok(/onOcultas\(new Set\(\)\)/.test(seletor), '"Todas" mostra também a Situação RFB');

// Sem a Situação RFB à vista, o "—" do preço precisa dizer o motivo.
ok(/title=\{motivoSemConta\(reforma\)\}/.test(sugerido), "o Preço sugerido vazio diz o motivo na dica");
ok(/caso === "carregando" \? \([\s\S]{0,160}\[--primary:#fff\][\s\S]{0,30}<IndicadorCarregando/.test(sugerido), "e mostra que a consulta à Receita está em andamento, em branco: o azul some sobre o verde");
ok(!/Situação RFB/.test(tabela), 'a dica do "+" não promete a coluna que continua escondida');

console.log(`sp110: ${conferencias} conferências, ${falhas} falha(s).`);
if (falhas > 0) process.exit(1);
