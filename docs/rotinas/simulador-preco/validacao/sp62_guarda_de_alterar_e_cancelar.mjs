/**
 * sp62: guarda da etapa 4 da pré-compra — alterar e cancelar o pré-pedido
 * (spec docs/superpowers/specs/2026-12-14-simulador-alterar-cancelar-pre-pedido-design.md). Lê o código, sem banco:
 *   1. leitura (Task 3): o GET do pré-pedido e os impedimentos de alterar (D6, D17, D18);
 *   2. cancelar (Task 4): o UPDATE com as 4 colunas, FOR UPDATE antes, 1 linha, um COMMIT;
 *   3. alteração (Task 5): o UPDATE 'D' depois da STP, na transação da gravação.
 *
 *   node docs/rotinas/simulador-preco/validacao/sp62_guarda_de_alterar_e_cancelar.mjs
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

const queries = ler("api-new-kpi/Infrastructure/Persistence/Queries/PrePedidoQueries.cs");
const repo = ler("api-new-kpi/Infrastructure/Persistence/Repositories/PrePedidoRepository.cs");
const servico = ler("api-new-kpi/Application/Features/SimuladorPreco/PrePedidoService.cs");
const ctrl = ler("api-new-kpi/Controllers/SimuladorPrecoController.cs");

/** O SQL de uma constante de PrePedidoQueries (raw string """ … """), sem comentários. */
function constante(nome) {
  const m = queries.match(new RegExp(`public const string ${nome} = """([\\s\\S]*?)"""`));
  return m ? m[1].replace(/--[^\n]*/g, "") : null;
}

/** O corpo de um método (até a chave que fecha no recuo de 4 espaços). */
function corpo(texto, assinatura) {
  const i = texto.search(assinatura);
  if (i < 0) return "";
  const fim = texto.indexOf("\n    }\n", i);
  return texto.slice(i, fim < 0 ? undefined : fim);
}

/** Índice de um trecho no texto, ou Infinity. */
const em = (texto, trecho) => {
  const i = typeof trecho === "string" ? texto.indexOf(trecho) : texto.search(trecho);
  return i < 0 ? Infinity : i;
};

const etapa4 = queries.split("// ── Etapa 4").slice(1).join("\n");

