/**
 * sp70: o prazo por filial no pré-pedido
 * (spec docs/superpowers/specs/2026-12-16-simulador-prazo-por-filial-design.md). Lê o código, sem banco:
 *   1. gravação (Task 2): o INSERT na TAB_PRE_PEDIDO_PRAZO, a validação e o plano do cabeçalho (P3);
 *   2. leitura (Task 3): os prazos da lista e da alteração;
 *   3. front (Task 4): as funções puras de lib/prePedido.ts.
 *
 *   node --experimental-strip-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs \
 *     docs/rotinas/simulador-preco/validacao/sp70_prazo_por_filial.mjs
 */
import { readFileSync, existsSync } from "node:fs";
import * as lib from "@/lib/prePedido.ts";
import { chaveDoTermo } from "@/lib/carrinho.ts";

const raiz = new URL("../../../../", import.meta.url);
const ler = (caminho) => (existsSync(new URL(caminho, raiz)) ? readFileSync(new URL(caminho, raiz), "utf8").replace(/\r\n/g, "\n") : "");

let conferencias = 0;
let falhas = 0;
function ok(condicao, descricao, detalhe = "") {
  conferencias++;
  if (!condicao) {
    falhas++;
    console.log(`FALHA  ${descricao}${detalhe ? `\n       ${detalhe}` : ""}`);
  }
}

/** Igualdade por JSON. */
function eq(obtido, esperado, descricao) {
  ok(JSON.stringify(obtido) === JSON.stringify(esperado), descricao, `esperado ${JSON.stringify(esperado)}, veio ${JSON.stringify(obtido)}`);
}

const queries = ler("api-new-kpi/Infrastructure/Persistence/Queries/PrePedidoQueries.cs");
const repo = ler("api-new-kpi/Infrastructure/Persistence/Repositories/PrePedidoRepository.cs");
const servico = ler("api-new-kpi/Application/Features/SimuladorPreco/PrePedidoService.cs");

/** O SQL de uma constante de PrePedidoQueries (raw string """ … """), sem comentários. */
function constante(nome) {
  const m = queries.match(new RegExp(`public const string ${nome} = """([\\s\\S]*?)"""`));
  return m ? m[1].replace(/--[^\n]*/g, "") : null;
}
/** Índice de um trecho no texto, ou Infinity. */
const em = (texto, trecho) => {
  const i = typeof trecho === "string" ? texto.indexOf(trecho) : texto.search(trecho);
  return i < 0 ? Infinity : i;
};
const normal = (s) => (s ?? "").replace(/\s+/g, " ").trim();

