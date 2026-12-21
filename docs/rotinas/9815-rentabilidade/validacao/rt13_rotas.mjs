/**
 * rt13 — as rotas da Rentabilidade, sem banco (tarefa 13).
 *
 *   node docs/rotinas/9815-rentabilidade/validacao/rt13_rotas.mjs
 *
 * No molde do bf2: compila uma cópia da API numa pasta temporária PRÓPRIA (o `dotnet watch` de quem
 * está desenvolvendo não é tocado), sobe numa porta livre com a Época apontando para uma porta morta e forja tokens com a
 * chave de teste. O que se prova aqui é o que não precisa do banco: a trava de acesso e de filiais, o 404 da dimensão sem
 * lupa, a validação do pedido, os cabeçalhos do fluxo e o pacote de falha quando a base não responde.
 * O encerramento do processo é garantido, mesmo com falha.
 */
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";

const RAIZ = path.resolve(import.meta.dirname, "../../../..");
const TEMP = path.join(os.tmpdir(), "rt13");
const FONTE = path.join(TEMP, "src");
const SAIDA = path.join(TEMP, "bin");

// Compila uma CÓPIA do projeto, sem bin, obj nem appsettings.Development.json: o `dotnet watch` de quem está desenvolvendo não é
// tocado, e a cópia nunca enxerga a string de conexão da base de verdade.
fs.rmSync(TEMP, { recursive: true, force: true });
fs.cpSync(path.join(RAIZ, "api-new-kpi"), FONTE, {
  recursive: true,
  filter: (origem) => !["bin", "obj", "appsettings.Development.json"].includes(path.basename(origem)),
});
execFileSync(
  "dotnet",
  ["build", path.join(FONTE, "api-new-kpi.csproj"), "-c", "Debug", "-o", SAIDA, "--nologo", "-v", "q"],
  { stdio: "inherit" },
);

// Uma porta livre, pedida ao sistema (nunca a 5207/5208 da API de quem desenvolve, nem a 3000-3002 do front).
const PORTA = await new Promise((resolve, reject) => {
  const s = net.createServer();
  s.once("error", reject);
  s.listen(0, "127.0.0.1", () => {
    const { port } = s.address();
    s.close(() => resolve(port));
  });
});
const API = `http://127.0.0.1:${PORTA}`;
const CHAVE = "chave-de-teste-".padEnd(48, "x");

const proc = spawn("dotnet", [path.join(SAIDA, "api-new-kpi.dll")], {
  cwd: SAIDA,
  env: {
    ...process.env,
    ASPNETCORE_ENVIRONMENT: "Production",
    ASPNETCORE_URLS: API,
    Jwt__Chave: CHAVE,
    // Porta onde ninguém escuta: ORA-12541, rápido.
    ConnectionStrings__OracleEpoca: "User Id=u;Password=p;Data Source=//127.0.0.1:1/x;Connection Timeout=5",
  },
});
process.on("exit", () => proc.kill());
let log = "";
proc.stdout.on("data", (d) => (log += d));
proc.stderr.on("data", (d) => (log += d));

let n = 0;
const eq = (achou, esperado, oque) => {
  n++;
  assert.deepEqual(achou, esperado, `${oque}\n  esperado: ${JSON.stringify(esperado)}\n  achou:    ${JSON.stringify(achou)}`);
};
const ok = (condicao, oque) => {
  n++;
  assert.ok(condicao, oque);
};

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
function token(claims = {}) {
  const cab = b64({ alg: "HS256", typ: "JWT" });
  const corpo = b64({
    iss: "epoca-analytics-api",
    aud: "epoca-analytics",
    exp: Math.floor(Date.now() / 1000) + 600,
    sub: "123",
    matricula: "123",
    nome: "Fulano de Tal",
    base: "Epoca",
    rotina: ["9815-rentabilidade"],
    filial: ["7"],
    ...claims,
  });
  const assinatura = crypto.createHmac("sha256", CHAVE).update(`${cab}.${corpo}`).digest("base64url");
  return `${cab}.${corpo}.${assinatura}`;
}

