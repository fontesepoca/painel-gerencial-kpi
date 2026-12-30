/**
 * sp58: o guarda da lista e da exportação do pré-pedido (spec docs/superpowers/specs/2026-12-11-simulador-exportar-pre-pedido-design.md).
 * Lê o código-fonte — sem banco e sem rede — e confere:
 *   1. sem chave ExportaPrePedido: a exportação está sempre ligada (decisão do Gabriel, 14/12/2026);
 *   2. a lista (Task 4): o SQL é o do tracer da 9815, só leitura, filiais do JWT;
 *   3. a exportação (Task 5): só escreve em PCSUGESTAOCOMPRAC/I e no TAB_PRE_PEDIDO_CAB, sem DELETE, na
 *      ordem e com as conferências da spec 7.3.
 *
 *   node docs/rotinas/simulador-preco/validacao/sp58_guarda_da_exportacao.mjs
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

// ── 1. Sem chave por base (14/12/2026, revoga a D11): a exportação está sempre ligada ──
{
  const config = JSON.parse(ler("api-new-kpi/appsettings.json"));
  const bases = Object.entries(config.Bases ?? {});
  ok(bases.length >= 2, "o appsettings.json tem as bases");
  for (const [id, b] of bases) {
    ok(b.ExportaPrePedido === undefined && b.Regras?.ExportaPrePedido === undefined, `Bases:${id} sem ExportaPrePedido`, String(b.ExportaPrePedido));
  }
  for (const f of [
    "api-new-kpi/Application/Common/Bases/OpcaoDeBase.cs",
    "api-new-kpi/Domain/Entities/BaseConfigurada.cs",
    "api-new-kpi/Application/Common/Bases/RegistroDeBases.cs",
    "api-new-kpi/Application/Features/Autenticacao/Dtos/AutenticacaoDtos.cs",
    "api-new-kpi/Application/Features/Autenticacao/AutenticacaoService.cs",
    "api-new-kpi/Controllers/AutenticacaoController.cs",
    "client-new-kpi/app/api/sessao/route.ts",
    "client-new-kpi/hooks/useSessao.ts",
  ]) ok(!/ExportaPrePedido/i.test(ler(f)), `${f} sem a chave`);
}

// ── Ferramentas para os blocos 2 e 3 ──
const QUERIES = "api-new-kpi/Infrastructure/Persistence/Queries/PrePedidoQueries.cs";
const queries = ler(QUERIES);
const ctrl = ler("api-new-kpi/Controllers/SimuladorPrecoController.cs");

/** O texto entre "-- nome:inicio" e "-- nome:fim", cada marcador sozinho na linha. */
function trecho(texto, nome) {
  const m = texto.match(new RegExp(`^[ \\t]*-- ${nome}:inicio[ \\t]*\\n([\\s\\S]*?)^[ \\t]*-- ${nome}:fim[ \\t]*$`, "m"));
  return m ? m[1] : null;
}

/** Sem espaço nenhum e em minúsculas: a comparação é do texto, não da formatação. */
const normal = (sql) => sql.replace(/\s+/g, "").toLowerCase();

/** O SQL de uma constante de PrePedidoQueries (raw string """ … """). */
function constante(nome) {
  const m = queries.match(new RegExp(`public const string ${nome} = """([\\s\\S]*?)"""`));
  return m ? m[1] : null;
}

/** O corpo de um método do controller. */
function metodo(nome) {
  const m = ctrl.match(new RegExp(`Task<IActionResult> ${nome}\\(([\\s\\S]*?)\\n    }\\n`));
  return m ? m[1] : "";
}

