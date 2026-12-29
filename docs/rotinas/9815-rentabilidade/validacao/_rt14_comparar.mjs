/**
 * rt14 — a lógica PURA da homologação: sem rede, sem login, sem banco. Quem a chama com a API é o
 * `rt14_numeros_contra_9815.mjs`; quem a prova sem API é o `rt14_autoteste.mjs`.
 *
 * O que há aqui:
 *   • ler o `export.tsv` (formato do rt00: decimal com ponto nas linhas; o RODAPÉ mistura pt-BR, `7,117` e
 *     `1.109,508`, com ponto, `100.0001`);
 *   • casar os rótulos da planilha com as colunas do resultado da API;
 *   • casar as linhas pela chave do agrupamento (a 1ª coluna de cada dimensão: o código);
 *   • comparar com tolerância e formatar a divergência;
 *   • achar, no monitor da 9815, o `Elapsed time` da consulta principal e do %Desp.
 *
 * COMO A TOLERÂNCIA É DECIDIDA (decisão do controlador): meio centavo (0,005) nos valores, nas quantidades e
 * nos dias; nos percentuais e em toda coluna com 3+ casas, meia unidade da última casa exibida (`Casas` do
 * catálogo: 3 casas → 0,0005). Toda formatação usa `toFixed`, nunca concatenação que trunque (a armadilha do
 * awk da skill conferir-dre).
 */
import fs from "node:fs";
import path from "node:path";

// ───────────────────────── números e texto ─────────────────────────

/**
 * Lê um número da planilha. Vazio → `null`; conteúdo que NÃO é número (`abc`) → `NaN`, e a comparação o reprova:
 * uma célula suja nunca vira 0 em silêncio. Com vírgula é pt-BR (`1.109,508`, `7,117`): o ponto é milhar. Sem vírgula é o
 * decimal com ponto das linhas (`100.0001`). Entre parênteses é negativo, como o Excel formata o rodapé (`(28,696)` = -28,696; R05).
 */
export function parseNumero(texto) {
  if (texto === null || texto === undefined) return null;
  let t = String(texto).trim();
  if (t === "") return null;
  let negativo = false;
  const par = /^\((.*)\)$/.exec(t);
  if (par) { negativo = true; t = par[1].trim(); }
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(t)) return NaN;
  const n = Number(t);
  return Number.isFinite(n) ? (negativo ? -n : n) : NaN;
}

/** Texto de um número, sem truncar e sem notação científica enganosa: `toFixed` com as casas pedidas. */
export function fmt(n, casas) {
  return Number(n).toFixed(casas);
}

const semAcento = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/**
 * Rótulo de coluna de métrica para comparar: minúsculo, sem acento, só letras e dígitos. Dois acertos:
 * `QDE CX Ven.`/`QDE Ven.` valem `…Fat.` (a 9815 troca o rótulo em VENDA e SÓ DEVOLUÇÃO) e os rótulos da
 * web que diferem da planilha de propósito (`Preço unit.`, `Preço caixa`; decisão de 17/12/2026, §10.13)
 * casam com `Pr.Unit` e `Pr.CX`.
 */
export function normalizarRotulo(rotulo) {
  let r = semAcento(String(rotulo)).toLowerCase().replace(/[^a-z0-9]/g, "");
  if (r.startsWith("qde")) r = r.replace(/ven$/, "fat");
  if (r === "prunit") r = "precounit";
  if (r === "prcx") r = "precocaixa";
  return r;
}

/** Nome de coluna de agrupamento para comparar: o da planilha às vezes é o rótulo (`CNPJ/CPF` = `CGCENT`). */
export function normalizarDimensao(nome) {
  const n = String(nome).trim().toUpperCase();
  return n === "CNPJ/CPF" ? "CGCENT" : n;
}

/** Data do Excel (dias desde 30/12/1899) → `AAAA-MM-DD`. */
export function serialParaIso(serial) {
  const d = new Date(Date.UTC(1899, 11, 30) + Number(serial) * 86400000);
  return d.toISOString().slice(0, 10);
}