// ── 1. Leitura: GET pre-pedidos/{numero} (Task 3, spec 7.1) ──
{
  ok(etapa4 !== "", "PrePedidoQueries tem a seção \"// ── Etapa 4\"");
  for (const nome of ["Cabecalho", "ImpedimentosDosItens", "FiliaisDosItens"]) {
    const sql = constante(nome);
    ok(sql !== null, `PrePedidoQueries.${nome} existe`);
    ok(sql !== null && !/\b(INSERT|UPDATE|DELETE|MERGE)\b/i.test(sql), `${nome} só lê`);
    ok(sql !== null && /:pNum\d?\b/.test(sql), `${nome} filtra pelo número (:pNum)`);
  }
  const imp = constante("ImpedimentosDosItens") ?? "";
  for (const col of ["BNFDIN", "BNFDIN_PERC", "BNFMERC", "BNFMERC_PERC", "VLFRETE", "VLSEGURO", "VLDESPFIN", "VLOUTRASDESP",
    "VLFRETE_NF", "VLSEGURO_NF", "VLDESPFIN_NF", "VLOUTRASDESP_NF", "VLST_FORANF", "VLPAUTA"]) {
    ok(new RegExp(`NVL\\(\\s*(\\w+\\.)?${col}\\s*,\\s*0\\s*\\)\\s*<>\\s*0`, "i").test(imp), `D18: ${col} com NVL(…, 0) <> 0 (Review Focus 3)`);
  }
  ok(/NVL\(\s*(\w+\.)?TIPOCALCST\s*,\s*'N'\s*\)\s*<>\s*'N'/i.test(imp), "D18: NVL(TIPOCALCST, 'N') <> 'N' — nulo não bloqueia (Review Focus 3)");
  ok(/HAVING\s+COUNT\(\*\)\s*>\s*1/i.test(imp), "D18: produto repetido na filial (HAVING COUNT(*) > 1)");

  const obter = corpo(servico, /public async Task<Result<PrePedidoCompletoDto>> ObterAsync\(/);
  ok(obter !== "", "PrePedidoService.ObterAsync existe");
  ok(em(obter, "VisivelAsync") < em(obter, "CabecalhoAsync"), "ObterAsync: visível nas filiais (404) antes de ler o cabeçalho");
  ok(/ImpedimentosDeAlterarAsync/.test(obter), "ObterAsync devolve os impedimentos");

  const imped = corpo(servico, /public async Task<IReadOnlyList<string>> ImpedimentosDeAlterarAsync\(/);
  ok(imped !== "", "PrePedidoService.ImpedimentosDeAlterarAsync existe");
  ok(/ObterVinculosDeRegiaoAsync/.test(imped), "D17: as filiais sem região vinculada vêm dos vínculos do comprador");
  ok(imped.includes("que você não acessa. Quem acessa todas as filiais pode alterar; ou cancele e grave de novo."), "D17: o texto da spec");
  ok(imped.includes("Tem bonificação, frete ou despesas gravados pela 9815"), "D18: o texto dos extras");
  ok(/repetido na filial/.test(imped), "D18: o texto do repetido");
  ok(imped.includes("Exportado: edite na 220"), "D6: exportado edita na 220");

  const acao = corpo(ctrl, /Task<IActionResult> ObterPrePedido\(/);
  ok(acao !== "", "o controller tem ObterPrePedido");
  ok(/\[HttpGet\("pre-pedidos\/\{numero:long\}"\)\]\s*\n\s*public async Task<IActionResult> ObterPrePedido/.test(ctrl), "rota GET pre-pedidos/{numero:long}");
  ok(/GeradorDeToken\.ClaimFilial/.test(acao), "ObterPrePedido: as filiais vêm do JWT");
  ok(/PodeAbrir\(\)/.test(acao), "ObterPrePedido: confere a rotina");
  ok(/NotFound\(/.test(acao), "ObterPrePedido: 404");
}

// ── 2. Cancelar (Task 4, spec 7.2) ──
{
  const sql = constante("CancelarPrePedido") ?? "";
  ok(sql !== "", "PrePedidoQueries.CancelarPrePedido existe");
  const set = sql.match(/\bUPDATE\s+TAB_PRE_PEDIDO_CAB\s+SET([\s\S]*?)\bWHERE\b([\s\S]*)/i);
  ok(set !== null, "CancelarPrePedido é um UPDATE do TAB_PRE_PEDIDO_CAB");
  const colunas = set ? [...set[1].matchAll(/(\w+)\s*=/g)].map((m) => m[1].toUpperCase()).sort() : [];
  ok(JSON.stringify(colunas) === JSON.stringify(["CODFUNCCANCELA", "DTCANCELA", "MOTIVOPOS", "POSICAO"]), "só as 4 colunas do tracer (D2)", colunas.join(","));
  ok(set !== null && /POSICAO\s*=\s*'C'/i.test(set[1]) && /DTCANCELA\s*=\s*SYSDATE/i.test(set[1]), "POSICAO = 'C' e DTCANCELA = SYSDATE");
  ok(set !== null && /CODPREPEDIDO\s*=\s*:pNum\b/i.test(set[2]) && /POSICAO\s+IN\s*\(\s*'L'\s*,\s*'E'\s*\)/i.test(set[2]), "WHERE pelo número e POSICAO IN ('L','E') (D3)");
  ok(set !== null && em(set[1], ":pFunc") < em(set[1], ":pMotivo"), "binds na ordem :pFunc, :pMotivo, :pNum");

  const rep = corpo(repo, /public async Task<ResultadoDoCancelamento\?> CancelarAsync\(/);
  ok(rep !== "", "PrePedidoRepository.CancelarAsync existe");
  ok(em(rep, "TravarCabecalho") < em(rep, "CancelarPrePedido"), "FOR UPDATE (TravarCabecalho) antes do UPDATE (Review Focus 1)");
  {
    const doUpdate = rep.slice(em(rep, "p.Add(\"pFunc\""));
    ok(/^p\.Add\("pFunc"[^\n]*\n\s*p\.Add\("pMotivo"[^\n]*\n\s*p\.Add\("pNum"/.test(doUpdate), "Add na ordem dos placeholders: pFunc, pMotivo, pNum");
  }
  ok(/"pMotivo",\s*motivo,\s*DbType\.String/.test(rep), "o motivo como DbType.String");
  ok(/!=\s*1\b/.test(rep), "o UPDATE confere 1 linha");
  ok((rep.match(/\.Commit\(\)/g) ?? []).length === 1, "um só Commit");
  ok(!/\.Rollback\(\)/.test(rep), "sem Rollback direto: tudo pelo Desfazer");
  ok(/erro\.Number == TempoEsgotado \|\| erro\.Number == Deadlock/.test(rep), "ORA-01013 e ORA-00060: ocupado (null)");
  ok(/catch \(OperationCanceledException\) when \(!cancellationToken\.IsCancellationRequested\)/.test(rep), "tempo limite: ocupado (null)");
  ok((rep.match(/Desfazer\(transacao\)/g) ?? []).length >= 4, "Desfazer na posição errada e em cada catch");
  ok(!/Desfazer\(transacao\);\s*\n\s*throw/.test(rep), "sem Desfazer antes de throw (o catch já desfaz; evita o aviso falso da etapa 3)");

  const srv = corpo(servico, /public async Task<Result<RespostaDoCancelamentoDto>> CancelarAsync\(/);
  ok(srv !== "", "PrePedidoService.CancelarAsync existe");
  ok(!/baseGrava/.test(srv) && em(srv, "texto.Length == 0") < em(srv, "VisivelAsync") && em(srv, "VisivelAsync") < em(srv, "_repositorio.CancelarAsync"),
    "ordem: motivo (400) → visível (404) → repositório; sem chave (14/12/2026)");
  ok(/TamanhoDoMotivo = 200/.test(servico), "motivo até 200 (MOTIVOPOS VARCHAR2(200), sp60)");
  ok(/mudou de posição/.test(srv) && /Conflito/.test(srv), "posição mudou: 409");

  const acao = corpo(ctrl, /Task<IActionResult> CancelarPrePedido\(/);
  ok(/\[HttpPost\("pre-pedidos\/\{numero:long\}\/cancelar"\)\]/.test(ctrl), "rota POST pre-pedidos/{numero:long}/cancelar");
  ok(/GeradorDeToken\.ClaimMatricula/.test(acao) && /GeradorDeToken\.ClaimFilial/.test(acao), "matrícula e filiais do JWT");
  ok(!/GravaPrePedido/.test(acao), "sem chave por base (14/12/2026)");
  ok(/Conflict\(/.test(acao) && /NotFound\(/.test(acao) && /Status403Forbidden/.test(acao) && /BadRequest\(/.test(acao), "403, 400, 404 e 409");
}

// ── 3. A alteração: gravar com substitui (Task 5, spec 7.3) ──
{
  const sql = constante("SubstituirPrePedido") ?? "";
  ok(sql !== "", "PrePedidoQueries.SubstituirPrePedido existe");
  const set = sql.match(/\bUPDATE\s+TAB_PRE_PEDIDO_CAB\s+SET([\s\S]*?)\bWHERE\b([\s\S]*)/i);
  ok(set !== null && /^\s*POSICAO\s*=\s*'D'\s*$/i.test(set[1]), "SubstituirPrePedido só faz POSICAO = 'D' (tracer de 08/12)");
  ok(set !== null && /CODPREPEDIDO\s*=\s*:pNum\b/i.test(set[2]) && /POSICAO\s*=\s*'L'/i.test(set[2]), "WHERE pelo número e POSICAO = 'L' (D6)");

  const gravar = corpo(repo, /public async Task<ResultadoDaGravacao\?> GravarAsync\(/);
  ok(gravar !== "", "PrePedidoRepository.GravarAsync devolve ResultadoDaGravacao?");
  ok(em(gravar, "PrePedidoQueries.TravarCabecalho") < em(gravar, "PrePedidoQueries.ProximoNumero"), "trava o antigo antes de numerar o novo (Review Focus 1)");
  ok(em(gravar, "PrePedidoQueries.ChamarStp") < em(gravar, "PrePedidoQueries.SubstituirPrePedido")
    && em(gravar, "PrePedidoQueries.PosicaoDoCabecalho") < em(gravar, "PrePedidoQueries.SubstituirPrePedido")
    && em(gravar, "PrePedidoQueries.SubstituirPrePedido") < em(gravar, "transacao.Commit()"),
    "o 'D' do antigo depois da STP e da releitura, antes do único Commit (D9, Review Focus 2)");
  ok((gravar.match(/\.Commit\(\)/g) ?? []).length === 1, "um só Commit na gravação");
  ok(/cabecalho\.Substitui is long/.test(gravar), "sem substitui, nem trava nem 'D' (a gravação de hoje)");
  ok(/SubstituidoMudou/.test(gravar), "o antigo que não é mais 'L': nada gravado (substituidoMudou)");
  ok(/!=\s*1\)[\s\S]{0,80}throw/.test(gravar.slice(em(gravar, "SubstituirPrePedido"))), "o 'D' confere 1 linha, senão desfaz tudo");

  const srv = corpo(servico, /public async Task<Result<RespostaDaGravacaoDto>> GravarAsync\(/);
  const sub = srv.slice(em(srv, "// 2b."));
  ok(em(srv, "// 2b.") < em(srv, "// 3. filial"), "a conferência do substituído vem antes de ir ao banco gravar");
  ok(em(sub, "VisivelAsync") < em(sub, "CabecalhoAsync") && em(sub, "CabecalhoAsync") < em(sub, "ImpedimentosDeAlterarAsync"),
    "substituído: visível (404) → fornecedor (400) → impedimentos (400)");
  ok(sub.includes("A alteração só grava o fornecedor do pré-pedido"), "fornecedor diferente: 400");
  ok(/não está mais liberado/.test(srv), "substituidoMudou: 409");
  // Revisão final (Important 3): a espera pela trava do antigo é "banco ocupado", não 500.
  ok(/catch \(OracleException erro\) when \(\(erro\.Number == TempoEsgotado \|\| erro\.Number == Deadlock\) && !cancellationToken\.IsCancellationRequested\)/.test(gravar), "gravar: ORA-01013 e ORA-00060 = ocupado (null)");
  // Revisão final (Important 4): o antigo que já não é 'L' dá 409 com o texto da spec, antes do fornecedor e dos impedimentos.
  ok(/antigo\.Posicao[\s\S]{0,80}!= "L"[\s\S]{0,300}Conflito\([\s\S]{0,120}não está mais liberado/.test(sub), "substituído fora do 'L': 409 \"não está mais liberado\" (spec 7.3)");
  ok(em(sub, 'antigo.Posicao') < em(sub, "A alteração só grava o fornecedor"), "a posição antes do fornecedor");
  {
    const acaoGravar = ctrl.slice(ctrl.indexOf('[HttpPost("pre-pedidos")]'));
    ok(/ResultErrorType\.NaoEncontrado => NotFound\(/.test(acaoGravar.slice(0, acaoGravar.indexOf("\n    }\n"))), "gravar: substituído fora das filiais dá 404");
  }
  ok(/record GravarPrePedidoRequest\([\s\S]*?long\? Substitui = null\)/.test(ler("api-new-kpi/Application/Features/SimuladorPreco/Dtos/PrePedidoDtos.cs")), "o corpo ganha Substitui (opcional, no fim)");
}

// ── Escritas da etapa 4: só UPDATE no TAB_PRE_PEDIDO_CAB, sem DELETE nem DDL (spec 7.4) ──
{
  const sqls = [...etapa4.matchAll(/public const string (\w+) = """([\s\S]*?)"""/g)].map((m) => ({ nome: m[1], sql: m[2].replace(/--[^\n]*/g, "") }));
  ok(sqls.length >= 4, "a etapa 4 tem as suas constantes", String(sqls.length));
  const escritas = [];
  for (const { nome, sql } of sqls) {
    for (const m of sql.matchAll(/\b(INSERT\s+INTO|UPDATE|MERGE\s+INTO)\s+([A-Z0-9_$.]+)/gi)) {
      escritas.push(nome);
      ok(/^UPDATE$/i.test(m[1]) && /^TAB_PRE_PEDIDO_CAB$/i.test(m[2]), `${nome}: só UPDATE no TAB_PRE_PEDIDO_CAB`, `${m[1]} ${m[2]}`);
    }
    ok(!/\bDELETE\b/i.test(sql), `${nome}: sem DELETE`);
    ok(!/\b(CREATE|ALTER|DROP|TRUNCATE|GRANT|REVOKE)\b/i.test(sql), `${nome}: sem DDL`);
  }
  ok(escritas.every((n) => ["CancelarPrePedido", "SubstituirPrePedido"].includes(n)), "as escritas da etapa 4 são só CancelarPrePedido e SubstituirPrePedido", escritas.join(","));
}

console.log(`${conferencias - falhas}/${conferencias} conferências ${falhas ? `— ${falhas} FALHA(S)` : "OK"}`);
process.exit(falhas ? 1 : 0);