// ── 2. A lista (Task 4) ──
{
  // O tracer de 11/12/2026 (spec, apêndice), com os literais trocados pelos binds.
  const tracer = `
 SELECT cab.codprepedido, cab.posicao, forn.codcomprador, com.nome as comprador, cab.codfornec, forn.fornecedor,
        cab.codplpag, pl.descricao || ' dias' as descPrazo, cab.codfunclanc, flanc.nome as FuncLanc, cab.dtlanc,
        cab.codfuncexp, fexp.nome as FuncExp, cab.dtexp, cab.codfunccancela, fcan.nome as FuncCan, cab.dtcancela,
        cab.codfunclibera , fLIB.nome as FuncLibera,  cab.dtlibera, cab.OBS1, cab.OBS2, cab.OBS3, cab.OBS4,
        cab.motivopos, (select sum(qtpedida*prfinal) from TAB_PRE_PEDIDO_ITEM item where item.codprepedido =  cab.codprepedido) as Total
   FROM tab_pre_pedido_cab cab, pcfornec forn, pcempr com, pcparcelasc pl, pcempr flanc,  pcempr fexp,  pcempr fcan,  pcempr fLIB
  WHERE cab.codfornec      = forn.codfornec
    AND forn.codcomprador  = com.matricula
    AND cab.codplpag       = pl.codparcela
    AND cab.codfunclanc    = flanc.matricula (+)
    AND cab.codfuncexp     = fexp.matricula (+)
    AND cab.codfunccancela = fcan.matricula (+)
    AND cab.codfunclibera  = flib.matricula (+)
    AND cab.codprepedido in (select codprepedido from TAB_PRE_PEDIDO_ITEM where codfilial in (7,27,12,24,25,34) )
    AND TRUNC(cab.dtlanc) >= To_Date('01/12/2026','dd/mm/yyyy')
    AND TRUNC(cab.dtlanc) <= To_Date('11/12/2026','dd/mm/yyyy')
 ORDER BY cab.codprepedido desc`
    .replace("(7,27,12,24,25,34)", "({0})")
    .replace("To_Date('01/12/2026','dd/mm/yyyy')", ":pDe")
    .replace("To_Date('11/12/2026','dd/mm/yyyy')", ":pAte")
    .replace(" ORDER BY", " AND (:pNumero1 IS NULL OR cab.codprepedido = :pNumero2) ORDER BY");

  const lista = trecho(queries, "lista");
  ok(lista !== null, "PrePedidoQueries tem os marcadores lista:inicio / lista:fim");
  ok(lista !== null && normal(lista) === normal(tracer), "a Lista é o SQL do tracer da 9815, com binds (D10, D18)",
    "confira o trecho entre os marcadores contra o apêndice da spec");
  ok(/forn\.codcomprador\s*=\s*com\.matricula\s*\n/i.test(lista ?? "") && /cab\.codplpag\s*=\s*pl\.codparcela\s*\n/i.test(lista ?? ""),
    "comprador e plano por junção interna, sem (+) (D10)");
  ok(/sum\(qtpedida\*prfinal\) from TAB_PRE_PEDIDO_ITEM item where item\.codprepedido\s*=\s*cab\.codprepedido\)/i.test(lista ?? ""),
    "o total soma todas as filiais (D15)");

  for (const nome of ["Lista", "ContarLista", "Itens", "VisivelNasFiliais"]) {
    const sql = constante(nome);
    ok(sql !== null, `PrePedidoQueries.${nome} existe`);
    ok(sql !== null && !/\b(INSERT|UPDATE|DELETE|MERGE)\b/i.test(sql), `${nome} só lê`);
  }

  for (const nome of ["ListarPrePedidos", "ItensDoPrePedido"]) {
    const corpo = metodo(nome);
    ok(corpo !== "", `o controller tem ${nome}`);
    ok(/GeradorDeToken\.ClaimFilial/.test(corpo), `${nome}: as filiais vêm do JWT`);
    ok(!/filia/i.test(corpo.split(")")[0]), `${nome}: nenhum parâmetro de filial na requisição`);
    ok(/PodeAbrir\(\)/.test(corpo), `${nome}: confere a rotina`);
  }
}

