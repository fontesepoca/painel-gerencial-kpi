/**
 * sp54: o guarda da gravação do pré-pedido (spec docs/superpowers/specs/2026-12-11-simulador-gravar-pre-pedido-design.md).
 * Lê o código-fonte — sem banco e sem rede — e confere:
 *   1. a conta da API (PrePedidoQueries.ContaDoItem) é o MESMO texto do bloco 4 da sp52, que o Gabriel roda
 *      contra os casos de casos_da_conta_pre_pedido.json;
 *   2. o SQL do pré-pedido só ESCREVE em TAB_PRE_PEDIDO_CAB, _ITEM, _PRAZO e _TERMO (nenhuma PC*), e sem DDL.
 *   3. sem chave por base: a gravação está sempre ligada (decisão do Gabriel, 14/12/2026). O banco em que grava
 *      é o da string de conexão do ambiente.
 * A Task 6 do plano acrescenta a forma da transação.
 *
 *   node docs/rotinas/simulador-preco/validacao/sp54_guarda_do_pre_pedido.mjs
 */
import { readFileSync, existsSync } from "node:fs";

const raiz = new URL("../../../../", import.meta.url);
const ler = (caminho) => readFileSync(new URL(caminho, raiz), "utf8").replace(/\r\n/g, "\n");
const QUERIES = "api-new-kpi/Infrastructure/Persistence/Queries/PrePedidoQueries.cs";
const SP52 = "docs/rotinas/simulador-preco/validacao/sp52_conta_e_stp.sql";

let conferencias = 0;
let falhas = 0;
function ok(condicao, descricao, detalhe = "") {
  conferencias++;
  if (!condicao) {
    falhas++;
    console.log(`FALHA  ${descricao}${detalhe ? `\n       ${detalhe}` : ""}`);
  }
}

ok(existsSync(new URL(QUERIES, raiz)), "PrePedidoQueries.cs existe");
const cs = existsSync(new URL(QUERIES, raiz)) ? ler(QUERIES) : "";
const sp52 = ler(SP52);

// ── 1. A conta: o trecho entre os marcadores, com os espaços normalizados ──
const trecho = (texto) => {
  // O marcador sozinho na linha: o comentário XML que o cita no meio do texto não conta.
  const m = texto.match(/^[ \t]*-- conta:inicio[ \t]*$([\s\S]*?)^[ \t]*-- conta:fim[ \t]*$/m);
  return m ? m[1].replace(/\s+/g, " ").trim() : null;
};
ok(trecho(cs) !== null, "a API tem os marcadores conta:inicio / conta:fim");
ok(trecho(sp52) !== null, "a sp52 tem os marcadores");
ok(trecho(cs) !== null && trecho(cs) === trecho(sp52), "a conta da API é o mesmo texto da sp52 (bloco 4)");

// ── 2. Só as tabelas permitidas, sem DDL ──
// O SQL da API está nas raw strings """ … """ do arquivo. Só o da etapa 2 (antes do marcador "Etapa 3"):
// a lista e a exportação da etapa 3 leem e escrevem outras tabelas, e quem as guarda é o sp58.
const csEtapa2 = cs.split("// ── Etapa 3")[0];
ok(csEtapa2.length < cs.length, "o PrePedidoQueries.cs separa a etapa 3 com o marcador (o sp58 guarda o resto)");
const sqls = [...csEtapa2.matchAll(/"""([\s\S]*?)"""/g)].map((m) => m[1].replace(/--[^\n]*/g, ""));
ok(sqls.length > 0, "há SQL no PrePedidoQueries.cs");
const PERMITIDAS = new Set(["TAB_PRE_PEDIDO_CAB", "TAB_PRE_PEDIDO_ITEM", "TAB_PRE_PEDIDO_PRAZO", "TAB_PRE_PEDIDO_TERMO"]); // PRAZO: 16/12/2026; TERMO: 30/12/2026
for (const sql of sqls) {
  for (const m of sql.matchAll(/\b(INSERT\s+INTO|UPDATE|DELETE\s+FROM|MERGE\s+INTO)\s+([A-Z0-9_$.]+)/gi)) {
    ok(PERMITIDAS.has(m[2].toUpperCase()), `escrita só nas TAB_PRE_PEDIDO_*`, `${m[1]} ${m[2]}`);
  }
  for (const m of sql.matchAll(/\b(CREATE|ALTER|DROP|TRUNCATE|GRANT|REVOKE)\b/gi)) {
    ok(false, "sem DDL no SQL do pré-pedido", m[0]);
  }
}
ok(!/\bPC[A-Z0-9_]*\b/i.test(sqls.join("\n").replace(/\b(FROM|JOIN)\s+PC[A-Z0-9_]*/gi, "")),
  "PC* só aparece depois de FROM/JOIN (leitura)");

