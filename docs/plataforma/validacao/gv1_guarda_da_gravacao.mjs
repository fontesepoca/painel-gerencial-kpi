/**
 * gv1 — o guarda da gravação no banco (08/12/2026).
 *
 *   node docs/plataforma/validacao/gv1_guarda_da_gravacao.mjs
 *
 * Rode da RAIZ do repositório. Não toca no banco: lê os arquivos .cs da API como texto.
 *
 * POR QUE EXISTE. O usuário Oracle da API (EPCTI, desde 08/12/2026) tem INSERT, UPDATE,
 * DELETE e ALTER em ~1.157 tabelas do Winthor. O banco não impede nada; quem impede é este
 * teste. Ele falha se o código da API:
 *
 *   1. grava (INSERT, UPDATE, DELETE, MERGE) numa tabela que NÃO está na lista oficial;
 *   2. grava uma tabela da lista com uma operação que a lista não libera;
 *   3. grava uma tabela da lista FORA do arquivo de SQL que a lista indica;
 *   4. executa comando de gravação (ExecuteAsync, ExecuteNonQuery…) fora dos repositórios
 *      da lista — os outros repositórios só leem;
 *   5. chama procedure (CALL, BEGIN x(...), CommandType.StoredProcedure) que não está na lista;
 *   6. tem DDL (CREATE/ALTER/DROP/TRUNCATE/GRANT…), EXECUTE IMMEDIATE ou DBMS_SQL;
 *   7. e a própria lista não pode mentir: tabela listada sem gravação no código, ou arquivo
 *      listado que não existe, também falha.
 *
 * A LISTA OFICIAL mora em api-new-kpi/appsettings.json, seção "GravacaoNoBanco" (desde
 * 08/12/2026; antes era uma tabela no GRAVACAO_NO_BANCO.md). Este teste lê DESTE arquivo,
 * o versionado: um appsettings.{Ambiente}.json ou variável de ambiente não libera nada.
 * Gravação nova = objeto novo na lista, com "Aprovado" do Gabriel, seguindo a skill
 * `nova-gravacao`.
 *
 * Antes de varrer o código, o guarda testa A SI MESMO com casos inventados (bloco 1): cada
 * um tem de ser barrado, e os inocentes (comentário, SELECT ... FOR UPDATE) não.
 */
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join, relative } from "node:path";

const RAIZ = process.cwd();
const API = join(RAIZ, "api-new-kpi");
const CONFIG = join(API, "appsettings.json");

if (!existsSync(API) || !existsSync(CONFIG)) {
  console.error("Rode da raiz do repositório (onde ficam api-new-kpi/ e docs/).");
  process.exit(2);
}

// ── A lista oficial ────────────────────────────────────────────────────────────────────

const OPERACOES = ["INSERT", "UPDATE", "DELETE", "MERGE", "EXECUTE"];

/**
 * Lê "GravacaoNoBanco:Objetos" do texto do appsettings.json. Cada objeto precisa de Objeto,
 * Operacoes (só INSERT, UPDATE, DELETE, MERGE, EXECUTE), SqlEm, ExecutadoPor, ChavePorBase e
 * Aprovado. Entrada incompleta é erro: a lista não aceita linha sem dono nem aprovação.
 */
export function lerLista(textoJson) {
  const config = JSON.parse(textoJson.replace(/^﻿/, ""));
  const objetos = config?.GravacaoNoBanco?.Objetos;
  if (!Array.isArray(objetos)) throw new Error('appsettings.json sem "GravacaoNoBanco": { "Objetos": [ ... ] }');
  return objetos.map((o, i) => {
    const onde = `GravacaoNoBanco:Objetos:${i}`;
    for (const campo of ["Objeto", "SqlEm", "ExecutadoPor", "ChavePorBase", "Aprovado"]) {
      if (typeof o?.[campo] !== "string" || o[campo].trim() === "") throw new Error(`${onde}: falta "${campo}"`);
    }
    if (!Array.isArray(o.Operacoes) || o.Operacoes.length === 0) throw new Error(`${onde}: falta "Operacoes"`);
    const operacoes = o.Operacoes.map((x) => String(x).trim().toUpperCase());
    const estranha = operacoes.find((x) => !OPERACOES.includes(x));
    if (estranha) throw new Error(`${onde}: operação "${estranha}" não existe (use ${OPERACOES.join(", ")})`);
    return {
      objeto: o.Objeto.trim().toUpperCase(),
      operacoes,
      sqlEm: o.SqlEm.trim(),
      executadoPor: o.ExecutadoPor.trim(),
    };
  });
}

