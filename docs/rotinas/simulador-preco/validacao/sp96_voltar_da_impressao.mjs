/**
 * sp96: voltar das telas de impressão (spec docs/superpowers/specs/2026-12-22-simulador-voltar-da-impressao-design.md).
 * O termo, o pré-pedido e a tabela gabarito abrem numa aba nova. O "Voltar" fecha essa aba, mas só se o simulador
 * responder que está aberto em outra; senão, a própria aba vai para a tela de origem. Sem banco e sem rede:
 *
 *   node --experimental-strip-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs \
 *     docs/rotinas/simulador-preco/validacao/sp96_voltar_da_impressao.mjs
 */
import { existsSync, readFileSync } from "node:fs";
import { haOutraAba, responderOutrasAbas } from "@/lib/abaDeOrigem.ts";
import { tituloDosTermos } from "@/lib/termoDeNegociacao.ts";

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

// ── 1. A pergunta entre abas ──
eq(await haOutraAba(80), false, "ninguém responde: não há outra aba");
const parar = responderOutrasAbas();
const inicio = Date.now();
eq(await haOutraAba(2000), true, "o simulador aberto responde");
ok(Date.now() - inicio < 1000, "a resposta chega na hora, sem esperar o prazo todo");
const [a, b] = await Promise.all([haOutraAba(500), haOutraAba(500)]);
eq([a, b], [true, true], "duas telas de impressão perguntando ao mesmo tempo");
parar();
eq(await haOutraAba(80), false, "o simulador fechou: para de responder");
// Duas telas de impressão abertas, e nenhum simulador: a pergunta de uma não vale como resposta para a outra.
eq(await Promise.all([haOutraAba(120), haOutraAba(120)]), [false, false], "pergunta não é resposta");
const canal = globalThis.BroadcastChannel;
delete globalThis.BroadcastChannel;
eq(await haOutraAba(50), false, "navegador sem BroadcastChannel: como se não houvesse outra aba");
responderOutrasAbas()();
globalThis.BroadcastChannel = canal;

// ── 2. O título da aba, que também é o nome do PDF ──
eq(tituloDosTermos([]), "Termos de negociação", "sem termo");
eq(tituloDosTermos([{ fornecedor: { razaoSocial: "RECKITT BENCKISER" }, codFilial: "7" }]), "Termo de negociação - RECKITT BENCKISER - Filial 7", "um termo");
eq(tituloDosTermos([{ fornecedor: { razaoSocial: "A" }, codFilial: "7" }, { fornecedor: { razaoSocial: "B" }, codFilial: "12" }]), "Termos de negociação - 2 termos", "vários termos");
eq(tituloDosTermos([{ fornecedor: { razaoSocial: "[ ]" }, codFilial: "7" }]), "Termo de negociação - Filial 7", "as partes não vieram: sem o [ ] no nome do arquivo");

// ── 3. As ligações nas telas ──
const raiz = new URL("../../../../client-new-kpi/", import.meta.url);
const ler = (c) => (existsSync(new URL(c, raiz)) ? readFileSync(new URL(c, raiz), "utf8").replace(/\r\n/g, "\n") : "");
const barra = ler("components/simulador-preco/BarraDaImpressao.tsx");
const telas = {
  "app/simulador-preco/termo/page.tsx": ["Voltar ao carrinho", "/simulador-preco"],
  "app/simulador-preco/pre-pedidos/imprimir/page.tsx": ["Voltar aos pré-pedidos", "/simulador-preco/pre-pedidos"],
  "app/simulador-preco/gabarito/page.tsx": ["Voltar à simulação", "/simulador-preco"],
};
for (const [arquivo, [rotulo, destino]] of Object.entries(telas)) {
  const pagina = ler(arquivo);
  ok(/<BarraDaImpressao\b/.test(pagina), `${arquivo}: usa a barra comum`);
  ok(pagina.includes(`voltar={{ rotulo: "${rotulo}", href: "${destino}" }}`), `${arquivo}: "${rotulo}" para ${destino}`);
  ok(/tituloDaAba=/.test(pagina), `${arquivo}: título próprio na aba`);
  ok(/window\.setTimeout\(\(\) => window\.print\(\), 300\)/.test(pagina), `${arquivo}: a impressão continua abrindo sozinha`);
}
ok(/className="nao-imprime /.test(barra), "a barra não sai no papel");
ok(/<ControlesDeExibicao \/>/.test(barra), "a barra tem os controles de exibição");
ok(/new MutationObserver\(aplicar\)/.test(barra) && /vigia\.disconnect\(\)/.test(barra), "o título é reaplicado: o Next escreve o dele depois");
ok(/haOutraAba\(\)[\s\S]*window\.close\(\)[\s\S]*router\.push\(/.test(barra), "pergunta antes de fechar, e tem o caminho de quem não fechou");
for (const c of ["app/simulador-preco/page.tsx", "app/simulador-preco/pre-pedidos/page.tsx"])
  ok(/useEffect\(responderOutrasAbas, \[\]\)/.test(ler(c)), `${c}: responde às telas de impressão`);
ok(!/localStorage|sessionStorage/.test(barra + ler("lib/abaDeOrigem.ts")), "nada guardado no navegador");

console.log(falhas === 0 ? `sp96: ${conferencias} conferências, todas passaram.` : `sp96: ${falhas} de ${conferencias} falharam.`);
process.exit(falhas === 0 ? 0 : 1);
