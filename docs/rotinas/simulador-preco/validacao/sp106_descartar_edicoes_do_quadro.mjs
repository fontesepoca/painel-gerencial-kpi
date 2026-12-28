/**
 * sp106: sair do quadro do produto sem perder a edição por engano (Gabriel, 28/12/2026).
 * O "Continuar simulando" fechava descartando o que foi digitado: o quadro mostrava o valor certo e a grade ficava com
 * o antigo. Agora o botão diz "Cancelar", e toda saída sem confirmar pergunta antes, se houver edição.
 *
 *   node --experimental-strip-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs \
 *     docs/rotinas/simulador-preco/validacao/sp106_descartar_edicoes_do_quadro.mjs
 */
import { readFileSync } from "node:fs";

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
const ok = (condicao, descricao) => eq(!!condicao, true, descricao);
const ler = (c) => {
  try {
    return readFileSync(new URL(`../../../../client-new-kpi/components/simulador-preco/${c}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
  } catch {
    return "";
  }
};
const quadro = ler("QuadroSimulacao.tsx");
const pergunta = ler("ConfirmarDescarte.tsx");

// ── 1. O rótulo diz o que o botão faz ──
// Sem os comentários: o do rodapé conta que o nome era esse.
ok(!/Continuar simulando/.test(quadro.replace(/\/\*[\s\S]*?\*\//g, "")), "nenhum botão do quadro se chama Continuar simulando");
const rodape = quadro.slice(quadro.indexOf("function RodapeDoQuadro"));
ok(/onClick=\{onFechar\}[\s\S]{0,700}?>\s*Cancelar\s*<\/button>/.test(rodape), "no rodapé, quem fecha sem confirmar se chama Cancelar");

// ── 2. Uma saída só, e ela pergunta ──
ok(
  /const tentarFechar = \(\) => \{\s*if \(temEdicaoNaoConfirmada\) setPerguntando\(true\);\s*else props\.onFechar\(\);\s*\};/.test(quadro),
  "com edição, pergunta; sem edição, fecha direto",
);
eq((quadro.match(/onClick=\{props\.onFechar\}/g) ?? []).length, 0, "nenhum botão fecha por fora da pergunta");
eq((quadro.match(/onClick=\{tentarFechar\}/g) ?? []).length, 2, "o Cancelar e o ✕ do cabeçalho passam pela pergunta");
eq((quadro.match(/onFechar=\{tentarFechar\}/g) ?? []).length, 1, "o Cancelar do rodapé passa pela pergunta");
ok(/onCancel=\{\(e\) => \{[\s\S]{0,200}?e\.preventDefault\(\);\s*tentarFechar\(\);/.test(quadro), "o fechar do navegador passa pela pergunta");
// O 2º Esc seguido fecha o <dialog> sem dar chance de impedir (Chrome): a tecla é tratada antes de virar `cancel`.
// E para no quadro: a página usa o Esc para sair da tela cheia.
ok(
  /onKeyDown=\{\(e\) => \{\s*if \(e\.key !== "Escape"\) return;\s*e\.preventDefault\(\);\s*e\.stopPropagation\(\);\s*tentarFechar\(\);/.test(quadro),
  "o Esc é tratado na tecla (vale quantas vezes for apertado) e não chega à tela cheia",
);

// ── 3. Todo campo do quadro conta como edição ──
// Um campo novo que não entre no rascunho sairia sem aviso: a lista sai do próprio arquivo.
const corpo = quadro.slice(quadro.indexOf("export function QuadroSimulacao"), quadro.indexOf("function RodapeDoQuadro"));
const estados = [...corpo.matchAll(/const \[(\w+), set\w+\] = useState/g)].map((m) => m[1]);
const NAO_SAO_CAMPOS = ["auditoria", "ultimaNegociacao", "perguntando"];
const rascunho = /const rascunho = JSON\.stringify\(\[([^\]]*)\]\);/.exec(corpo)?.[1].split(",").map((x) => x.trim()).filter(Boolean) ?? [];
eq([...rascunho].sort(), estados.filter((e) => !NAO_SAO_CAMPOS.includes(e)).sort(), "o rascunho tem todos os campos do quadro, e só eles");
ok(/const \[aoAbrir\] = useState\(rascunho\);\s*const temEdicaoNaoConfirmada = rascunho !== aoAbrir;/.test(corpo), "a edição é a diferença para o que estava ao abrir");

// ── 4. A pergunta ──
ok(/showModal\(\)/.test(pergunta) && /voltar\.current\?\.focus\(\)/.test(pergunta), "o foco começa no Voltar: um Enter sem querer não descarta");
ok(/role="alertdialog"/.test(pergunta) && !/window\.confirm/.test(pergunta + quadro), "é um quadro da casa, e não a janela do navegador");
ok(/const sair = \(\) => \{\s*dialogo\.current\?\.close\(\);\s*onVoltar\(\);/.test(pergunta), "Voltar e Esc devolvem o foco ao campo");
ok(/onClick=\{onDescartar\}/.test(pergunta) && />\s*Descartar\s*<\/button>/.test(pergunta), "só o Descartar joga fora");
ok(
  /\{perguntando && <ConfirmarDescarte onVoltar=\{\(\) => setPerguntando\(false\)\} onDescartar=\{props\.onFechar\} \/>\}/.test(quadro),
  "quem fecha de vez é o Descartar da pergunta",
);
// Dentro do <dialog> do quadro, o Esc da pergunta chegaria também a ele pela árvore do React.
ok(corpo.indexOf("<ConfirmarDescarte") > corpo.lastIndexOf("</dialog>"), "a pergunta fica fora do <dialog> do quadro");

console.log(`sp106: ${conferencias} conferências, ${falhas} falha(s).`);
process.exit(falhas === 0 ? 0 : 1);