const chamar = async (metodo, rota, { corpo, bearer } = {}) => {
  const r = await fetch(`${API}${rota}`, {
    method: metodo,
    headers: {
      ...(corpo ? { "Content-Type": "application/json" } : {}),
      ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
    },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const texto = await r.text();
  let json = null;
  try { json = JSON.parse(texto); } catch { /* corpo sem JSON (NDJSON) */ }
  return { status: r.status, json, texto, cabecalho: (nome) => r.headers.get(nome) };
};

// O pedido do R01 em miniatura: a filial 7, um mês, por RCA.
const pedido = (extra = {}) => ({
  filiais: ["7"],
  inicio: "2026-11-01",
  fim: "2026-11-30",
  tipoAnalise: "faturamento",
  situacaoVenda: [],
  clienteEspecial: "nao",
  fCont: false,
  deduzirDevolucao: true,
  ckt: false,
  tiposCliente: ["F", "J"],
  tiposVenda: [1, 3, 5, 6, 8],
  agrupamentos: ["rca"],
  filtros: {},
  limiteGrafico: 10,
  fornecedorExclusivo: false,
  ...extra,
});

try {
  await new Promise((resolve, reject) => {
    const t = setInterval(() => {
      if (/Now listening on/.test(log)) { clearInterval(t); resolve(); }
    }, 100);
    proc.on("close", () => { clearInterval(t); reject(new Error(`a API não subiu\n${log}`)); });
  });

  const rentab = token();
  const soDre = token({ rotina: ["9815"] });
  const semMatricula = token({ matricula: undefined });

  // ── a trava de acesso: sem a Rentabilidade, 403 em todas as rotas ─────────────────
  const rotas = [
    ["GET", "/api/rentabilidade/opcoes", undefined],
    ["GET", "/api/rentabilidade/busca/rca?q=a", undefined],
    ["POST", "/api/rentabilidade/apuracao", pedido()],
  ];
  for (const [metodo, rota, corpo] of rotas) {
    eq((await chamar(metodo, rota, { corpo })).status, 401, `${metodo} ${rota}: sem token, 401`);
    const r = await chamar(metodo, rota, { corpo, bearer: soDre });
    eq(r.status, 403, `${metodo} ${rota}: quem só tem a DRE (rotina 9815), 403`);
    ok(/não tem acesso a esta rotina/.test(r.json?.mensagem ?? ""), `${rota}: a mensagem do 403 diz o que fazer`);
    eq((await chamar(metodo, rota, { corpo, bearer: semMatricula })).status, 401, `${metodo} ${rota}: token sem matrícula, 401`);
  }

  // ── a trava de filiais ───────────────────────────────────────────────────────────
  const alheia = await chamar("POST", "/api/rentabilidade/apuracao", { corpo: pedido({ filiais: ["7", "25"] }), bearer: rentab });
  eq(alheia.status, 403, "filial fora da sessão: 403");
  ok(/filial 25/.test(alheia.json.mensagem) && !/7,/.test(alheia.json.mensagem), `a mensagem do [FiliaisDaSessao] nomeia só a alheia: ${alheia.json.mensagem}`);
  eq(alheia.cabecalho("content-type")?.startsWith("application/json"), true, "e sai como JSON comum, antes do fluxo");

  // ── a busca ──────────────────────────────────────────────────────────────────────
  const semLupa = await chamar("GET", "/api/rentabilidade/busca/filial?q=7", { bearer: rentab });
  eq(semLupa.status, 404, "dimensão sem lupa: 404");
  ok(/não tem lupa/.test(semLupa.json.mensagem), "com a razão");
  eq((await chamar("GET", "/api/rentabilidade/busca/inventada?q=7", { bearer: rentab })).status, 404, "dimensão inventada: 404");

  const vazia = await chamar("GET", "/api/rentabilidade/busca/rca", { bearer: rentab });
  eq(vazia.status, 200, "termo em branco: 200, sem banco");
  eq(vazia.json.dados, [], "lista vazia");
  const longa = await chamar("GET", `/api/rentabilidade/busca/rca?q=${"a".repeat(101)}`, { bearer: rentab });
  eq(longa.status, 400, "termo com mais de 100 caracteres: 400");

  const buscaSemBanco = await chamar("GET", "/api/rentabilidade/busca/rca?q=ana", { bearer: rentab });
  eq(buscaSemBanco.status, 503, "busca com a base fora do ar: 503, e não 500");
  ok(/Época Distribuição/.test(buscaSemBanco.json.mensagem), "o 503 diz de que base");

  // ── as opções ────────────────────────────────────────────────────────────────────
  const opcoes = await chamar("GET", "/api/rentabilidade/opcoes", { bearer: rentab });
  eq(opcoes.status, 503, "/opcoes lê os acessos no banco: com a base fora do ar, 503 e não 500");
  ok(/Época Distribuição/.test(opcoes.json.mensagem), "e diz de que base");

  // ── a apuração: pedido inválido é 400 com a razão (ESPECIFICACAO §4.3), antes do fluxo ──
  const semPeriodo = await chamar("POST", "/api/rentabilidade/apuracao", { corpo: pedido({ inicio: null, fim: null }), bearer: rentab });
  eq(semPeriodo.status, 400, "sem período: 400");
  ok(/período/.test(semPeriodo.json.mensagem), `com a razão: ${semPeriodo.json?.mensagem}`);
  eq(semPeriodo.cabecalho("content-type")?.startsWith("application/json"), true, "como JSON comum, e não como fluxo");

  const semAgrupamento = await chamar("POST", "/api/rentabilidade/apuracao", { corpo: pedido({ agrupamentos: [] }), bearer: rentab });
  eq(semAgrupamento.status, 400, "sem agrupamento: 400");
  ok(/agrupamento/.test(semAgrupamento.json.mensagem), "com a razão");

  const semCorpo = await fetch(`${API}/api/rentabilidade/apuracao`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${rentab}` },
    body: "",
  });
  eq(semCorpo.status, 400, "corpo vazio: 400");

  // ── a apuração: o pedido bom abre o fluxo; sem banco, termina em falha ─────────────
  const fluxo = await chamar("POST", "/api/rentabilidade/apuracao", { corpo: pedido(), bearer: rentab });
  eq(fluxo.status, 200, "pedido válido: o fluxo começa com 200");
  ok(fluxo.cabecalho("content-type")?.startsWith("application/x-ndjson"), `Content-Type NDJSON: ${fluxo.cabecalho("content-type")}`);
  const cache = fluxo.cabecalho("cache-control") ?? "";
  ok(cache.includes("no-transform") && cache.includes("no-store"), `Cache-Control com no-store e no-transform: ${cache}`);
  if (process.env.RT13_MOSTRAR) console.log(fluxo.texto);
  const pacotes = fluxo.texto.split("\n").filter((l) => l.length > 0).map((l) => JSON.parse(l));
  eq(pacotes.map((p) => p.tipo), ["inicio", "falha"], "o fluxo: inicio e falha, na ordem, um pacote por linha");
  eq(pacotes[0].dados.base, { id: "Epoca", rotulo: "Época Distribuição" }, "o inicio traz a base da sessão");
  ok(/^\d{4}-\d{2}-\d{2}T[\d:.]+-03:00$/.test(pacotes[0].dados.inicio), `e o momento em Brasília: ${pacotes[0].dados.inicio}`);
  ok(/não respondeu/.test(pacotes[1].dados.mensagem) && /Época Distribuição/.test(pacotes[1].dados.mensagem),
    `a falha diz que a base não respondeu: ${pacotes[1].dados.mensagem}`);
  ok(!/127\.0\.0\.1|password|ORA-/i.test(fluxo.texto), "e não vaza host, credencial nem detalhe técnico");
} finally {
  proc.kill();
}

console.log(`rt13 — ${n} conferências, todas passaram.`);
