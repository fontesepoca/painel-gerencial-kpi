/**
 * rt00 — extrai do monitor da 9815 o SQL de cada cenário, e do .xlsx a grade.
 *
 *   node docs/rotinas/9815-rentabilidade/validacao/rt00_extrair_referencias.mjs
 *
 * Os golden tests leem os .sql gerados aqui. O monitor fica intacto.
 * Os .tsv são gerados e não versionados (.gitignore); o script exige `npm install` em
 * client-new-kpi, de onde importa o xlsx.
 *
 * Cada pasta de `referencia-oficial/` recebe, para cada apuração:
 *   consulta.sql    a consulta principal (começa em `select ''  as Rank`)
 *   percentual.sql  a consulta do %Despesas (começa em `SELECT decode(Sum(NVL(VLVENDA,0)`)
 *   export.tsv      a primeira planilha do .xlsx, uma linha por linha da grade
 *
 * APURAÇÕES EM SÉRIE (ruling do controlador). Onde um cenário teve duas ou mais apurações
 * (R36: data e dia da semana; R37: pedido e NF; R39: cobrança, plano, origem e tipo de venda;
 * R40: CFOP, %ICMS e tributação), o `cenarios.json` ganha uma entrada por apuração (R36a, R36b,
 * R39a…R39d etc.), na ordem em que foram apuradas (a do Timestamp no monitor, ou a dos arquivos
 * R36A_/R36B_). Os arquivos seguem a mesma ordem: as anteriores saem como `consulta_a.sql`,
 * `consulta_b.sql`… (e `percentual_a.sql`, `export_a.tsv`…), e a ÚLTIMA continua em
 * `consulta.sql`, `percentual.sql` e `export.tsv`. O R39 e o R40 têm um monitor só com todas as
 * apurações: a n-ésima consulta principal (por Timestamp) é a da n-ésima entrada. Num monitor com
 * o Apurar clicado duas vezes (R01), vale a última.
 *
 * Fora da lista, de propósito: R08a e R14a (tentativas que saíram com o parâmetro errado), o R19
 * parcial (só a filial 7; vale o R19b, com 7, 12 e 27) e os monitores *_completo e *_erro.
 */
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import * as XLSX from "../../../../client-new-kpi/node_modules/xlsx/xlsx.mjs";

const RAIZ = "docs/rotinas/9815-rentabilidade/referencia-oficial";
const cod = (n) => `R${String(n).padStart(2, "0")}`;
function range(a, b) { return Array.from({ length: b - a + 1 }, (_, i) => a + i); }

/**
 * Uma entrada por cenário/apuração. `monitor` e `export` são os nomes exatos dos arquivos;
 * `indice` escolhe qual apuração do monitor (padrão: a última).
 */
function entradas() {
  const lista = [];
  const simples = [...range(1, 16), ...range(18, 35), ...range(38, 38), ...range(41, 46)];
  for (const n of simples) {
    const r = cod(n);
    if (n === 19) continue;
    lista.push({ chave: r, pasta: r, monitor: `${r}_monitor.txt`, planilha: `${r}_export.xlsx` });
  }
  lista.push({ chave: "R19", pasta: "R19", monitor: "R19b_monitor.txt", planilha: "R19b_export.xlsx" });
  lista.push({ chave: "R36a", pasta: "R36", monitor: "R36A_data_monitor.txt", planilha: "R36A_data_export.xlsx" });
  lista.push({ chave: "R36b", pasta: "R36", monitor: "R36B_diasemana_monitor.txt", planilha: "R36B_diasemana_export.xlsx" });
  lista.push({ chave: "R37a", pasta: "R37", monitor: "R37A_pedido_monitor.txt", planilha: "R37A_pedido_export.xlsx" });
  lista.push({ chave: "R37b", pasta: "R37", monitor: "R37B_nf_monitor.txt", planilha: "R37B_nf_export.xlsx" });
  ["cobranca", "plano", "origem", "tipovenda"].forEach((nome, i) => lista.push({
    chave: `R39${"abcd"[i]}`, pasta: "R39", monitor: "R39_monitor_ABCD.txt", indice: i,
    planilha: `R39${"ABCD"[i]}_${nome}_export.xlsx`,
  }));
  ["cfop", "icms", "tributacao"].forEach((nome, i) => lista.push({
    chave: `R40${"abc"[i]}`, pasta: "R40", monitor: "R40_monitor_ABC.txt", indice: i,
    planilha: `R40${"ABC"[i]}_${nome}_export.xlsx`,
  }));
  lista.push({ chave: "R55", pasta: "R55", monitor: "monitor.txt", planilha: "export.xlsx" });
  lista.push({ chave: "R58", pasta: "R58", monitor: "monitor.txt", planilha: "export.xlsx" });
  // Minas Rural: sem monitor (não funciona na 9815 de lá), só a exportação.
  lista.push({ chave: "R59", pasta: "R59", monitor: "monitor.txt", planilha: "export.xlsx" });
  for (const r of ["R60", "R61", "R62"]) lista.push({ chave: r, pasta: r, monitor: `${r}_monitor.txt`, planilha: `${r}_export.xlsx` });
  return lista;
}