/**
 * O valor de uma coluna-chave, normalizado para casar os dois lados: trim; número sem zeros à esquerda nem
 * zeros inúteis à direita; DATA em `AAAA-MM-DD` (a planilha traz o serial do Excel, a API traz texto ISO).
 */
export function normalizarChave(valor, coluna) {
  if (valor === null || valor === undefined) return "";
  let t = String(valor).trim().normalize("NFC");
  if (t === "") return "";
  if (coluna === "DATA") {
    if (/^\d{5}$/.test(t)) return serialParaIso(t);
    const iso = /^(\d{4}-\d{2}-\d{2})/.exec(t);
    if (iso) return iso[1];
    const br = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(t);
    if (br) return `${br[3]}-${br[2]}-${br[1]}`;
    return t;
  }
  if (/^[+-]?\d+(\.\d+)?$/.test(t)) {
    const neg = t.startsWith("-");
    let [inteiro, frac = ""] = t.replace(/^[+-]/, "").split(".");
    inteiro = inteiro.replace(/^0+(?=\d)/, "");
    frac = frac.replace(/0+$/, "");
    t = `${neg ? "-" : ""}${inteiro}${frac ? "." + frac : ""}`;
  }
  return t;
}

// ───────────────────────── o TSV ─────────────────────────

/** Separa o TSV em `{ cabecalho, linhas }`; células entre aspas (o `sheet_to_csv` as usa) são desembrulhadas. */
export function lerTsv(texto) {
  const cru = texto.replace(/^\uFEFF/, "").split(/\r?\n/);
  while (cru.length && cru[cru.length - 1] === "") cru.pop();
  const celulas = (linha) =>
    linha.split("\t").map((c) => (c.length >= 2 && c.startsWith('"') && c.endsWith('"') ? c.slice(1, -1).replace(/""/g, '"') : c));
  const [primeira, ...resto] = cru.map(celulas);
  return { cabecalho: primeira ?? [], linhas: resto };
}

// ───────────────────────── o que não se compara ─────────────────────────

/**
 * Por que os números deste resultado não podem ser comparados com os da 9815, ou `null`: a base desconta a CBS e o IBS da Receita
 * Líquida (DIVERGENCIAS nº 10), e a grade traz as colunas dos dois.
 */
export function descontoQueA9815NaoFaz(colunas) {
  if (!colunas.some((c) => c.chave === "VLCBS_LIQ")) return null;
  const base = (process.env.KPI_BASE ?? "").toLowerCase() === "minasrural" ? "MinasRural" : "Epoca";
  return `Esta API desconta a CBS e o IBS da Receita Líquida, o que a 9815 não faz (DIVERGENCIAS nº 10): os números não se comparam.
Suba a API com a regra desligada, só nesse terminal, e rode de novo:
  $env:Bases__${base}__Regras__DescontaCbsIbs = "false"
  dotnet run --urls http://localhost:5207`;
}

// ───────────────────────── os catálogos da API (lidos do C#) ─────────────────────────

/** As constantes `public const string ChaveX = "valor";` de um arquivo C#. */
function constantes(cs) {
  const m = new Map();
  for (const r of cs.matchAll(/const\s+string\s+(\w+)\s*=\s*"([^"]*)"/g)) m.set(r[1], r[2]);
  return m;
}

/**
 * As dimensões de `CatalogoDeDimensoes.cs`, na ordem do catálogo: `{ chave, colunas[] }`. Lê o fonte da API em
 * vez de repetir a lista aqui: a fonte da verdade é uma só, e uma dimensão nova entra sem tocar neste script.
 */