// ── O que o código faz ─────────────────────────────────────────────────────────────────

/** Tira comentário C# (//, ///, /* *\/) e comentário SQL (--): o guarda olha só o que roda. */
export function semComentarios(texto) {
  return texto
    // O bloco vira espaços, mas as quebras de linha ficam: o número da linha no aviso continua certo.
    .replace(/\/\*[\s\S]*?\*\//g, (bloco) => bloco.replace(/[^\n]/g, " "))
    .split(/\r?\n/)
    .map((l) => l.replace(/\/\/.*$/, "").replace(/--.*$/, ""))
    .join("\n");
}

const NOME = String.raw`([A-Za-z_][\w$#]*(?:\.[A-Za-z_][\w$#]*)?)`;

const GRAVACOES = [
  { op: "INSERT", re: new RegExp(String.raw`\bINSERT\s+INTO\s+${NOME}`, "gi") },
  { op: "UPDATE", re: new RegExp(String.raw`\bUPDATE\s+${NOME}(?:\s+[A-Za-z_]\w*)?\s+SET\b`, "gi") },
  { op: "DELETE", re: new RegExp(String.raw`\bDELETE\s+(?:FROM\s+)?${NOME}`, "gi") },
  { op: "MERGE", re: new RegExp(String.raw`\bMERGE\s+INTO\s+${NOME}`, "gi") },
];

const PROCEDURES = [
  new RegExp(String.raw`\bCALL\s+${NOME}`, "gi"),
  new RegExp(String.raw`\bBEGIN\s+${NOME}\s*\(`, "gi"),
];

const PROIBIDOS = [
  { motivo: "DDL", re: /\b(?:CREATE|ALTER|DROP|TRUNCATE|RENAME|GRANT|REVOKE|COMMENT\s+ON)\s+(?:OR\s+REPLACE\s+)?(?:TABLE|INDEX|VIEW|SEQUENCE|SYNONYM|USER|ROLE|PROCEDURE|FUNCTION|PACKAGE|TRIGGER|TYPE|COLUMN|SELECT|INSERT|UPDATE|DELETE|EXECUTE|ALL)\b/gi },
  { motivo: "SQL montado na hora (EXECUTE IMMEDIATE)", re: /\bEXECUTE\s+IMMEDIATE\b/gi },
  { motivo: "SQL montado na hora (DBMS_SQL)", re: /\bDBMS_SQL\b/gi },
];

/** Métodos que GRAVAM. QueryAsync/QueryFirst… e ExecuteReader são leitura e ficam livres. */
const EXECUCAO = /\b(?:ExecuteAsync|Execute|ExecuteScalarAsync|ExecuteScalar|ExecuteNonQuery|ExecuteNonQueryAsync)\s*[<(]/g;
const PROCEDURE_PELO_DAPPER = /CommandType\.StoredProcedure/g;

function linhaDe(texto, indice) {
  return texto.slice(0, indice).split("\n").length;
}

/**
 * Varre uma lista de arquivos { caminho, texto } contra a lista oficial e devolve as
 * violações, uma frase cada. Vazio = tudo certo.
 */
export function varrer(arquivos, lista) {
  const violacoes = [];
  const porObjeto = new Map(lista.map((l) => [l.objeto, l]));
  const repositoriosQueGravam = new Set(lista.map((l) => l.executadoPor));
  const encontrados = new Set();

  for (const { caminho, texto } of arquivos) {
    const limpo = semComentarios(texto);
    const arquivo = basename(caminho);
    const onde = (i) => `${caminho}:${linhaDe(limpo, i)}`;

    for (const { op, re } of GRAVACOES) {
      for (const m of limpo.matchAll(re)) {
        const objeto = m[1].toUpperCase();
        const item = porObjeto.get(objeto);
        if (!item) {
          violacoes.push(`${onde(m.index)}: ${op} em ${objeto}, que não está na lista oficial`);
        } else if (!item.operacoes.includes(op)) {
          violacoes.push(`${onde(m.index)}: ${op} em ${objeto}, mas a lista só libera ${item.operacoes.join(", ")}`);
        } else if (item.sqlEm !== arquivo) {
          violacoes.push(`${onde(m.index)}: ${op} em ${objeto} fora do arquivo da lista (${item.sqlEm})`);
        } else {
          encontrados.add(objeto);
        }
      }
    }

    for (const re of PROCEDURES) {
      for (const m of limpo.matchAll(re)) {
        const objeto = m[1].toUpperCase();
        const item = porObjeto.get(objeto);
        if (!item || !item.operacoes.includes("EXECUTE")) {
          violacoes.push(`${onde(m.index)}: chamada da procedure ${objeto}, que não está na lista oficial`);
        } else if (item.sqlEm !== arquivo) {
          violacoes.push(`${onde(m.index)}: chamada de ${objeto} fora do arquivo da lista (${item.sqlEm})`);
        } else {
          encontrados.add(objeto);
        }
      }
    }

    for (const { motivo, re } of PROIBIDOS) {
      for (const m of limpo.matchAll(re)) {
        violacoes.push(`${onde(m.index)}: ${motivo} — "${m[0]}" é proibido no código da API`);
      }
    }

    if (!repositoriosQueGravam.has(arquivo)) {
      for (const m of limpo.matchAll(EXECUCAO)) {
        violacoes.push(`${onde(m.index)}: ${m[0].replace(/[<(]$/, "")} fora dos repositórios que gravam — este arquivo só pode ler`);
      }
      for (const m of limpo.matchAll(PROCEDURE_PELO_DAPPER)) {
        violacoes.push(`${onde(m.index)}: CommandType.StoredProcedure fora dos repositórios que gravam`);
      }
    }
  }

  for (const item of lista) {
    if (!encontrados.has(item.objeto)) {
      violacoes.push(`lista oficial: ${item.objeto} está na lista, mas nenhum ${item.operacoes.join("/")} dele foi achado em ${item.sqlEm} — a lista tem de dizer só a verdade`);
    }
  }

  return violacoes;
}

// ── 1. O guarda testa a si mesmo ───────────────────────────────────────────────────────

let n = 0;
const ok = (condicao, oque) => {
  n++;
  assert.ok(condicao, oque);
};

const LISTA_DE_TESTE = [
  { objeto: "TAB_WEB_PREFERENCIA_TELA", operacoes: ["MERGE"], sqlEm: "PreferenciasQueries.cs", executadoPor: "PreferenciasRepository.cs" },
  { objeto: "STP_PERMITIDA", operacoes: ["EXECUTE"], sqlEm: "PreferenciasQueries.cs", executadoPor: "PreferenciasRepository.cs" },
];
const MERGE_BOM = `const string Salvar = """
  MERGE INTO TAB_WEB_PREFERENCIA_TELA P
  USING (SELECT :m AS M FROM DUAL) N ON (P.M = N.M)
   WHEN MATCHED THEN UPDATE SET P.X = 1
   WHEN NOT MATCHED THEN INSERT (M) VALUES (N.M)
  """;
  const string Proc = "CALL STP_PERMITIDA(:p)";`;
const base = [
  { caminho: "Queries/PreferenciasQueries.cs", texto: MERGE_BOM },
  { caminho: "Repositories/PreferenciasRepository.cs", texto: "await conexao.ExecuteAsync(cmd);" },
];
const com = (caminho, texto) => varrer([...base, { caminho, texto }], LISTA_DE_TESTE);
const barra = (caminho, texto, oque) => ok(com(caminho, texto).length > 0, `deveria BARRAR: ${oque}`);
const deixa = (caminho, texto, oque) => {
  const v = com(caminho, texto);
  ok(v.length === 0, `deveria DEIXAR passar: ${oque}\n  ${v.join("\n  ")}`);
};

deixa("Queries/OutraQueries.cs", "SELECT 1 FROM DUAL", "o caso bom de base (MERGE e CALL na lista, no arquivo certo)");
barra("Queries/SimuladorQueries.cs", "UPDATE PCFORNEC SET CODPARCELA = 5 WHERE CODFORNEC = :f", "UPDATE numa PC* fora da lista");
barra("Queries/SimuladorQueries.cs", "update pcfornec f set f.codparcela = 5", "o mesmo, minúsculo e com apelido");
barra("Queries/SimuladorQueries.cs", "UPDATE EPOCA.PCFORNEC SET X = 1", "o mesmo, com o dono na frente");
barra("Queries/SimuladorQueries.cs", "INSERT INTO TAB_LOG_EXEC_ROTINA (A) VALUES (1)", "INSERT fora da lista");
barra("Queries/SimuladorQueries.cs", "DELETE TAB_PRE_PEDIDO_ITEM WHERE X = 1", "DELETE sem FROM, fora da lista");
barra("Queries/SimuladorQueries.cs", "DELETE FROM PCPEDIDO WHERE X = 1", "DELETE com FROM, fora da lista");
barra("Queries/PreferenciasQueries2.cs", "MERGE INTO TAB_WEB_PREFERENCIA_TELA T USING DUAL ON (1=1)", "tabela da lista em OUTRO arquivo");
barra("Queries/PreferenciasQueries.cs", MERGE_BOM + "\nDELETE FROM TAB_WEB_PREFERENCIA_TELA", "operação que a lista não libera");
barra("Repositories/DreGerencialRepository.cs", "await conexao.ExecuteAsync(cmd);", "ExecuteAsync num repositório que só lê");
barra("Repositories/DreGerencialRepository.cs", "conexao.Execute(sql)", "Execute síncrono num repositório que só lê");
barra("Repositories/DreGerencialRepository.cs", "cmd.ExecuteNonQuery();", "ExecuteNonQuery cru num repositório que só lê");
barra("Repositories/DreGerencialRepository.cs", "commandType: CommandType.StoredProcedure", "procedure pelo Dapper num repositório que só lê");
barra("Queries/SimuladorQueries.cs", "CALL STP_VALIDA_CAB_PEDIDO_COMPRA(:p)", "procedure fora da lista");
barra("Queries/SimuladorQueries.cs", "BEGIN STP_QUALQUER(:p); END;", "procedure em bloco anônimo");
barra("Queries/SimuladorQueries.cs", "CREATE SEQUENCE SEQ_X", "DDL: CREATE SEQUENCE");
barra("Queries/SimuladorQueries.cs", "ALTER TABLE PCFORNEC ADD X NUMBER", "DDL: ALTER TABLE");
barra("Queries/SimuladorQueries.cs", "TRUNCATE TABLE TAB_X", "DDL: TRUNCATE");
barra("Queries/SimuladorQueries.cs", "GRANT SELECT ON X TO Y", "GRANT");
barra("Queries/SimuladorQueries.cs", "BEGIN EXECUTE IMMEDIATE :sql; END;", "EXECUTE IMMEDIATE");
deixa("Queries/SimuladorQueries.cs", "// UPDATE PCFORNEC SET CODPARCELA = 5", "o mesmo UPDATE dentro de comentário C#");
deixa("Queries/SimuladorQueries.cs", "/// <para>cai no UPDATE PCFORNEC SET</para>", "comentário de documentação");
deixa("Queries/SimuladorQueries.cs", "SELECT 1 FROM DUAL -- UPDATE PCFORNEC SET X = 1", "comentário SQL");
deixa("Queries/SimuladorQueries.cs", "SELECT * FROM PCEST WHERE X = 1 FOR UPDATE", "SELECT ... FOR UPDATE não é gravação");
deixa("Repositories/DreGerencialRepository.cs", "await conexao.QueryAsync<Linha>(cmd); conexao.ExecuteReaderAsync(cmd);", "leitura livre");
deixa("Controllers/X.cs", "[HttpDelete(\"x\")] public void Delete() {}", "[HttpDelete] não é SQL");
ok(
  varrer([{ caminho: "Queries/PreferenciasQueries.cs", texto: "SELECT 1 FROM DUAL" }], LISTA_DE_TESTE).some((v) => v.startsWith("lista oficial")),
  "deveria BARRAR: lista que diz que grava e o código não grava",
);
const ITEM_OK = { Objeto: "tab_a", Operacoes: ["insert", "UPDATE"], SqlEm: "AQueries.cs", ExecutadoPor: "ARepository.cs", ChavePorBase: "ANoBanco", Aprovado: "Gabriel, 08/12/2026" };
const json = (objetos) => JSON.stringify({ Logging: {}, GravacaoNoBanco: { Objetos: objetos } });
ok(
  lerLista("﻿" + json([ITEM_OK])).every((l) => l.objeto === "TAB_A" && l.operacoes.join() === "INSERT,UPDATE" && l.sqlEm === "AQueries.cs"),
  "lerLista lê o appsettings (com BOM; minúsculas viram maiúsculas)",
);
const recusa = (texto, oque) => {
  n++;
  assert.throws(() => lerLista(texto), undefined, `deveria RECUSAR a lista: ${oque}`);
};
recusa(JSON.stringify({ Logging: {} }), "appsettings sem a seção GravacaoNoBanco");
recusa(json([{ ...ITEM_OK, Aprovado: "" }]), "objeto sem aprovação");
recusa(json([{ ...ITEM_OK, ExecutadoPor: undefined }]), "objeto sem repositório");
recusa(json([{ ...ITEM_OK, Operacoes: ["TRUNCATE"] }]), "operação que não existe");
recusa(json([{ ...ITEM_OK, Operacoes: [] }]), "objeto sem operação");

console.log(`Bloco 1 — o guarda barrou o que devia e deixou o resto: ${n} conferências.`);

// ── 2. O código de verdade ─────────────────────────────────────────────────────────────

function arquivosCs(pasta) {
  const saida = [];
  for (const nome of readdirSync(pasta)) {
    if (nome === "bin" || nome === "obj" || nome.startsWith(".")) continue;
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) saida.push(...arquivosCs(caminho));
    else if (nome.endsWith(".cs")) saida.push(caminho);
  }
  return saida;
}

const lista = lerLista(readFileSync(CONFIG, "utf8"));
const todos = arquivosCs(API);
const nomes = new Set(todos.map((c) => basename(c)));

const problemas = [];
for (const item of lista) {
  if (!nomes.has(item.sqlEm)) problemas.push(`lista oficial: ${item.objeto} aponta para ${item.sqlEm}, que não existe na API`);
  if (!nomes.has(item.executadoPor)) problemas.push(`lista oficial: ${item.objeto} aponta para ${item.executadoPor}, que não existe na API`);
}
problemas.push(
  ...varrer(
    todos.map((c) => ({ caminho: relative(RAIZ, c).replace(/\\/g, "/"), texto: readFileSync(c, "utf8") })),
    lista,
  ),
);

if (problemas.length > 0) {
  console.error(`\nO GUARDA BARROU ${problemas.length} ponto(s) no código da API:\n`);
  for (const p of problemas) console.error(`  ✗ ${p}`);
  console.error("\nGravação nova no banco segue a skill .claude/skills/nova-gravacao e entra na lista 'GravacaoNoBanco' do api-new-kpi/appsettings.json, com aprovação do Gabriel.");
  process.exit(1);
}

console.log(`Bloco 2 — ${todos.length} arquivos .cs da API varridos; ${lista.length} objeto(s) na lista oficial; nenhuma gravação fora dela.`);
