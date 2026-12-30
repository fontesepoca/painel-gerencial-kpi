/**
 * sp73: imprimir o pré-pedido pela consulta
 * (spec docs/superpowers/specs/2026-12-17-simulador-imprimir-pre-pedido-design.md). Sem banco:
 *   1. a rota de leitura da API (guarda de código);
 *   2. o agrupamento e as somas da folha, com os números da foto da 9815 do 44272;
 *   3. a página da folha (guarda de código);
 *   4. o botão "Imprimir ▾" na consulta e a divergência (guarda de código);
 *   6. a bonificação e a verba, que vêm do termo gravado (Gabriel, 30/12/2026: saíam 0,00).
 *
 *   node --experimental-strip-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs \
 *     docs/rotinas/simulador-preco/validacao/sp73_impressao_do_pre_pedido.mjs
 */
import { readFileSync, existsSync } from "node:fs";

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
function eq(obtido, esperado, descricao) {
  ok(JSON.stringify(obtido) === JSON.stringify(esperado), descricao, `esperado ${JSON.stringify(esperado)}, veio ${JSON.stringify(obtido)}`);
}
const normal = (s) => (s ?? "").replace(/\s+/g, " ").trim();

// ── 1. A rota de leitura (Task 1) ─────────────────────────────────────────────
{
  const queries = ler("api-new-kpi/Infrastructure/Persistence/Queries/PrePedidoQueries.cs");
  const servico = ler("api-new-kpi/Application/Features/SimuladorPreco/PrePedidoService.cs");
  const controller = ler("api-new-kpi/Controllers/SimuladorPrecoController.cs");
  const dtos = ler("api-new-kpi/Application/Features/SimuladorPreco/Dtos/PrePedidoDtos.cs");
  const repo = ler("api-new-kpi/Infrastructure/Persistence/Repositories/PrePedidoRepository.cs");

  const constante = (nome) => queries.match(new RegExp(`public const string ${nome} = """([\\s\\S]*?)"""`))?.[1]?.replace(/--[^\n]*/g, "") ?? null;
  const cab = constante("ImpressaoCabecalho");
  const itens = constante("ImpressaoItens");
  const contatos = constante("ImpressaoContatos");
  ok(cab !== null && itens !== null && contatos !== null, "as três consultas da impressão existem");
  const sql = `${cab ?? ""}\n${itens ?? ""}\n${contatos ?? ""}`;
  for (const coluna of ["PESOBRUTO", "VOLUME", "BNFDIN", "BNFMERC", "CNPJ", "RAZAO", "NOMEREMETENTE", "EMAILREMETENTE", "EMAIL", "FANTASIA"]) {
    ok(new RegExp(`\\b${coluna}\\b`, "i").test(sql), `a coluna ${coluna} do tracer está nas consultas`);
  }
  ok(/ORDER BY\s+forn\.fornecedor\s*,\s*TO_NUMBER\(\s*it\.codfilial\s*\)\s*,\s*pr\.descricao/i.test(itens ?? ""),
    "itens: ORDER BY fornecedor, filial numérica, descrição (o do tracer)", normal(itens).slice(-120));
  // Review Focus 2: cadastro faltando não some com a linha nem com a folha.
  ok(/it\.codprod\s*=\s*pr\.codprod\s*\(\+\)/i.test(itens ?? ""), "itens: PCPRODUT com (+)");
  ok(/pr\.codfornec\s*=\s*forn\.codfornec\s*\(\+\)/i.test(itens ?? ""), "itens: PCFORNEC com (+)");
  ok(/it\.codfilial\s*=\s*fil\.codfil\s*\(\+\)/i.test(itens ?? ""), "itens: FILIAIS com (+)");
  ok(/forn\.codcomprador\s*=\s*com\.matricula\s*\(\+\)/i.test(cab ?? ""), "cabeçalho: comprador (PCEMPR) com (+)");
  ok(/cab\.codplpag\s*=\s*pl\.codparcela\s*\(\+\)/i.test(cab ?? ""), "cabeçalho: plano (PCPARCELASC) com (+)");
  ok(/cab\.codfornec\s*=\s*forn\.codfornec\s*\(\+\)/i.test(cab ?? ""), "cabeçalho: fornecedor com (+)");
  ok(/:pNum\b/.test(cab ?? "") && /:pNum\b/.test(itens ?? "") && /:pNum\b/.test(contatos ?? ""), "as três filtram pelo bind :pNum");
  ok(/ORDER BY\s+TO_NUMBER\(\s*fil\.codigo\s*\)/i.test(contatos ?? ""), "contatos em ordem numérica de filial");
  ok(!/\b(INSERT|UPDATE|DELETE|MERGE|CREATE|ALTER|DROP|TRUNCATE)\b/i.test(sql), "só leitura: nenhum INSERT/UPDATE/DELETE/MERGE/DDL");

  ok(/\[HttpGet\("pre-pedidos\/\{numero:long\}\/impressao"\)\]/.test(controller), "a rota GET pre-pedidos/{numero}/impressao existe");
  const acao = controller.match(/\[HttpGet\("pre-pedidos\/\{numero:long\}\/impressao"\)\][\s\S]*?\n    }\n/)?.[0] ?? "";
  ok(/PodeAbrir\(\)/.test(acao) && /Status403Forbidden/.test(acao), "a rota confere a rotina (403)");
  ok(/NotFound\(/.test(acao) && /ClaimFilial/.test(acao), "a rota passa as filiais do token e devolve 404 na falha");

  const metodo = servico.match(/public async Task<Result<ImpressaoDoPrePedidoDto>> ImpressaoAsync[\s\S]*?\n    }\n/)?.[0] ?? "";
  ok(metodo !== "", "PrePedidoService.ImpressaoAsync existe");
  ok(/numero <= 0 \|\| !await _repositorio\.VisivelAsync\(/.test(metodo), "número inválido ou fora das filiais: não encontrado (Review Focus 3)");
  ok(metodo.indexOf("VisivelAsync") < metodo.indexOf("ImpressaoAsync(numero"), "confere a visibilidade ANTES de ler a impressão");
  ok(/NaoEncontrado\(/.test(metodo), "devolve NaoEncontrado");
  ok(/PrazosAsync\(\[numero\]/.test(metodo) && /PrazosLidos\(/.test(metodo), "os prazos vêm da TAB_PRE_PEDIDO_PRAZO, como na lista");

  ok(/public sealed record ImpressaoDoPrePedidoDto\(\s*long CodPrePedido,\s*string Posicao,\s*DateTime\? DtLanc,\s*string Comprador,\s*string FornecedorDoCabecalho,\s*string Prazo,\s*IReadOnlyList<string> Obs,\s*IReadOnlyList<PrazoDaFilialLidoDto> Prazos,\s*IReadOnlyList<ItemDaImpressaoDto> Itens,\s*IReadOnlyList<ContatoDaFilialDto> Contatos\)/.test(dtos),
    "ImpressaoDoPrePedidoDto com os 10 campos, na ordem do plano");
  ok(/public sealed record ItemDaImpressaoDto\(/.test(dtos) && /public sealed record ContatoDaFilialDto\(/.test(dtos), "os DTOs de item e contato existem");
  ok(/public async Task<DadosDaImpressao\?> ImpressaoAsync\(long numero/.test(repo), "o repositório tem ImpressaoAsync");
  ok(/ImpressaoAsync[\s\S]*?TempoLimiteSegundos/.test(repo), "o repositório usa o tempo limite da casa");
}

// ── 2. O agrupamento e as somas da folha (Task 2), com a foto da 9815 do 44272 ──
{
  const lib = await import("@/lib/impressaoDoPrePedido.ts").catch((e) => ({ erro: e }));
  ok(!lib.erro, "lib/impressaoDoPrePedido.ts existe", String(lib.erro ?? ""));
  if (!lib.erro) {
    const { folhaDoPrePedido, preco6, valor2, qtd } = lib;
    const item = (nroItem, codFilial, codProd, descricao, prNet, prCompra, peso, volume, extra = {}) => ({
      nroItem, codProd, descricao, codFilial, razaoFilial: `EPOCA ${codFilial}`, cnpjFilial: "084504570001", codFornec: 1,
      fornecedor: "COLGATE-PALMOLIVE COMERCIAL LTDA", qtPedida: 100, prNet, prCompra, pesoBruto: peso, volume,
      bnfDin: 0, bnfMerc: 0, prFinal: prCompra, ...extra,
    });
    const base = {
      codPrePedido: 44272, posicao: "L", dtLanc: "2026-12-16T10:00:00", comprador: "183 - PEDRO VB",
      fornecedorDoCabecalho: "1-COLGATE-PALMOLIVE COMERCIAL LTDA", prazo: "028 dias", obs: ["TEST 16/12"], prazos: [],
      itens: [
        // Na ordem do SQL do tracer (fornecedor, filial numérica, descrição), como a rota devolve.
        // Os preços são os gravados (sp72 bloco 2, 17/12/2026): o 65118 da 7 é 7,219839.
        // Os pesos são crus: a foto mostra 19,92 + 5,92 + 10,21 e o total 36,04 (e não 36,05), prova de que
        // a 9815 soma sem arredondar. 19,918 + 5,918 + 10,2051 = 36,0411; nas duas filiais, 72,0822.
        item(1, "7", 65118, "CD COLGATE ANTI-CARIES 1X180GR", 7.219839, 7.219839, 19.918, 0.04),
        item(2, "7", 65121, "CD COLGATE ANTI-CARIES 1X50GR", 2.567834, 2.567834, 5.918, 0.01),
        item(3, "7", 65122, "CD COLGATE ANTI-CARIES 1X90GR", 3.928614, 3.928614, 10.2051, 0.02),
        item(4, "12", 65118, "CD COLGATE ANTI-CARIES 1X180GR", 5.781406, 7.2198, 19.918, 0.04),
        item(5, "12", 65121, "CD COLGATE ANTI-CARIES 1X50GR", 1.945695, 2.429777, 5.918, 0.01),
        item(6, "12", 65122, "CD COLGATE ANTI-CARIES 1X90GR", 3.327364, 4.1552, 10.2051, 0.02),
      ],
      contatos: [],
    };
    const f = folhaDoPrePedido(base);
    eq(f.fornecedores.length, 1, "um fornecedor, um bloco");
    const [f7, f12] = f.fornecedores[0].filiais;
    eq([f7.codFilial, f12.codFilial], ["7", "12"], "filiais em ordem numérica");
    eq(f7.itens.map((i) => i.nroItem), [1, 2, 3], "filial 7: 1X180GR, 1X50GR, 1X90GR (a ordem da foto)");
    eq(f12.itens.map((i) => i.nroItem), [4, 5, 6], "filial 12 na mesma ordem");
    eq(valor2(f7.itens[0].vlTotal), "721,98", "Vl.Total do 65118 na 7");
    eq(valor2(f12.itens[2].vlTotal), "415,52", "Vl.Total do 65122 na 12");
    eq(f7.itens.map((i) => valor2(i.pesoBruto)), ["19,92", "5,92", "10,21"], "o peso de cada linha, como na foto");
    // 721,98 + 256,78 + 392,86 = 1.371,62 arredondado linha a linha; a foto e a folha dão 1.371,63.
    eq([valor2(f7.totais.vlTotal), valor2(f7.totais.peso), valor2(f7.totais.volume), valor2(f7.totais.subTotal)],
      ["1.371,63", "36,04", "0,07", "1.371,63"], "TOTAL DA FIL: 7");
    eq([valor2(f12.totais.vlTotal), valor2(f12.totais.subTotal)], ["1.380,48", "1.380,48"], "TOTAL DA FIL: 12");
    eq([valor2(f.totalFinal.vlTotal), valor2(f.totalFinal.peso), valor2(f.totalFinal.volume), valor2(f.totalFinal.subTotal)],
      ["2.752,11", "72,08", "0,14", "2.752,11"], "TOTAL FINAL");
    eq(valor2(f.total), "2.752,11", "TOTAL R$ do cabeçalho");
    eq([f.totalFinal.bonifUn, f.totalFinal.bonifValor, f.totalFinal.bonifPct, f.totalFinal.verbaValor], [null, null, null, null],
      "sem termo gravado, bonificação e verba não têm número (saem —, e não 0,00)");
    eq([f7.razao, f7.cnpj], ["EPOCA 7", "084504570001"], "a barra FIL: tem razão social e CNPJ");

    // As filiais na ordem numérica do SQL (7, 12, 27) viram um bloco cada, nessa ordem.
    const varias = folhaDoPrePedido({ ...base, itens: [item(1, "7", 1, "A", 1, 1, 0, 0), item(2, "12", 1, "A", 1, 1, 0, 0), item(3, "27", 1, "A", 1, 1, 0, 0)] });
    eq(varias.fornecedores[0].filiais.map((b) => b.codFilial), ["7", "12", "27"], "filiais 7, 12, 27, um bloco cada, na ordem do SQL");

    // Review Focus 1: dois fornecedores, dois blocos, na ordem de nome que o SQL entrega.
    const dois = folhaDoPrePedido({ ...base, itens: [
      item(2, "7", 11, "Y", 1, 1, 0, 0, { codFornec: 1, fornecedor: "ALFA" }),
      item(1, "7", 10, "X", 1, 1, 0, 0, { codFornec: 9, fornecedor: "ZETA" }),
    ] });
    eq(dois.fornecedores.map((b) => b.fornecedor), ["ALFA", "ZETA"], "dois fornecedores: ALFA antes de ZETA");

    // Review Focus 4: só a posição C é cancelado.
    eq(["C", "L", "E", "B"].map((p) => folhaDoPrePedido({ ...base, posicao: p }).cancelado), [true, false, false, false], "só C é cancelado");

    // Review Focus 5: soma crua, arredondada no fim.
    const tercos = folhaDoPrePedido({ ...base, itens: [1, 2, 3].map((n) => item(n, "7", n, String(n), 0.333333, 0.333333, 0, 0, { qtPedida: 1 })) });
    eq(valor2(tercos.totalFinal.subTotal), "1,00", "três 0,333333 somam 1,00, e não 0,99");

    // Prazo da barra FIL: só com planos diferentes.
    eq(f.fornecedores[0].filiais.map((b) => b.prazo), [null, null], "sem linhas de prazo: nenhuma barra mostra prazo");
    const iguais = folhaDoPrePedido({ ...base, prazos: [
      { codFilial: "7", codPlPag: 156, descricao: "028 dias" }, { codFilial: "12", codPlPag: 156, descricao: "028 dias" }] });
    eq(iguais.fornecedores[0].filiais.map((b) => b.prazo), [null, null], "o mesmo plano nas duas: nenhuma barra mostra prazo");
    const difer = folhaDoPrePedido({ ...base, prazos: [
      { codFilial: "7", codPlPag: 156, descricao: "028 dias" }, { codFilial: "12", codPlPag: 91, descricao: "028/035 dias" }] });
    eq(difer.fornecedores[0].filiais.map((b) => b.prazo), ["028 dias", "028/035 dias"], "planos diferentes: cada barra com o seu");
    const semLinha = folhaDoPrePedido({ ...base, itens: [...base.itens, item(7, "27", 1, "A", 1, 1, 0, 0)], prazos: [
      { codFilial: "7", codPlPag: 156, descricao: "028 dias" }, { codFilial: "12", codPlPag: 91, descricao: "028/035 dias" }] });
    eq(semLinha.fornecedores[0].filiais.map((b) => b.prazo), ["028 dias", "028/035 dias", "028 dias"], "filial sem linha de prazo: o do cabeçalho (P5)");

    eq([preco6(7.219839), preco6(7.2198), valor2(1371.63), qtd(100)], ["7,219839", "7,219800", "1.371,63", "100"], "os formatos");
  }
}

// ── 3. A página da folha (Task 3) ─────────────────────────────────────────────
{
  const pagina = ler("client-new-kpi/app/simulador-preco/pre-pedidos/imprimir/page.tsx");
  const hook = ler("client-new-kpi/hooks/useImpressaoDoPrePedido.ts");
  const folha = ler("client-new-kpi/components/simulador-preco/FolhaDoPrePedido.tsx");
  const css = ler("client-new-kpi/app/globals.css");
  ok(pagina !== "" && hook !== "" && folha !== "", "a página, o hook e a folha existem");
  ok(/<Suspense/.test(pagina) && /useSearchParams\(\)/.test(pagina), "a página lê ?numero= dentro de <Suspense>");
  ok(/<BarraDaImpressao/.test(pagina) && /<ControlesDeExibicao \/>/.test(ler("client-new-kpi/components/simulador-preco/BarraDaImpressao.tsx")), "a página tem <ControlesDeExibicao />, pela barra comum");
  ok(/@page \{ size: 297mm 210mm/.test(pagina), "A4 deitada no @page");
  ok((pagina.match(/window\.print\(\)/g) ?? []).length >= 1 && /jaImprimiu = useRef\(false\)/.test(pagina), "imprime sozinha uma vez, guardada por useRef");
  ok(!/localStorage|sessionStorage|indexedDB/.test(pagina + hook + folha), "nada guardado no navegador");
  ok(/\/pre-pedidos\/\$\{[^}]+\}\/impressao/.test(hook) && /baseId/.test(hook.match(/queryKey:[^\n]*/)?.[0] ?? ""), "o hook pede /impressao, com a base na chave");
  for (const rotulo of ["Pré-Pedido", "Nro:", "Fornecedor:", "Comprador:", "Prazo", "TOTAL", "Fornec:", "FIL:", "CNPJ:", "COMPRA", "BONIFICAÇÃO", "VERBA", "FINAL",
    "QDE", "Pr.NET", "Pr.Unit", "Vl.Total", "Peso(kg)", "Volume", "Un.", "R$", "%", "% e R$/un", "Preço", "SubTotal", "TOTAL DA FIL:", "TOTAL FINAL",
    "**Observações:", "Gentileza solicitar agendamento no departamento de RM", "Contato", "Email Agendamento", "Email XML", "CANCELADO"]) {
    ok(folha.includes(rotulo), `a folha tem o rótulo da 9815 "${rotulo}"`);
  }
  ok(/folhaDoPrePedido\(/.test(folha), "a folha usa folhaDoPrePedido (as somas testadas na seção 2)");
  const imprimir = css.match(/@media print \{[\s\S]*?body:has\(\.pagina-folha-pp\)[\s\S]*?\}/)?.[0] ?? "";
  ok(/background: #fff/.test(imprimir), "no papel, a folha é sempre branca (body:has(.pagina-folha-pp))");
}

// ── 4. O botão "Imprimir ▾" na consulta e a divergência (Task 4) ──────────────
{
  const menu = ler("client-new-kpi/components/simulador-preco/MenuImprimirPrePedido.tsx");
  const consulta = ler("client-new-kpi/app/simulador-preco/pre-pedidos/page.tsx");
  const divergencias = ler("docs/rotinas/simulador-preco/DIVERGENCIAS.md");
  ok(/export function MenuImprimirPrePedido\(\{ numero \}: \{ numero: number \}\)/.test(menu), "MenuImprimirPrePedido({ numero }) existe");
  for (const rotulo of ["Imprimir", "Pré-pedido", "Termo de negociação"]) ok(menu.includes(rotulo), `o menu tem "${rotulo}"`);
  ok(/\/simulador-preco\/pre-pedidos\/imprimir\?numero=/.test(menu) && /"_blank"/.test(menu) && /noopener/.test(menu),
    "Pré-pedido abre a folha numa aba nova, com noopener");
  const termo = menu.match(/<button[^>]*?>(?:(?!<\/button>)[\s\S])*?Termo de negociação[\s\S]*?<\/button>/)?.[0] ?? "";
  // Desde 30/12/2026 o termo gravado imprime daqui (spec 2026-12-29); sem ele, desligado com o motivo da API.
  ok(/disabled=\{semTermo !== null\}/.test(termo) && /title=\{semTermo \?\? undefined\}/.test(termo), "sem termo gravado, o item fica desligado, com o motivo no title");
  ok(/pre-pedidos\/termo\?numero=/.test(termo) && /"_blank", "noopener"/.test(termo), "com ele, abre os termos numa aba nova");
  ok(/useTermoDoPrePedido\(usuario\?\.base\.id \?\? null, aberto \? numero : null\)/.test(menu), "a API só é perguntada com o menu aberto");
  ok(/role="menu"/.test(menu) && /"Escape"/.test(menu) && /mousedown/.test(menu), "menu com role, fecha com Esc e com clique fora");
  const cabecalho = consulta.match(/<header[^>]*>\s*<h2 className="font-semibold">Itens do \{linha\.codPrePedido\}<\/h2>[\s\S]*?<\/header>/)?.[0] ?? "";
  const iMenu = cabecalho.indexOf("<MenuImprimirPrePedido");
  ok(iMenu >= 0 && iMenu < cabecalho.indexOf("Alterar"), "o menu fica no cabeçalho dos itens, antes do Alterar");
  ok(/<MenuImprimirPrePedido numero=\{linha\.codPrePedido\} \/>/.test(cabecalho), "o menu recebe o número do pré-pedido selecionado");
  ok(/## 18\. Prazo por filial na impressão do pré-pedido/.test(divergencias), "DIVERGENCIAS.md tem a entrada 18");
}

// ── 5. Revisão final (17/12/2026) ─────────────────────────────────────────────
{
  // Important 1: o menu não pode ser cortado pelo cartão dos itens (com 1 item sobram ~60px).
  const consulta = ler("client-new-kpi/app/simulador-preco/pre-pedidos/page.tsx");
  const menu = ler("client-new-kpi/components/simulador-preco/MenuImprimirPrePedido.tsx");
  const cartao = consulta.match(/<section aria-label=\{`Itens do [^>]*>/)?.[0] ?? "";
  ok(cartao !== "" && !/overflow-hidden/.test(cartao), "o cartão dos itens não corta o que sai dele (sem overflow-hidden)", cartao);
  ok(/role="menu"[\s\S]{0,40}className="absolute bottom-full/.test(menu), "o menu abre para cima, sobre a lista, onde sempre há espaço");

  // Important 2 (Minors 1 e 2 reclassificados): a ordem é a do SQL do tracer (NULLs no fim, ordem do
  // Oracle), e a folha não reordena: só agrupa na ordem em que as linhas chegam.
  const { folhaDoPrePedido } = await import("@/lib/impressaoDoPrePedido.ts");
  const it = (nroItem, codFilial, descricao, codFornec, fornecedor) => ({
    nroItem, codProd: nroItem, descricao, codFilial, razaoFilial: null, cnpjFilial: null, codFornec, fornecedor,
    qtPedida: 1, prNet: 1, prCompra: 1, pesoBruto: 0, volume: 0, bnfDin: 0, bnfMerc: 0, prFinal: 1,
  });
  const base = { codPrePedido: 1, posicao: "L", dtLanc: null, comprador: "", fornecedorDoCabecalho: "<VARIOS>", prazo: "", obs: [], prazos: [], contatos: [] };
  // Como o Oracle devolve: "P&G" antes de "P-G" (binário), "ÁGUA" depois de "ZETA", fornecedor nulo por último.
  const doSql = [it(1, "7", "X", 3, "P&G"), it(2, "7", "X", 4, "P-G"), it(3, "7", "ZETA", 5, "Q"), it(4, "7", "ÁGUA", 5, "Q"), it(5, "7", null, null, null)];
  const f = folhaDoPrePedido({ ...base, itens: doSql });
  eq(f.fornecedores.map((b) => b.fornecedor), ["P&G", "P-G", "Q", ""], "os blocos seguem a ordem do SQL, com o fornecedor nulo no fim");
  eq(f.fornecedores[2].filiais[0].itens.map((i) => i.nroItem), [3, 4], "dentro da filial, a ordem do SQL (ZETA antes de ÁGUA, como o Oracle)");

  // Important 3 (Minor 5 reclassificado): o rodapé fora da faixa que a impressora não imprime.
  const pagina = ler("client-new-kpi/app/simulador-preco/pre-pedidos/imprimir/page.tsx");
  ok(/size: 297mm 210mm; margin: 10mm 12mm 16mm;/.test(pagina), "margem 10/12/16mm: a página x / y não cai na borda do papel");
}

// ── 6. A bonificação e a verba, do termo gravado (Gabriel, 30/12/2026: "Bonificação e verba") ──
// A folha lia BNFDIN/BNFMERC, que a web grava 0 (D4): o 44274, com 72 bonificadas e verba de 5% + R$ 0,05, saía 0,00.
{
  const { folhaDoPrePedido, bonificacaoDaLinha } = await import("@/lib/impressaoDoPrePedido.ts");
  const N = "\u00a0";
  const linha = (nroItem, codFilial, codProd, qtPedida, prCompra, extra = {}) => ({
    nroItem, codProd, descricao: String(codProd), codFilial, razaoFilial: null, cnpjFilial: null, codFornec: 1, fornecedor: "COLGATE",
    qtPedida, prNet: prCompra, prCompra, pesoBruto: 0, volume: 0, bnfDin: 0, bnfMerc: 0, prFinal: prCompra, ...extra,
  });
  const base = { codPrePedido: 44274, posicao: "L", dtLanc: null, comprador: "", fornecedorDoCabecalho: "", prazo: "", obs: [], prazos: [], contatos: [] };
  const negociado = (codProd, qtdComprada, qtdBonificada, custoCompra, verba = {}) => ({
    codProd, descricao: null, regimeSimples: false, qtdComprada, qtdBonificada, bonifGeraCredito: false, custoCompra, custoSemSt: custoCompra,
    vlStEntrada: 0, percFreteFob: 0, verbaPct: 0, baseVerba: null, verbaFixa: 0, verbaUnit: 0, ncm: null, cst: null, cClassTrib: null, situacaoRfb: null,
    percIpi: 0, vlIpi: 0, percIcmsEnt: 0, percBaseRedEnt: 0, vlSt: 0, perPis: 0, perCofins: 0, percIva: 0, percAliqInt: 0, percAliqExt: 0,
    efetivaCbs: 0, efetivaIbsUf: 0, efetivaIbsMun: 0, custoNet: 0, creditoUnit: 0, icmsUnit: null, pisUnit: null, cofinsUnit: null, baseCreditoUnit: null, ...verba,
  });
  const termo = (codFilial, itens) => ({ codFilial, cenario: { id: "2027", rotulo: "2027 Ref. TCU", icmsSobreCbs: true, parametros: null, creditoSimples: 20 }, regiao: { numero: 1, nome: "MINAS GERAIS" }, itens });
  const verba5 = { verbaPct: 5, baseVerba: "GROSS", verbaFixa: 0.05, verbaUnit: 0.3595238095 };

  // O 44274, com os números lidos do banco em 30/12/2026.
  const f = folhaDoPrePedido({ ...base, itens: [linha(1, "7 ", 65118, 1440, 6.5)] }, [termo("7", [negociado(65118, 1440, 72, 6.5, verba5)])]);
  const l = f.fornecedores[0].filiais[0].itens[0];
  eq(bonificacaoDaLinha(l), { un: "72", valor: "468,00", pct: "5,00%", verbaValor: "543,60", verbaDigitada: `5,00% +${N}R$${N}0,0500` }, "44274: 72 un, R$ 468,00, 5,00%, verba R$ 543,60 (5% + R$ 0,05)");
  eq(bonificacaoDaLinha(f.totalFinal), { un: "72", valor: "468,00", pct: "5,00%", verbaValor: "543,60", verbaDigitada: "" }, "o TOTAL FINAL tem as mesmas somas");
  const comPartes = folhaDoPrePedido({ ...base, itens: [linha(1, "7 ", 65118, 1440, 6.5)] }, [termo("7", [negociado(65118, 1440, 72, 6.5, { ...verba5, verbaPct: 3, sellInPct: 2 })])]);
  eq(bonificacaoDaLinha(comPartes.fornecedores[0].filiais[0].itens[0]).verbaDigitada, `5,00% (verba${N}3,00% +${N}sell${N}in${N}2,00%) +${N}R$${N}0,0500`, "a folha mostra o sell in separado, como o termo");
  eq([f.total, f.totalFinal.vlTotal], [9360, 9360], "o TOTAL R$ e o Vl.Total não mudam: a bonificação e a verba só aparecem");

  // Duas filiais com produtos diferentes; um item sem negociação.
  const d = folhaDoPrePedido({ ...base, itens: [linha(1, "7", 1, 100, 10), linha(2, "7", 2, 300, 2), linha(3, "12", 1, 50, 10)] }, [
    termo("7", [negociado(1, 100, 10, 10), negociado(2, 300, 0, 2)]),
    termo("12", [negociado(1, 50, 0, 10, { verbaFixa: 0.2, verbaUnit: 0.2 })]),
  ]);
  const [f7, f12] = d.fornecedores[0].filiais;
  eq(bonificacaoDaLinha(f7.itens[0]), { un: "10", valor: "100,00", pct: "10,00%", verbaValor: "0,00", verbaDigitada: "0,00%" }, "10 de 100 a R$ 10: R$ 100,00 e 10,00%");
  eq(bonificacaoDaLinha(f7.itens[1]), { un: "0", valor: "0,00", pct: "0,00%", verbaValor: "0,00", verbaDigitada: "0,00%" }, "item gravado sem negociação: zero mesmo, e não —");
  eq(bonificacaoDaLinha(f12.itens[0]), { un: "0", valor: "0,00", pct: "0,00%", verbaValor: "10,00", verbaDigitada: `R$${N}0,2000` }, "só a verba por unidade; a filial 12 não pega a bonificação da 7");
  // No total, o % é R$ sobre R$ (100 ÷ 1.600): somar unidades de embalagens diferentes daria 2,50%, que não quer dizer nada.
  eq([bonificacaoDaLinha(f7.totais).pct, bonificacaoDaLinha(d.totalFinal).pct], ["6,25%", "4,76%"], "o % dos totais é a bonificação em R$ ÷ a compra em R$");
  // O Pr.Unit da folha é custo + IPI, e a bonificação do termo é só pelo custo: o % é 10 ÷ 100, e não 100 ÷ 1.100.
  const ipi = folhaDoPrePedido({ ...base, itens: [linha(1, "7", 1, 100, 11)] }, [termo("7", [negociado(1, 100, 10, 10, { vlIpi: 1 })])]);
  eq([bonificacaoDaLinha(ipi.fornecedores[0].filiais[0].itens[0]).pct, bonificacaoDaLinha(ipi.totalFinal).pct], ["10,00%", "10,00%"], "com IPI, o % continua sendo bonificadas ÷ compradas");
  eq(bonificacaoDaLinha(d.totalFinal).verbaValor, "10,00", "a verba soma as duas filiais");

  // Sem termo gravado: "—". O que a 9815 gravou nas colunas dela continua aparecendo (10 itens na história, até 2023).
  const nada = { un: "—", valor: "—", pct: "—", verbaValor: "—", verbaDigitada: "—" };
  for (const [termos, caso] of [[[], "sem termo gravado"], [undefined, "sem perguntar pelo termo"]]) {
    const s = folhaDoPrePedido({ ...base, itens: [linha(1, "7", 1, 100, 10)] }, termos);
    eq(bonificacaoDaLinha(s.fornecedores[0].filiais[0].itens[0]), nada, `${caso}: —, e não 0,00`);
    eq(bonificacaoDaLinha(s.totalFinal), { ...nada, verbaDigitada: "" }, `${caso}: o total também`);
  }
  const antigo = folhaDoPrePedido({ ...base, itens: [linha(1, "7", 1, 100, 10, { bnfDin: 1.5, bnfMerc: 2.5 })] }, []);
  eq(bonificacaoDaLinha(antigo.fornecedores[0].filiais[0].itens[0]), { ...nada, valor: "2,50", verbaValor: "1,50" }, "pré-pedido da 9815 com BNFMERC e BNFDIN: mostra os R$ gravados");
  // Um produto repetido na filial não conta a negociação duas vezes.
  const repetido = folhaDoPrePedido({ ...base, itens: [linha(1, "7", 1, 100, 10), linha(2, "7", 1, 100, 10)] }, [termo("7", [negociado(1, 100, 10, 10)])]);
  eq(repetido.totalFinal.bonifUn, 10, "produto repetido: a negociação entra uma vez");

  const pagina = ler("client-new-kpi/app/simulador-preco/pre-pedidos/imprimir/page.tsx");
  const folha = ler("client-new-kpi/components/simulador-preco/FolhaDoPrePedido.tsx");
  ok(/useTermoDoPrePedido\(baseId, numero\)/.test(pagina), "a página pede o termo gravado, pela rota que já existe");
  ok(/const pronto = consulta\.isSuccess && termo\.isSuccess;/.test(pagina) && /if \(!pronto \|\| jaImprimiu\.current\) return;/.test(pagina),
    "só imprime sozinha com os DOIS lidos: com erro no termo, a folha sairia sem a bonificação e sem aviso");
  ok(/termo\.isError/.test(pagina), "com erro no termo, a barra avisa");
  ok(!/bnfDin|bnfMerc/.test(folha), "a folha não mostra mais as colunas zeradas direto");
  ok((folha.match(/<LarguraDasColunas \/>/g) ?? []).length === 2, "as tabelas da filial e do TOTAL FINAL têm as mesmas larguras");
  ok(/## 29\. Bonificação e verba na folha do pré-pedido/.test(ler("docs/rotinas/simulador-preco/DIVERGENCIAS.md")), "DIVERGENCIAS.md tem a entrada 29");
}

console.log(falhas === 0
  ? `sp73: ${conferencias} conferências, todas passaram.`
  : `sp73: ${falhas} de ${conferencias} conferências FALHARAM.`);
process.exit(falhas === 0 ? 0 : 1);