// ── 1. Gravação (Task 2) ──
{
  const etapa2 = queries.split("// ── Etapa 3")[0];
  ok(/public const string InserirPrazo = """/.test(etapa2), "InserirPrazo existe antes de \"// ── Etapa 3\"");
  ok(normal(constante("InserirPrazo")) ===
    "INSERT INTO TAB_PRE_PEDIDO_PRAZO (CODPREPEDIDO, CODFILIAL, CODPLPAG) VALUES (:pNum, :pFilial, :pPlPag)",
    "InserirPrazo é exatamente o INSERT das 3 colunas", normal(constante("InserirPrazo")));
  const todos = [...queries.matchAll(/"""([\s\S]*?)"""/g)].map((m) => m[1]).join("\n");
  ok(!/\b(UPDATE|DELETE\s+FROM|MERGE\s+INTO)\s+TAB_PRE_PEDIDO_PRAZO\b/i.test(todos), "nenhum UPDATE, DELETE ou MERGE na TAB_PRE_PEDIDO_PRAZO (P9)");

  const gravar = repo.match(/public async Task<ResultadoDaGravacao\?> GravarAsync[\s\S]*?\n    }\n/)?.[0] ?? "";
  ok(/IReadOnlyList<PrazoPrePedidoNovo> prazos/.test(gravar), "GravarAsync recebe os prazos");
  const iItem = em(gravar, "PrePedidoQueries.InserirItem");
  const iPrazo = em(gravar, "PrePedidoQueries.InserirPrazo");
  const iStp = em(gravar, "PrePedidoQueries.ChamarStp");
  ok(iItem < iPrazo && iPrazo < iStp && iStp !== Infinity, "InserirPrazo vem depois dos itens e antes da STP");
  ok(/PrePedidoQueries\.InserirPrazo[^;]*\)\) != 1\)/.test(gravar), "InserirPrazo confere 1 linha gravada");
  const binds = gravar.slice(iPrazo - 400, iPrazo).match(/\.Add\("(p\w+)"/g)?.slice(-3).map((s) => s.slice(6, -1)) ?? [];
  ok(JSON.stringify(binds) === JSON.stringify(["pNum", "pFilial", "pPlPag"]), "binds do prazo na ordem :pNum, :pFilial, :pPlPag", JSON.stringify(binds));

  const i3 = em(servico, "// 3. filial");
  const i3b = em(servico, "// 3b. prazos");
  const i4 = em(servico, "// 4. repetidos");
  ok(i3 < i3b && i3b < i4 && i4 !== Infinity, "o serviço confere os prazos (// 3b.) entre a filial e os repetidos");
  ok(em(servico, "// 3b. prazos") < em(servico, "_repositorio.GravarAsync"), "a conferência dos prazos vem antes de gravar");
  ok(/Prazos!?\s*\.Select\(\s*\w+\s*=>\s*\w+(\s*with\s*\{\s*CodFilial\s*=\s*\w+\.CodFilial!?\.Trim\(\)\s*\}|\.CodFilial!?\.Trim\(\))/.test(servico),
    "os prazos são aparados (Trim) antes da conferência");
  for (const texto of [
    "Escolha o plano de pagamento.",
    "Escolha o plano de pagamento da filial {",
    "tem mais de um plano de pagamento.",
    "tem plano de pagamento mas não tem itens.",
    "Plano de pagamento com filial inválida.",
  ]) {
    ok(servico.includes(texto), `a mensagem "${texto}"`);
  }
  const plano = servico.match(/private static int PlanoDoCabecalho\([\s\S]*?\n    }\n/)?.[0] ?? "";
  ok(plano !== "" && /int\.TryParse/.test(plano), "PlanoDoCabecalho ordena as filiais com int.TryParse (P3: 7 antes de 27)");
  ok(/new CabecalhoPrePedidoNovo\(\s*pedido\.CodFornec,\s*PlanoDoCabecalho\(/.test(servico), "o CodPlPag do cabeçalho vem de PlanoDoCabecalho");
  const formato = servico.match(/private static string\? ErroDeFormato[\s\S]*?\n    }\n/)?.[0] ?? "";
  ok(formato !== "" && !/pedido\.CodPlPag/.test(formato), "ErroDeFormato não usa mais pedido.CodPlPag");
  ok(/foreach \(var \w+ in [^)]*Distinct\(\)[^)]*\)\s*\{?\s*if \(!await _repositorio\.PlanoExisteAsync\(/.test(servico) ||
     /PlanoExisteAsync\(\w+, cancellationToken\)/.test(servico) && /\.Distinct\(\)/.test(servico),
    "PlanoExisteAsync para cada plano distinto");
}

// ── 2. Leitura (Task 3) ──
{
  const etapa4 = queries.split("// ── Etapa 4").slice(1).join("\n");
  ok(/public const string PrazosDosPrePedidos = """/.test(etapa4), "PrazosDosPrePedidos existe depois de \"// ── Etapa 4\"");
  const sql = constante("PrazosDosPrePedidos") ?? "";
  ok(sql !== "" && !/\b(INSERT|UPDATE|DELETE|MERGE)\b/i.test(sql), "PrazosDosPrePedidos só lê");
  ok(/\{0\}/.test(sql) && /TAB_PRE_PEDIDO_PRAZO/i.test(sql), "PrazosDosPrePedidos lê a TAB_PRE_PEDIDO_PRAZO pelos números ({0})");
  ok(/PCPARCELASC\s+PL/i.test(sql) && /\(\+\)/.test(sql), "a descrição do plano vem da PCPARCELASC com junção externa");
  ok(/ORDER BY\s+P\.CODPREPEDIDO,\s*TO_NUMBER\(P\.CODFILIAL\)/i.test(sql), "em ordem de número e de filial (numérica)");

  const lista = servico.match(/public async Task<Result<PagedResult<LinhaDaListaDto>>> ListaAsync[\s\S]*?\n    }\n/)?.[0] ?? "";
  ok((lista.match(/PrazosAsync\(/g) ?? []).length === 1 && !/foreach[\s\S]*PrazosAsync/.test(lista),
    "a lista chama PrazosAsync uma vez por página, fora de laço");
  const obter = servico.match(/public async Task<Result<PrePedidoCompletoDto>> ObterAsync[\s\S]*?\n    }\n/)?.[0] ?? "";
  ok(/PrazosAsync\(/.test(obter), "ObterAsync lê os prazos do pré-pedido");

  const prazos = repo.match(/public async Task<IReadOnlyList<PrazoDoPrePedido>> PrazosAsync[\s\S]*?\n    }\n/)?.[0] ?? "";
  ok(prazos !== "", "PrePedidoRepository.PrazosAsync existe");
  ok(em(prazos, /Count == 0[\s\S]{0,40}return \[\]/) < em(prazos, "CriarConexaoAsync"), "lista vazia devolve [] sem abrir conexão");
  ok(/:num\{i\}|":num" \+ i|\$":num\{i\}"/.test(prazos), "os números entram por bind (:num0, :num1…), nunca concatenados");
}