// ── 3. A exportação (Task 5, spec 7.3) ──
{
  // 3a. Escrita no arquivo inteiro: lista fechada, sem DELETE, sem DDL.
  const sqls = [...queries.matchAll(/public const string (\w+) = """([\s\S]*?)"""/g)]
    .map((m) => ({ nome: m[1], sql: m[2].replace(/--[^\n]*/g, "") }));
  // TAB_PRE_PEDIDO_PRAZO: o prazo por filial (16/12/2026), só INSERT — a sp70 guarda o P9.
  // TAB_PRE_PEDIDO_TERMO: o termo de negociação (30/12/2026), só INSERT — a sp113 guarda.
  const PERMITIDAS = new Set([
    "TAB_PRE_PEDIDO_CAB", "TAB_PRE_PEDIDO_ITEM", "TAB_PRE_PEDIDO_PRAZO", "TAB_PRE_PEDIDO_TERMO", "PCSUGESTAOCOMPRAC", "PCSUGESTAOCOMPRAI",
  ]);
  for (const { nome, sql } of sqls) {
    for (const m of sql.matchAll(/\b(INSERT\s+INTO|UPDATE|MERGE\s+INTO)\s+([A-Z0-9_$.]+)/gi)) {
      ok(PERMITIDAS.has(m[2].toUpperCase()), `${nome}: escrita só nas tabelas permitidas`, `${m[1]} ${m[2]}`);
      if (/^PCSUGESTAO/i.test(m[2])) {
        ok(["InserirSugestoes", "InserirItensDasSugestoes"].includes(nome), `PCSUGESTAO* só nos dois INSERT do tracer`, nome);
      }
    }
    ok(!/\bDELETE\b/i.test(sql), `${nome}: sem DELETE (a limpeza da 9815 não é copiada, D5)`);
    ok(!/\b(CREATE|ALTER|DROP|TRUNCATE|GRANT|REVOKE)\b/i.test(sql), `${nome}: sem DDL`);
  }
  // Só a seção da etapa 3: a etapa 4 (alterar e cancelar) tem os UPDATE dela, guardados pela sp62.
  const etapa3 = queries.split("// ── Etapa 3").slice(1).join("\n").split("// ── Etapa 4")[0];
  const updates = [...etapa3.matchAll(/\bUPDATE\s+TAB_PRE_PEDIDO_CAB\s+SET([\s\S]*?)\bWHERE\b/gi)];
  ok(updates.length === 1, "a etapa 3 tem um só UPDATE do cabeçalho (MarcarExportado)", String(updates.length));
  for (const u of updates) {
    const colunas = [...u[1].matchAll(/(\w+)\s*=/g)].map((c) => c[1].toUpperCase()).sort();
    ok(JSON.stringify(colunas) === JSON.stringify(["CODFUNCEXP", "DTEXP", "POSICAO"]), "o UPDATE só mexe em CODFUNCEXP, DTEXP e POSICAO", colunas.join(","));
  }

  // 3b. Os dois INSERT são os do tracer de 08/12/2026, com bind no lugar do número.
  const tracerC = `
 INSERT INTO PCSUGESTAOCOMPRAC
   (numsugestao, codedital, codfornec, codfilial, codusuariosugestao, datasugestao)
 select (select nvl((select max(numsugestao) from PCSUGESTAOCOMPRAC),0) from dual)+rownum as numsugestao,
       codprepedido, codfornec, codfilial, codfunclanc, dtlanc
   from (
     SELECT distinct cab.codprepedido, cab.codfornec, it.codfilial, cab.codfunclanc, cab.dtlanc
       FROM tab_pre_pedido_cab cab, tab_pre_pedido_item it
      WHERE cab.codprepedido = it.codprepedido
        AND cab.codprepedido in (44263)
     ORDER BY cab.codprepedido, to_number(it.codfilial)
   )`.replace("in (44263)", "= :pNum");
  const tracerI = `
 INSERT INTO PCSUGESTAOCOMPRAI ( numsugestao, codprod, qtsugerida, pcompraliqsugerido)
 SELECT (select numsugestao from PCSUGESTAOCOMPRAC where codedital = it.codprepedido and codfilial =  it.codfilial) as numsugestao,
        it.codprod, it.qtpedida, it.prnet
   FROM tab_pre_pedido_item it, pcprodut pr
  WHERE it.codprod = pr.codprod
     AND it.codprepedido in (44263)
  ORDER BY it.codprepedido, to_number(it.codfilial)`.replace("in (44263)", "= :pNum");
  const c = trecho(queries, "sugestoes");
  const i = trecho(queries, "itensdasugestao");
  ok(c !== null && normal(c) === normal(tracerC), "InserirSugestoes é o INSERT do tracer (marcadores sugestoes:inicio/fim)");
  ok(i !== null && normal(i) === normal(tracerI), "InserirItensDasSugestoes é o INSERT do tracer (marcadores itensdasugestao:inicio/fim)");
  for (const nome of ["TravarCabecalho", "SugestoesDoPrePedido", "FiliaisDoPrePedido", "ItensDoPrePedido", "ProdutosSemCadastro", "MarcarExportado"]) {
    ok(constante(nome) !== null, `PrePedidoQueries.${nome} existe`);
  }
  ok(/FOR\s+UPDATE/i.test(constante("TravarCabecalho") ?? ""), "TravarCabecalho trava com FOR UPDATE (D12)");
  ok(/WHERE[\s\S]*CODPREPEDIDO\s*=\s*:pNum/i.test(constante("MarcarExportado") ?? ""), "MarcarExportado só no pré-pedido do bind");

  // 3c. A transação, no repositório.
  const repo = ler("api-new-kpi/Infrastructure/Persistence/Repositories/PrePedidoRepository.cs");
  const corpo = (repo.match(/public async Task<ResultadoDaExportacao\?> ExportarAsync\(([\s\S]*?)\n    }\n/) ?? [])[1] ?? "";
  ok(corpo !== "", "o repositório tem ExportarAsync");
  const pos = (s) => corpo.indexOf(s);
  ok(/BeginTransaction\(\)/.test(corpo), "ExportarAsync abre transação");
  ok(pos("TravarCabecalho") > 0 && pos("TravarCabecalho") < pos("InserirSugestoes"), "trava o cabeçalho antes de inserir");
  ok(pos("SugestoesDoPrePedido") > 0 && pos("SugestoesDoPrePedido") < pos("InserirSugestoes"), "confere 'já tem sugestão' antes de inserir (D17)");
  ok(pos("InserirSugestoes") < pos("InserirItensDasSugestoes") && pos("InserirItensDasSugestoes") < pos("MarcarExportado"), "a ordem: sugestões, itens, posição");
  ok((corpo.match(/\.Commit\(\)/g) ?? []).length === 1, "um só Commit");
  ok(!/\.Rollback\(/.test(corpo), "nenhum Rollback direto: passa pelo Desfazer");
  ok(/Desfazer\(transacao\)/.test(corpo), "desfaz pelo Desfazer");
  ok(/FiliaisDoPrePedido/.test(corpo) && /ItensDoPrePedido/.test(corpo), "conta filiais e itens para conferir os INSERT");
  ok(/!=\s*filiais/.test(corpo) && /!=\s*itens/.test(corpo), "compara as linhas inseridas com as filiais e os itens");
  ok(/!=\s*1\b/.test(corpo), "o UPDATE do cabeçalho confere 1 linha");
  ok(/MaxTentativas/.test(corpo) && /ChaveDuplicada/.test(corpo), "ORA-00001: nova tentativa, até MaxTentativas");
  ok(/IsCancellationRequested/.test(corpo) && /return null;/.test(corpo), "tempo limite: null (ocupado)");
  ok(!/ConnectionString/.test(corpo), "o log não leva a string de conexão");
  // Revisão final (11/12/2026): o ODP.NET avisa o tempo limite também como ORA-01013 (FalhaTransitoria.cs),
  // e o deadlock com a 9815 vem como ORA-00060. Os dois são "ocupado, tente de novo" (409), não 500.
  ok(/TempoEsgotado/.test(corpo) && /Deadlock/.test(corpo), "ORA-01013 e ORA-00060: ocupado (null), não erro interno");
  ok(/private const int TempoEsgotado = 1013;/.test(repo) && /private const int Deadlock = 60;/.test(repo), "as constantes 1013 e 60");

  // 3d. O serviço e o controller.
  const serv = ler("api-new-kpi/Application/Features/SimuladorPreco/PrePedidoService.cs");
  const exp = (serv.match(/public async Task<Result<RespostaDaExportacaoDto>> ExportarAsync\(([\s\S]*?)\n    }\n/) ?? [])[1] ?? "";
  ok(exp !== "", "o serviço tem ExportarAsync");
  const p = (s) => exp.indexOf(s);
  ok(p("baseExporta") === -1 && p("VisivelAsync") > 0 && p("VisivelAsync") < p("_repositorio.ExportarAsync("), "ordem: visível, exportar (sem chave)");
  ok(/Conflito\([\s\S]*Nada foi exportado; tente de novo/.test(exp), "ocupado: Conflito 'Nada foi exportado; tente de novo'");
  const acao = metodo("ExportarPrePedido");
  ok(acao !== "", "o controller tem ExportarPrePedido");
  ok(!/ExportaPrePedido/.test(acao), "sem chave por base");
  ok(!/\[FromBody\]/.test(acao), "sem corpo");
  ok(/GeradorDeToken\.ClaimFilial/.test(acao) && /GeradorDeToken\.ClaimMatricula/.test(acao), "filiais e matrícula do JWT");
  ok(/PodeAbrir\(\)/.test(acao), "confere a rotina");
  ok(/Conflict\(/.test(acao) && /NotFound\(/.test(acao) && /Status403Forbidden/.test(acao), "409, 404 e 403");
}

// ── A rotina que cancela o exportado (Gabriel, 14/12/2026): a 275, não a 220 ─────────────
{
  const confirmacao = ler("client-new-kpi/components/simulador-preco/ConfirmarExportacao.tsx");
  ok(/só a 275 cancela o pedido/.test(confirmacao), "a confirmação manda cancelar na 275");
  ok(!/só a 220 cancela/.test(confirmacao), "a confirmação não fala mais em cancelar na 220");
}

console.log(`${conferencias - falhas}/${conferencias} conferências ${falhas ? `— ${falhas} FALHA(S)` : "OK"}`);
process.exit(falhas ? 1 : 0);