// ── 3. Sem chave por base (14/12/2026, revoga a D17): a gravação está sempre ligada ──
{
  const config = JSON.parse(ler("api-new-kpi/appsettings.json"));
  const bases = Object.entries(config.Bases ?? {});
  ok(bases.length >= 2, "o appsettings.json tem as bases");
  for (const [id, b] of bases) ok(b.GravaPrePedido === undefined, `Bases:${id} sem GravaPrePedido`, String(b.GravaPrePedido));
  ok(!/GravaPrePedido/.test(ler("api-new-kpi/Application/Common/Bases/OpcaoDeBase.cs")), "OpcaoDeBase sem a chave");
  ok(!/GravaPrePedido/.test(ler("api-new-kpi/Domain/Entities/BaseConfigurada.cs")), "BaseConfigurada sem a chave");
  ok(!/GravaPrePedido/.test(ler("api-new-kpi/Application/Features/Autenticacao/Dtos/AutenticacaoDtos.cs")), "a sessão (UsuarioDto) sem a chave");
  ok(!/baseGrava/.test(ler("api-new-kpi/Application/Features/SimuladorPreco/PrePedidoService.cs")), "o serviço não confere chave");
  ok(!/gravaPrePedido/.test(ler("client-new-kpi/app/api/sessao/route.ts")), "o BFF sem a chave");
}

