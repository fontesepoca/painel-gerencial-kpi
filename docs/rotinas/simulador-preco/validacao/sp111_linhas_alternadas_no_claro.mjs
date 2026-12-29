/**
 * sp111 — No tema claro, a linha escura da grade usa o tom do DRE (Gabriel, 29/12/2026: "utilize a mesma paleta do
 * DRE"): branco e o cinza-azulado das linhas de total de lá (`--surface-2`). O tema escuro e o DRE não mudam. Sem banco.
 *
 *   node --experimental-strip-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/simulador-preco/validacao/sp111_linhas_alternadas_no_claro.mjs
 */
import { readFileSync } from "node:fs";

let conferencias = 0;
let falhas = 0;
function ok(condicao, descricao) {
  conferencias++;
  if (!condicao) {
    falhas++;
    console.log(`FALHA  ${descricao}`);
  }
}

const css = readFileSync("client-new-kpi/app/globals.css", "utf8").replace(/\r\n/g, "\n").replace(/\/\*[\s\S]*?\*\//g, "");
const dre = readFileSync("client-new-kpi/components/dre-gerencial/TabelaDre.tsx", "utf8");
/** O conteúdo da regra com exatamente este seletor. */
const regra = (seletor) => {
  const i = css.indexOf(`\n${seletor} {`);
  return i < 0 ? "" : css.slice(css.indexOf("{", i) + 1, css.indexOf("}", i));
};
const token = (bloco, nome) => new RegExp(`${nome}:\\s*([^;]+);`).exec(bloco)?.[1];

// ── 1. O mesmo tom do DRE ──
ok(/linha-totalizadora bg-\[var\(--surface-2\)\]/.test(dre), "no DRE, a linha de total é --surface-2");
ok(token(regra('html[data-tema="claro"] .tabela-simulador'), "--zebra") === "var(--surface-2)", "no claro, a linha escura da grade é o mesmo --surface-2, nas duas leituras");
ok(!css.includes('html[data-tema="claro"][data-leitura="padrao"] .tabela-simulador {\n  --zebra'), "sem uma regra só da leitura padrão, que ganharia dela");
ok(css.indexOf('\nhtml[data-tema="claro"] .tabela-simulador {') > css.indexOf('\nhtml[data-leitura="padrao"] .tabela-simulador {\n  --zebra'), "e vem depois da regra da leitura padrão (mesmo peso: a última ganha)");

// ── 2. A linha Total: a cor das colunas coloridas por cima do mesmo fundo, e não do branco ──
const total = regra('html[data-tema="claro"] .tabela-simulador tbody tr.linha-de-total');
ok(token(total, "background-color") === "var(--surface-2)", "no claro, a linha Total tem o fundo na linha inteira, também sob Compra, Entrada, Custo, Saída e Preço");

// ── 3. O que não muda ──
ok(token(regra('html[data-leitura="padrao"] .tabela-simulador'), "--zebra") === "rgb(255 255 255 / 0.022)", "o tema escuro da grade continua como era");
ok(token(regra('html[data-tema="claro"][data-leitura="ampliada"]'), "--zebra") === "rgb(15 23 42 / 0.03)", "a linha alternada do DRE continua como era");

// ── 4. Os textos continuam lendo sobre a linha escura (o mínimo é 4,5) ──
const claro = regra('html[data-tema="claro"]');
const luz = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contraste = (a, b) => {
  const [x, y] = [luz(a), luz(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
for (const nome of ["--text-primary", "--text-secondary", "--primary", "--positive", "--negative", "--warning"]) {
  const c = contraste(token(claro, nome), token(claro, "--surface-2"));
  ok(c >= 4.5, `${nome} sobre a linha escura: ${c.toFixed(2)}`);
}

console.log(`sp111: ${conferencias} conferências, ${falhas} falha(s).`);
process.exit(falhas === 0 ? 0 : 1);