export function lerDimensoes(cs) {
  const c = constantes(cs);
  const dims = [];
  for (const r of cs.matchAll(/\b(?:Sem|Cod|D)\(\s*(?:"(\w+)"|(Chave\w+))\s*,\s*\d+\s*,\s*"[^"]*"\s*,\s*\d+\s*,\s*\[([^\]]*)\]/g)) {
    const chave = r[1] ?? c.get(r[2]);
    if (!chave) throw new Error(`Constante de dimensão desconhecida: ${r[2]}`);
    const colunas = [...r[3].matchAll(/"([^"]+)"/g)].map((x) => x[1]);
    dims.push({ chave, colunas });
  }
  return dims;
}

/**
 * As colunas de métrica de `CatalogoDeColunas.cs`: `{ chave, rotulo, tipo, casas }` (só o autoteste precisa;
 * o rt14 usa as colunas que a própria API devolve).
 */
export function lerCatalogoDeColunas(cs) {
  const c = constantes(cs);
  const nome = (a, b) => a ?? c.get(b);
  const lista = [];
  for (const r of cs.matchAll(/\b(V|P|Q)\(\s*(?:"(\w+)"|(Chave\w+))\s*,\s*"([^"]+)"(?:\s*,\s*(\d+))?/g)) {
    const tipo = { V: "valor", P: "percentual", Q: "quantidade" }[r[1]];
    const casas = r[1] === "V" ? 2 : r[1] === "P" ? 3 : Number(r[5]);
    lista.push({ chave: nome(r[2], r[3]), rotulo: r[4], tipo, casas });
  }
  for (const r of cs.matchAll(/new\(\s*"(\w+)"\s*,\s*"([^"]+)"\s*,\s*TipoDeColuna\.(\w+)\s*,\s*(\d+)/g)) {
    lista.push({ chave: r[1], rotulo: r[2], tipo: r[3].toLowerCase(), casas: Number(r[4]) });
  }
  return lista;
}

/** As colunas que identificam a linha no cenário: a 1ª coluna de cada dimensão pedida (o código). */
export function colunasChave(agrupamentos, dimensoes) {
  return agrupamentos.map((chave) => {
    const d = dimensoes.find((x) => x.chave === chave);
    if (!d) throw new Error(`Dimensão "${chave}" fora do catálogo.`);
    return d.colunas[0];
  });
}

/** Todas as colunas de agrupamento do cenário (código e nome), para o autoteste saber o que é dimensão. */
export function colunasDeAgrupamento(agrupamentos, dimensoes) {
  return agrupamentos.flatMap((chave) => dimensoes.find((x) => x.chave === chave)?.colunas ?? []);
}

// ───────────────────────── a comparação ─────────────────────────

/**
 * As ÚNICAS colunas da planilha que a web não precisa devolver, e por quê:
 *  • `Rank` (1ª coluna): a posição na grade; a tela a calcula pela ordem atual (ESPECIFICACAO §4.2, "Sem o Rank");
 *  • coluna sem cabeçalho: o separador vazio que o Excel exporta, sem dado.
 * Qualquer outra coluna NUMÉRICA da planilha sem par na web reprova o cenário (o rótulo mudou ou a coluna sumiu).
 * Se uma coluna da 9815 não vier da web de propósito, entre aqui, nomeada e justificada.
 */
const COLUNAS_IGNORADAS = new Set(["rank"]);
const SEM_CABECALHO = (titulo) => titulo.trim() === "";

/** Tolerância de uma coluna: meia unidade da última casa quando há 3+ casas, senão meio centavo. */
export function tolerancia(coluna) {
  return coluna.casas >= 3 ? 0.5 * 10 ** -coluna.casas : 0.005;
}

const EPS = 1e-9;

/** O valor da API como número: `null` se vazio, `NaN` se tiver conteúdo que não é número (nunca 0 em silêncio). */
function numeroDaApi(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : NaN;
  if (typeof v === "string") return parseNumero(v);
  return NaN;
}

/**
 * Compara dois números. Devolve `null` se bate, ou a diferença. Vazio de um lado vale 0 (a 9815 deixa em branco o que é zero).
 * `NaN` em qualquer lado (célula não numérica) NUNCA bate: devolve `NaN`, e a divergência é reportada.
 */
function diferenca(web, ref, tol) {
  if (Number.isNaN(web) || Number.isNaN(ref)) return NaN;
  if (web === null && ref === null) return null;
  const a = web ?? 0, b = ref ?? 0;
  const dif = a - b;
  if (Math.abs(dif) <= tol + EPS) return null;
  return dif;
}

/**
 * Compara o `resultado` da API com a planilha da 9815.
 *
 * @param {{cabecalho:string[], linhas:string[][]}} tsv   o `export.tsv` lido por `lerTsv`
 * @param {{colunas:{chave:string,rotulo:string,tipo:string,casas:number}[], linhas:any[][], rodape:any[]}} resultado
 * @param {string[]} colunasDaChave  nomes das colunas-chave (ver `colunasChave`)
 */
export function compararResultado(tsv, resultado, colunasDaChave) {
  const avisos = [];
  const colunas = resultado.colunas;

  // 1. Quem é quem: cada coluna da planilha (menos o Rank e as sem nome) com a sua da API.
  const pares = []; // { h: índice no TSV, a: índice na API, coluna }
  const sobraNaPlanilha = [];
  const usadas = new Set();
  tsv.cabecalho.forEach((titulo, h) => {
    if (h === 0 && COLUNAS_IGNORADAS.has(titulo.trim().toLowerCase())) return;
    if (SEM_CABECALHO(titulo)) return;
    const a = colunas.findIndex((c, i) => !usadas.has(i)
      && (c.tipo === "texto" ? normalizarDimensao(c.chave) === normalizarDimensao(titulo)
        : normalizarRotulo(c.rotulo) === normalizarRotulo(titulo)));
    if (a < 0) { sobraNaPlanilha.push(titulo); return; }
    usadas.add(a);
    pares.push({ h, a, coluna: colunas[a] });
  });
  // Coluna NUMÉRICA só na planilha = falha (não pode sair da conferência em silêncio); de texto, só aviso.
  const falhas = [];
  for (const t of sobraNaPlanilha) {
    const h = tsv.cabecalho.indexOf(t);
    const numerica = tsv.linhas.some((l) => { const n = parseNumero(l[h]); return n !== null && !Number.isNaN(n); });
    if (numerica) falhas.push(`coluna numérica só na planilha (a web não a devolve, ou o rótulo mudou): ${t}`);
    else avisos.push(`coluna de texto só na planilha (a web não a devolve): ${t}`);
  }
  colunas.forEach((c, i) => { if (!usadas.has(i)) avisos.push(`coluna só na web (a planilha não a tem): ${c.rotulo}`); });

  const posChave = colunasDaChave.map((nome) => pares.find((p) => p.coluna.tipo === "texto" && normalizarDimensao(p.coluna.chave) === normalizarDimensao(nome)));
  const faltaChave = colunasDaChave.filter((_, i) => !posChave[i]);
  if (faltaChave.length) {
    falhas.push(`coluna-chave ausente em um dos lados: ${faltaChave.join(", ")}`);
    return { status: "DIVERGE", falhas, avisos, falta: [], sobra: [], divergentes: [], rodape: [], linhasWeb: resultado.linhas.length, linhasRef: 0, comparadas: 0, celulas: 0 };
  }
  const textosNaoChave = pares.filter((p) => p.coluna.tipo === "texto" && !posChave.includes(p));
  const metricas = pares.filter((p) => p.coluna.tipo !== "texto");
  if (metricas.length === 0) falhas.push("nenhuma coluna numérica casou entre a planilha e a web: nada foi comparado");

  // 2. O rodapé é a última linha da planilha, sem código nenhum.
  const linhasTsv = tsv.linhas.filter((l) => l.some((c) => c.trim() !== ""));
  const vazioNaChave = (l) => posChave.every((p) => (l[p.h] ?? "").trim() === "");
  let rodapeTsv = null;
  if (linhasTsv.length && vazioNaChave(linhasTsv[linhasTsv.length - 1])) rodapeTsv = linhasTsv.pop();
  else falhas.push("a planilha não termina com a linha de rodapé (a última linha deveria ter o código vazio): o rodapé não foi conferido");

  // 3. As linhas, pela chave. Chave repetida ganha #2, #3… na ordem em que aparece, nos dois lados.
  const chaveDe = (celula) => posChave.map((p) => normalizarChave(celula(p), p.coluna.chave.toUpperCase()));
  const indexar = (lista, celula, rotuloLado) => {
    const mapa = new Map(), contagem = new Map();
    for (const item of lista) {
      const partes = chaveDe((p) => celula(item, p));
      const base = partes.join("\u001f");
      const n = (contagem.get(base) ?? 0) + 1;
      contagem.set(base, n);
      if (n === 2) avisos.push(`chave repetida na ${rotuloLado}: ${partes.join(" · ") || "(vazia)"} — as repetidas casam pela ordem`);
      mapa.set(n === 1 ? base : `${base}#${n}`, { item, partes });
    }
    return mapa;
  };
  const dasWeb = indexar(resultado.linhas, (l, p) => l[p.a], "web");
  const dasRef = indexar(linhasTsv, (l, p) => l[p.h], "planilha");

  const nomeWeb = (l) => textosNaoChave.map((p) => l[p.a]).filter((x) => x !== null && x !== undefined && String(x).trim() !== "").join(" · ");
  const nomeRef = (l) => textosNaoChave.map((p) => l[p.h]).filter((x) => (x ?? "").trim() !== "").join(" · ");
  const rotuloLinha = (partes, nome) => `${partes.join(" · ") || "(sem código)"}${nome ? ` — ${nome}` : ""}`;

  const falta = [], sobra = [], divergentes = [];
  let comparadas = 0, celulas = 0;
  for (const [k, r] of dasRef) {
    const w = dasWeb.get(k);
    if (!w) { falta.push(rotuloLinha(r.partes, nomeRef(r.item))); continue; }
    comparadas++;
    const rotulo = rotuloLinha(r.partes, nomeRef(r.item));
    for (const p of metricas) {
      celulas++;
      const ref = parseNumero(r.item[p.h]);
      const web = numeroDaApi(w.item[p.a]);
      const dif = diferenca(web, ref, tolerancia(p.coluna));
      if (dif !== null) divergentes.push({ linha: rotulo, coluna: p.coluna.rotulo, web, ref, dif, casas: p.coluna.casas, webBruto: w.item[p.a], refBruto: r.item[p.h] });
    }
    for (const p of textosNaoChave) {
      const ref = normalizarChave(r.item[p.h], "").replace(/\s+/g, " ");
      const web = normalizarChave(w.item[p.a], "").replace(/\s+/g, " ");
      if (ref !== web) avisos.push(`texto diferente em ${rotulo} · ${p.coluna.rotulo}: web "${web}" · 9815 "${ref}"`);
    }
  }
  for (const [k, w] of dasWeb) if (!dasRef.has(k)) sobra.push(rotuloLinha(w.partes, nomeWeb(w.item)));

  // 4. O rodapé.
  const rodape = [];
  if (rodapeTsv) {
    for (const p of metricas) {
      const ref = parseNumero(rodapeTsv[p.h]);
      const web = numeroDaApi(resultado.rodape?.[p.a]);
      const dif = diferenca(web, ref, tolerancia(p.coluna));
      if (dif !== null) rodape.push({ linha: "RODAPÉ", coluna: p.coluna.rotulo, web, ref, dif, casas: p.coluna.casas, webBruto: resultado.rodape?.[p.a], refBruto: rodapeTsv[p.h] });
    }
  }

  const bate = !falhas.length && !falta.length && !sobra.length && !divergentes.length && !rodape.length;
  // Nada para comparar nos dois lados: aprovar seria aprovar o vazio.
  const vazio = comparadas === 0 && linhasTsv.length === 0 && resultado.linhas.length === 0;
  if (vazio) falhas.push("zero linhas nos dois lados: nada foi comparado");
  return { status: vazio ? "VAZIO" : bate ? "BATE" : "DIVERGE", falhas, avisos, falta, sobra, divergentes, rodape, linhasWeb: resultado.linhas.length, linhasRef: linhasTsv.length, comparadas, celulas };
}

/** Uma divergência numérica em uma linha de texto: `RCA 6890 — NOME · Receita Bruta: web 1.00 · 9815 1.01 · dif -0.01`. */
export function textoDaDivergencia(d) {
  const c = Math.max(d.casas, 2) + 2;
  const lado = (n, bruto) => (n === null ? "(vazio)" : Number.isNaN(n) ? `(não numérico: "${bruto}")` : fmt(n, c));
  return `${d.linha} · ${d.coluna}: web ${lado(d.web, d.webBruto)} · 9815 ${lado(d.ref, d.refBruto)} · dif ${Number.isNaN(d.dif) ? "—" : fmt(d.dif, c)}`;
}

// ───────────────────────── os arquivos de referência ─────────────────────────

/** As apurações em série: cada letra é um cenário próprio; o export da ÚLTIMA fica em `export.tsv`. */
export const SERIES = { R36: ["a", "b"], R37: ["a", "b"], R39: ["a", "b", "c", "d"], R40: ["a", "b", "c"] };

/**
 * Onde estão, em `referencia-oficial/`, o export e o monitor de um cenário do `cenarios.json`.
 * Segue o rt00: nas séries, a última letra usa `export.tsv` e as outras `export_<letra>.tsv`; o monitor do R36 e
 * do R37 é um arquivo por apuração (`R36A_…`), o do R39 e do R40 é um só (a n-ésima consulta é a da n-ésima letra).
 */
export function referenciaDe(raiz, chave) {
  const m = /^(R\d+)([a-z])$/.exec(chave);
  const pasta = m ? m[1] : chave;
  const dir = path.join(raiz, pasta);
  const letras = SERIES[pasta];
  const letra = m?.[2];
  let exportacao = "export.tsv";
  if (letra && letras && letra !== letras[letras.length - 1]) exportacao = `export_${letra}.tsv`;

  let monitor = null, indice;
  const existentes = fs.existsSync(dir) ? fs.readdirSync(dir) : [];
  if (letra && (pasta === "R36" || pasta === "R37")) {
    const f = existentes.find((n) => new RegExp(`^${pasta}${letra.toUpperCase()}_.*monitor\\.txt$`, "i").test(n));
    if (f) monitor = path.join(dir, f);
  } else if (letra) {
    const f = existentes.find((n) => new RegExp(`^${pasta}_monitor_[A-Z]+\\.txt$`).test(n));
    if (f) { monitor = path.join(dir, f); indice = letras.indexOf(letra); }
  } else {
    const f = [`${pasta}b_monitor.txt`, `${pasta}_monitor.txt`, "monitor.txt"].find((n) => existentes.includes(n));
    if (f) monitor = path.join(dir, f);
  }
  const arquivo = path.join(dir, exportacao);
  return { exportacao: fs.existsSync(arquivo) ? arquivo : null, monitor, indice };
}

// ───────────────────────── o monitor da 9815 ─────────────────────────

/**
 * O `Elapsed time` (segundos) da consulta principal (`select '' as Rank…`) e da do %Desp (`SELECT decode(Sum(NVL(VLVENDA,0)…`)
 * de uma apuração do monitor. `indice` escolhe a apuração (padrão: a última — num monitor com o Apurar clicado duas vezes,
 * como o do R01, vale a última). Devolve `{ principal, percentual, apuracoes }`; `null` no que não houver.
 */
export function temposDoMonitor(texto, indice) {
  const blocos = texto.replace(/^\uFEFF/, "").replace(/\r/g, "").split(/^-{20,}$/m);
  const principais = [], percentuais = [];
  for (const b of blocos) {
    const e = /^Elapsed time:\s*([\d.,]+)/m.exec(b);
    if (!e) continue;
    const segundos = Number(e[1].replace(",", "."));
    const sql = b.replace(/^Timestamp:.*$/m, "").split(/^Elapsed time:/m)[0].trim();
    if (/^select\s+''\s+as\s+Rank/i.test(sql)) principais.push(segundos);
    else if (/^SELECT decode\(Sum\(NVL\(VLVENDA,0\)/.test(sql)) percentuais.push(segundos);
  }
  const i = indice ?? principais.length - 1;
  const j = indice ?? percentuais.length - 1;
  return { principal: principais[i] ?? null, percentual: percentuais[j] ?? null, apuracoes: principais.length };
}