// ── 4. A gravação (Task 6): a forma da transação, no repositório ──
{
  const REPO = "api-new-kpi/Infrastructure/Persistence/Repositories/PrePedidoRepository.cs";
  const SERV = "api-new-kpi/Application/Features/SimuladorPreco/PrePedidoService.cs";
  const repo = existsSync(new URL(REPO, raiz)) ? ler(REPO) : "";
  const serv = existsSync(new URL(SERV, raiz)) ? ler(SERV) : "";
  const gravar = repo.match(/public async Task<ResultadoDaGravacao\?> GravarAsync[\s\S]*?\n    }\n/)?.[0] ?? "";
  ok(gravar !== "", "PrePedidoRepository.GravarAsync existe");
  ok(/BeginTransaction\(/.test(gravar), "GravarAsync abre transação");
  ok((gravar.match(/\.Commit\(/g) ?? []).length === 1, "um só Commit", String((gravar.match(/\.Commit\(/g) ?? []).length));
  ok(/catch[\s\S]*?Desfazer\(transacao/.test(gravar), "Rollback no catch");
  ok(/OracleException[\s\S]{0,80}Number == ChaveDuplicada/.test(gravar) && /ChaveDuplicada = 1;/.test(repo), "trata o ORA-00001");
  ok(/MaxTentativas = 3;/.test(repo) && /tentativa < MaxTentativas/.test(gravar), "no máximo 3 tentativas");
  const inserts = [...gravar.matchAll(/PrePedidoQueries\.Inserir(Cabecalho|Item|Prazo|Termo)/g)].length;
  const conferidos = [...gravar.matchAll(/!= 1\)/g)].length;
  ok(inserts === 4 && conferidos >= 4, "cada INSERT confere 1 linha gravada", `${inserts} inserts, ${conferidos} conferências`);
  ok(/PrePedidoQueries\.ChamarStp/.test(gravar) && /PrePedidoQueries\.PosicaoDoCabecalho/.test(gravar), "chama a STP e relê a POSICAO");
  ok(/ConnectionString/.test(repo) === false, "o repositório não toca a string de conexão");

  // A ordem das conferências do serviço (spec 7.2): formato → filial → repetidos → cadastro → conta → grava.
  // O passo 1 (a chave da base) saiu em 14/12/2026: a gravação está sempre ligada.
  const ordem = ["// 2. formato", "// 3. filial", "// 4. repetidos", "// 5. cadastro", "// 6. conta", "_repositorio.GravarAsync("];
  const pos = ordem.map((m) => serv.indexOf(m));
  ok(pos.every((p) => p >= 0) && pos.every((p, i) => i === 0 || p > pos[i - 1]), "as conferências na ordem da spec, antes de gravar", JSON.stringify(pos));
  ok(/"Simulador web :: Pré-Pedido Nro\. "/.test(cs) || /Simulador web :: Pré-Pedido Nro\. \{/.test(serv + repo), "OBS4 = Simulador web :: Pré-Pedido Nro. N");

  const item = cs.match(/InserirItem = """([\s\S]*?)"""/)?.[1] ?? "";
  ok(/'N'/.test(item), "TIPOCALCST 'N'");
  ok(/QT_SUGERIDA/.test(item) && /NULL/.test(item), "QT_SUGERIDA nula");
  ok(/:pPrCompra[\s\S]*:pPrCompra/.test(item) || /PRFINAL[\s\S]*:pPrFinal/.test(item), "PRFINAL recebe o PRCOMPRA");
  ok(/PrFinal = prCompra|PrFinal: prCompra|prFinal = prCompra/.test(serv), "PRFINAL = PRCOMPRA no serviço");

  // Revisão final (11/12/2026): "ocupado" não é erro interno. A 3ª ORA-00001 e o tempo limite do comando
  // desfazem tudo e devolvem null; o serviço responde 409 dizendo que nada foi gravado e que pode tentar de novo.
  ok(/Task<ResultadoDaGravacao\?> GravarAsync/.test(repo), "GravarAsync devolve null quando o banco está ocupado");
  ok(/Number == ChaveDuplicada\)[\s\S]*?Desfazer\(transacao[\s\S]*?return null;/.test(gravar), "a última ORA-00001 desfaz e devolve null, sem lançar");
  ok(/OperationCanceledException[\s\S]{0,200}!cancellationToken\.IsCancellationRequested[\s\S]*?Desfazer\(transacao[\s\S]*?return null;/.test(gravar), "o tempo limite do comando (não o cancelamento do cliente) desfaz e devolve null");
  ok(/is null\)[\s\S]{0,400}Result<RespostaDaGravacaoDto>\.Conflito\([\s\S]{0,200}Nada foi gravado[\s\S]{0,100}tente de novo/i.test(serv), "o serviço transforma o ocupado em Conflito: nada gravado, tente de novo");
  const ctrl = ler("api-new-kpi/Controllers/SimuladorPrecoController.cs");
  const post = ctrl.slice(ctrl.indexOf('HttpPost("pre-pedidos")'));
  // Revisão final (minors, 11/12): um Rollback que lança (conexão caída) não pode esconder o erro original.
  ok(!/transacao\.Rollback\(/.test(gravar), "GravarAsync não chama Rollback direto: passa por Desfazer");
  ok(/void Desfazer\([\s\S]{0,200}try[\s\S]{0,120}\.Rollback\(\)[\s\S]{0,80}catch/.test(repo), "Desfazer engole a falha do Rollback (e registra)");
  const quadro = ler("client-new-kpi/components/simulador-preco/QuadroPrePedido.tsx");
  ok(/useRef\(false\)/.test(quadro) && /if \(enviado\.current\) return;[\s\S]{0,200}enviado\.current = true;/.test(quadro), "duplo clique: a trava é síncrona (useRef), não só o isPending");
  ok(/ResultErrorType\.Conflito[\s\S]{0,160}(Status409Conflict|Conflict\()/.test(post), "o POST responde 409 ao Conflito");
}

console.log(`${conferencias - falhas}/${conferencias} conferências ${falhas ? `— ${falhas} FALHA(S)` : "OK"}`);
process.exit(falhas ? 1 : 0);
