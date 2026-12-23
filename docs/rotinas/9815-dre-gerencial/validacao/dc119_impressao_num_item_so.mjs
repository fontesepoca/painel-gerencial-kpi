// dc119: um item só para imprimir e salvar em PDF, e o detalhamento que não fica na máquina
// (Gabriel e Dev, 23/12/2026). Não consulta o banco nem a API: o Local Storage aqui é de mentira.
//
// Rodar da raiz do repositório:
//   node --experimental-strip-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/9815-dre-gerencial/validacao/dc119_impressao_num_item_so.mjs
import { readFileSync } from "node:fs";

let falhas = 0;
let total = 0;
const conferir = (nome, ok) => {
  total++;
  if (!ok) falhas++;
  console.log(`${ok ? "ok   " : "FALHA"} ${nome}`);
};

// Um Local Storage de mentira que se comporta como o do navegador: as chaves são propriedades
// próprias, porque `guardar` as lista com `Object.keys`.
const criarArmazenamento = () =>
  Object.defineProperties(
    {},
    {
      getItem: { value(k) { return Object.hasOwn(this, k) ? this[k] : null; } },
      setItem: { value(k, v) { this[k] = String(v); } },
      removeItem: { value(k) { delete this[k]; } },
    },
  );
globalThis.localStorage = criarArmazenamento();

// Cada `import` com um sufixo é uma aba: o módulo nasce de novo, sem a memória da outra.
const modulo = "../../../../client-new-kpi/lib/detalheAberto.ts";
const abrirAba = (nome) => import(`${modulo}?aba=${nome}`);
const guardados = () => Object.keys(localStorage).filter((k) => k.startsWith("epoca:detalhe:"));

const detalhe = {
  titulo: "FORNECEDOR DE TESTE",
  periodo: { dataInicio: "2026-12-01", dataFim: "2026-12-23" },
  linha: { descricao: "TESTE", valor: -10 },
  dados: { base: { id: "Epoca", rotulo: "Época" }, tipo: "lancamentos" },
};

console.log("A. O detalhamento sai do Local Storage assim que a aba nova o lê");
localStorage.setItem("epoca:tema", "claro");
const origem = await abrirAba("origem");
const id = origem.guardar(detalhe);
conferir("a aba de origem guarda, para a outra aba conseguir ler", guardados().length === 1);

const nova = await abrirAba("nova");
const lido = nova.recuperar(id);
conferir("a aba nova recebe o detalhamento inteiro", JSON.stringify(lido) === JSON.stringify(detalhe));
conferir("depois de lido, nada fica no Local Storage", guardados().length === 0);
conferir("ler de novo na mesma aba devolve o MESMO objeto (imprimir de novo, filtrar, Excel)", nova.recuperar(id) === lido);
conferir("a preferência de tema não é apagada", localStorage.getItem("epoca:tema") === "claro");

const recarregada = await abrirAba("f5");
conferir("recarregar a aba (F5) não traz o detalhamento de volta", recarregada.recuperar(id) === null);

console.log("B. Os casos de borda");
const id2 = origem.guardar(detalhe);
const curiosa = await abrirAba("outro-endereco");
conferir("um endereço que não existe devolve null", curiosa.recuperar("nao-existe") === null);
conferir("e não apaga o detalhamento de outra aba, que ainda vai ler", guardados().length === 1);
conferir("que lê normalmente", (await abrirAba("nova2")).recuperar(id2)?.titulo === detalhe.titulo);

localStorage.setItem("epoca:detalhe:quebrado", "{isto não é JSON");
conferir("texto corrompido devolve null", (await abrirAba("quebrada")).recuperar("quebrado") === null);
conferir("e também sai da máquina", guardados().length === 0);

localStorage.setItem("epoca:detalhe:antigo", JSON.stringify(detalhe));
origem.guardar(detalhe);
conferir("guardar outro apaga o que sobrou de antes", guardados().length === 1 && !("epoca:detalhe:antigo" in localStorage));

console.log("C. O menu Exportar");
const menu = readFileSync("client-new-kpi/components/dre-gerencial/MenuExportar.tsx", "utf8").replaceAll("\r\n", "\n");
const itens = [...menu.matchAll(/<ItemDoMenu\n[\s\S]*?rotulo="([^"]+)"/g)].map((m) => m[1]);
conferir(`dois itens: impressão e Excel (achei: ${itens.join(" | ")})`, itens.length === 2);
conferir('o primeiro é "Imprimir / salvar PDF"', itens[0] === "Imprimir / salvar PDF");
conferir('o segundo continua sendo "Exportar Excel"', itens[1] === "Exportar Excel");
conferir("o texto de apoio diz as duas escolhas do diálogo", menu.includes("scolha a impressora ou Salvar como PDF"));

console.log("D. A tela de quem recarrega");
const pagina = readFileSync("client-new-kpi/app/dre-gerencial/detalhe/[id]/page.tsx", "utf8").replace(/\s+/g, " ");
conferir("diz que o detalhamento é apagado do navegador ao abrir", pagina.includes("é apagado do navegador assim que abre"));

console.log(`\n${total - falhas}/${total}`);
process.exitCode = falhas === 0 ? 0 : 1;