/** Blocos entre separadores "-----" do monitor; devolve o texto SQL de cada um. */
function blocos(texto) {
  return texto.replace(/\r/g, "").split(/^-{20,}$/m).map((b) =>
    b.replace(/^Timestamp:.*$/m, "").split(/^Elapsed time:/m)[0].replace(/^\uFEFF/, "").trim());
}
const ehPrincipal = (b) => /^select\s+''\s+as\s+Rank/i.test(b);
const ehPercentual = (b) => /^SELECT decode\(Sum\(NVL\(VLVENDA,0\)/.test(b);
/**
 * Ruling: os monitores desta pasta são UTF-8 (com BOM), não Latin-1 como o plano supunha ("Terça"
 * sai com os bytes C3 A7). Ler como Latin-1 gravaria "TerÃ§a" nos .sql. Lê-se como UTF-8 estrito
 * e só se cai para Latin-1 se algum arquivo não for UTF-8 válido.
 */
function lerMonitor(arquivo) {
  const bytes = fs.readFileSync(arquivo);
  try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
  catch { return bytes.toString("latin1"); }
}
const sufixo = (i, total) => (i === total - 1 ? "" : `_${"abcdefgh"[i]}`);

// agrupa por pasta, na ordem de declaração, para saber qual é a última de cada pasta
const porPasta = new Map();
for (const e of entradas()) {
  if (!porPasta.has(e.pasta)) porPasta.set(e.pasta, []);
  porPasta.get(e.pasta).push(e);
}

let extraidos = 0, planilhas = 0;
const resumo = [];
for (const [pastaNome, itens] of porPasta) {
  const pasta = path.join(RAIZ, pastaNome);
  assert.ok(fs.existsSync(pasta), `pasta ausente: ${pasta}`);
  itens.forEach((e, i) => {
    const suf = sufixo(i, itens.length);
    let principal, percentual;
    const arquivoMonitor = path.join(pasta, e.monitor);
    if (fs.existsSync(arquivoMonitor)) {
      const todos = blocos(lerMonitor(arquivoMonitor));
      const ps = todos.filter(ehPrincipal), pcs = todos.filter(ehPercentual);
      const idx = e.indice ?? ps.length - 1;
      principal = ps[idx];
      percentual = pcs[e.indice ?? pcs.length - 1];
      if (e.indice !== undefined) assert.equal(ps.length, itens.length, `${e.chave}: o monitor deveria ter ${itens.length} apurações, tem ${ps.length}`);
    }
    if (principal) fs.writeFileSync(path.join(pasta, `consulta${suf}.sql`), principal + "\n", "utf8");
    if (percentual) fs.writeFileSync(path.join(pasta, `percentual${suf}.sql`), percentual + "\n", "utf8");
    const arquivoPlanilha = path.join(pasta, e.planilha);
    let linhas = null;
    if (fs.existsSync(arquivoPlanilha)) {
      const livro = XLSX.read(fs.readFileSync(arquivoPlanilha));
      const folha = livro.Sheets[livro.SheetNames[0]];
      const tsv = XLSX.utils.sheet_to_csv(folha, { FS: "\t", rawNumbers: true });
      fs.writeFileSync(path.join(pasta, `export${suf}.tsv`), tsv, "utf8");
      linhas = tsv.split("\n").length;
      planilhas++;
    }
    const nomes = (n) => `${n}${suf}`;
    console.log(`${e.chave.padEnd(5)} ${nomes("consulta")}.sql ${principal ? "ok" : "—"} · ${nomes("percentual")}.sql ${percentual ? "ok" : "—"} · ${nomes("export")}.tsv ${linhas ? `ok (${linhas} linhas)` : "—"}`);
    resumo.push(e.chave);
    if (principal) extraidos++;
  });
}
assert.ok(extraidos >= 40, `esperava 40+ consultas, extraí ${extraidos}`);
console.log(`\n${extraidos} consultas extraídas, ${planilhas} planilhas, ${resumo.length} cenários`);