// ── 3. Front: lib/prePedido.ts (Task 4) ──
{
  const fn = (nome) => (typeof lib[nome] === "function" ? lib[nome] : null);
  for (const nome of ["filiaisEmOrdem", "avisosDePrazo", "planoInicialDaFilial", "prazosDaLinha"]) {
    ok(fn(nome) !== null, `lib/prePedido exporta ${nome}`);
  }
  const chama = (nome, ...args) => { try { return fn(nome)?.(...args); } catch (e) { return `erro: ${e.message}`; } };

  eq(chama("filiaisEmOrdem", ["27", "7 ", "7", "A"]), ["7", "27", "A"], "filiaisEmOrdem: aparadas, sem repetir, 7 antes de 27, não numérica no fim");

  // pedidoDeGravacao: prazos no lugar de codPlPag
  const itemBase = {
    codProd: 1, codFilial: "7", qtdComprada: 1, netDigitado: false, custoSemSt: 1, percIpi: 0,
    custoCompra: 1, vlStEntrada: 0, vlIpi: 0,
  };
  const prazos = [{ codFilial: "7", codPlPag: 156 }, { codFilial: "27", codPlPag: 91 }];
  const ped = chama("pedidoDeGravacao", "Epoca", [itemBase, { ...itemBase, codFilial: "27" }], 234, prazos, ["", "", ""]) ?? {};
  eq(ped.prazos, prazos, "pedidoDeGravacao manda os prazos por filial");
  ok(typeof ped === "object" && !("codPlPag" in ped), "pedidoDeGravacao não manda mais codPlPag");

  // avisosDePrazo
  const p156 = { codigo: 156, descricao: "28/35/42 DIAS" };
  const p91 = { codigo: 91, descricao: "30" };
  eq(chama("avisosDePrazo", [{ codFilial: "7", prazos: ["28/35/42"] }], () => p156), [], "uma filial que bate: sem aviso");
  eq(chama("avisosDePrazo", [{ codFilial: "7", prazos: ["45 dias"] }], () => p91),
    [lib.avisoDePrazo(["45 dias"], p91)], "uma filial que não bate: o aviso de hoje, igual (P6)");
  eq(chama("avisosDePrazo", [{ codFilial: "7", prazos: ["28/35/42"] }, { codFilial: "27", prazos: ["45 dias"] }],
    (f) => (f === "7" ? p156 : p91)),
    ["Filial 27: o prazo do termo (45 dias) é diferente do plano escolhido (91 - 30)."], "duas filiais: um aviso por filial que não bate (P8)");

  // planoInicialDaFilial
  const planos = [{ codigo: 156, descricao: "28/35/42" }, { codigo: 91, descricao: "30" }, { codigo: 5, descricao: "005" }];
  eq(chama("planoInicialDaFilial", "27", { codPlPag: 156, prazos }, 5, planos), 91, "alteração: o prazo gravado da filial");
  eq(chama("planoInicialDaFilial", "27", { codPlPag: 156, prazos: [] }, 5, planos), 156, "alteração sem linhas de prazo: o do cabeçalho (P5)");
  eq(chama("planoInicialDaFilial", "12", { codPlPag: 156, prazos: [{ codFilial: "7", codPlPag: 156 }] }, 5, planos), 5,
    "filial nova na alteração: o do fornecedor");
  eq(chama("planoInicialDaFilial", "7", { codPlPag: 999, prazos: [{ codFilial: "7", codPlPag: 999 }] }, 5, planos), 5,
    "plano gravado fora da lista: o do fornecedor");
  eq(chama("planoInicialDaFilial", "7", undefined, null, planos), null, "sem nada: nulo");

  // prazosDaLinha
  const linha = { codPlPag: 156, prazo: "28/35/42 dias", prazos: [] };
  eq(chama("prazosDaLinha", linha), { plano: "156", prazo: "28/35/42 dias", titulo: null }, "lista sem linhas de prazo: o cabeçalho, como hoje");
  eq(chama("prazosDaLinha", { ...linha, prazos: [{ codFilial: "7", codPlPag: 156, descricao: "28/35/42 dias" }] }),
    { plano: "156", prazo: "28/35/42 dias", titulo: null }, "lista com uma filial: como hoje");
  eq(chama("prazosDaLinha", { ...linha, prazos: [
    { codFilial: "7", codPlPag: 156, descricao: "28/35/42 dias" }, { codFilial: "27", codPlPag: 91, descricao: "30 dias" }] }),
    { plano: "7: 156 · 27: 91", prazo: "por filial", titulo: "Filial 7: 156 - 28/35/42 dias\nFilial 27: 91 - 30 dias" },
    "lista com duas filiais: um plano por filial");

  // fornecedoresDoCarrinho: as filiais, cada uma com o prazo do seu termo
  const cen = { id: "2026", rotulo: "Reforma – 2026" };
  const i27 = { codProd: 1, codFilial: "27", numRegiao: 1, codFornec: 234, fornecedor: "F", cenario: cen };
  const i7 = { codProd: 2, codFilial: "7", numRegiao: 1, codFornec: 234, fornecedor: "F", cenario: cen };
  const cond = (prazo) => ({ representante: "", prazo, freteEntrega: "", validadeInicio: "", validadeFim: "" });
  const [forn] = lib.fornecedoresDoCarrinho({ versao: 1, itens: [i27, i7],
    condicoes: { [chaveDoTermo(i27)]: cond("45 dias"), [chaveDoTermo(i7)]: cond("28/35/42") } });
  eq(forn?.filiais, [{ codFilial: "7", prazos: ["28/35/42"] }, { codFilial: "27", prazos: ["45 dias"] }],
    "fornecedoresDoCarrinho: as filiais em ordem, cada uma com o prazo do seu termo");
  eq(forn?.prazos, ["45 dias", "28/35/42"], "fornecedoresDoCarrinho: os prazos do fornecedor continuam");
}

console.log(`${conferencias - falhas}/${conferencias} conferências ${falhas ? `— ${falhas} FALHA(S)` : "OK"}`);
process.exit(falhas ? 1 : 0);
