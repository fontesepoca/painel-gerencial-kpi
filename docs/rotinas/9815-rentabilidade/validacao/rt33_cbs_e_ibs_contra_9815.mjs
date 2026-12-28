/**
 * rt33 — a CBS e o IBS descontados, contra a 9815 (DIVERGENCIAS nº 10). Roda com a regra LIGADA: devolvendo a CBS e o IBS de cada RCA à
 * Receita Líquida e ao Lucro Bruto, sobra o número da exportação dela. Mostra também quanto a regra tirou.
 *
 *   $env:KPI_LOGIN = "<login>"; $env:KPI_SENHA = "<senha>"
 *   node docs/rotinas/9815-rentabilidade/validacao/rt33_cbs_e_ibs_contra_9815.mjs
 *   node docs/rotinas/9815-rentabilidade/validacao/rt33_cbs_e_ibs_contra_9815.mjs --ensaio   confere o próprio script, sem API e sem banco
 *
 * ESTE SCRIPT FALA COM A API REAL, e a API fala com o Oracle da base escolhida. Quem o roda é o Gabriel. É uma apuração só, por RCA, em
 * novembro/2026: a do R01 (filial 7) na Época, e a do R59 (filial 10) com `$env:KPI_BASE = "MinasRural"`. Com a regra desligada, quem
 * compara é o rt14.
 */
import fs from "node:fs";
import path from "node:path";
import { apurar, entrar, s1 } from "./_apurar.mjs";
import { compararResultado, lerCatalogoDeColunas, lerTsv, normalizarRotulo, parseNumero, referenciaDe, textoDaDivergencia } from "./_rt14_comparar.mjs";

const RAIZ = path.resolve(import.meta.dirname, "../../../..");
const [base, cenario, arquivo] = (process.env.KPI_BASE ?? "").toLowerCase() === "minasrural"
  ? ["MinasRural", "R59", "cenarios_minas_rural.json"]
  : ["Epoca", "R01", "cenarios.json"];
const { exportacao } = referenciaDe(path.join(RAIZ, "docs/rotinas/9815-rentabilidade/referencia-oficial"), cenario);
if (!exportacao) { console.error(`Falta o export.tsv do ${cenario}: rode antes o rt00_extrair_referencias.mjs.`); process.exit(2); }
const planilha = lerTsv(fs.readFileSync(exportacao, "utf8"));
const pedido = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, arquivo), "utf8"))[cenario];

/** As que são conta sobre a Receita Líquida ou o Lucro Bruto: mudam junto, e não se comparam com a 9815. */
const DERIVADAS = ["Perc_Part", "PERC_LB", "MKP", "PUNIT_MED", "PUNIT_MED_CX", "LB_DE"];

/** As diferenças, em texto. Vazio: tudo igual. */
function conferir(resultado) {
  const onde = Object.fromEntries(resultado.colunas.map((c, i) => [c.chave, i]));
  const devolver = (linha) => linha.map((v, i) => (i === onde.RECEITA_LIQUIDA || i === onde.LB ? Number(v) + Number(linha[onde.VLCBS_LIQ]) + Number(linha[onde.VLIBS_LIQ]) : v));
  const c = compararResultado(planilha, { ...resultado, linhas: resultado.linhas.map(devolver), rodape: devolver(resultado.rodape) }, ["CODRCA"]);
  const derivadas = new Set(resultado.colunas.filter((x) => DERIVADAS.includes(x.chave)).map((x) => x.rotulo));
  const difs = [
    ...c.falhas, ...c.falta.map((l) => `falta na web: ${l}`), ...c.sobra.map((l) => `a mais na web: ${l}`),
    ...[...c.divergentes, ...c.rodape].filter((d) => !derivadas.has(d.coluna)).map(textoDaDivergencia),
  ];
  // O % LB tem de ser o do lucro e da receita já descontados.
  for (const l of resultado.linhas) {
    const [rl, lb, pct] = [onde.RECEITA_LIQUIDA, onde.LB, onde.PERC_LB].map((i) => Number(l[i]));
    if (rl > 0.0099 && Math.abs(pct - (100 * lb) / rl) > 0.0001) difs.push(`RCA ${l[onde.CODRCA]}: % LB ${pct}, e o Lucro Bruto sobre a Receita Líquida dá ${((100 * lb) / rl).toFixed(5)}`);
  }
  return difs;
}

function relatar(difs, linhas) {
  if (difs.length === 0) console.log(`✓ ${linhas} RCAs: devolvidos a CBS e o IBS, a Receita Líquida e o Lucro Bruto são os da 9815, e as outras colunas não mudaram`);
  difs.slice(0, 15).forEach((d) => console.log(`✗ ${d}`));
  if (difs.length > 15) console.log(`  … e mais ${difs.length - 15}`);
}

if (process.argv.includes("--ensaio")) {
  // Um resultado feito da própria exportação, com 0,9% e 0,1% da Receita Bruta descontados, passa; mexido, não.
  const catalogo = lerCatalogoDeColunas(fs.readFileSync(path.join(RAIZ, "api-new-kpi/Application/Features/Rentabilidade/CatalogoDeColunas.cs"), "utf8"));
  const naPlanilha = (c) => planilha.cabecalho.findIndex((t) => normalizarRotulo(t) === normalizarRotulo(c.rotulo));
  const metricas = catalogo.filter((c) => naPlanilha(c) >= 0);
  const colunas = [...["CODRCA", "RCA"].map((chave) => ({ chave, rotulo: chave, tipo: "texto", casas: 0 })), ...metricas,
    ...["VLCBS_LIQ", "VLIBS_LIQ"].map((chave) => ({ chave, rotulo: chave, tipo: "valor", casas: 2 }))];
  const [rb, rl, lb, pct] = ["RECEITA_BRUTA", "RECEITA_LIQUIDA", "LB", "PERC_LB"].map((chave) => colunas.findIndex((c) => c.chave === chave));
  const daLinha = (l) => {
    const linha = [l[1], l[2], ...metricas.map((c) => parseNumero(l[naPlanilha(c)]) ?? 0)];
    const [cbs, ibs] = [0.009 * linha[rb], 0.001 * linha[rb]];
    linha[rl] -= cbs + ibs;
    linha[lb] -= cbs + ibs;
    linha[pct] = linha[rl] === 0 ? 0 : (100 * linha[lb]) / linha[rl];
    return [...linha, cbs, ibs];
  };
  const feito = () => { const todas = planilha.linhas.map(daLinha); return { colunas, linhas: todas.slice(0, -1), rodape: todas.at(-1) }; };
  const casos = [
    ["igual", () => {}, 0],
    ["a receita sem o desconto", (r) => { r.linhas[0][rl] += r.linhas[0].at(-2); }, 2],
    ["o lucro sem o desconto", (r) => { r.linhas[0][lb] += r.linhas[0].at(-1); }, 2],
    ["o % LB da 9815", (r) => { r.linhas[0][pct] = 16.96635; }, 1],
    ["um centavo na receita bruta", (r) => { r.linhas[5][rb] += 0.01; }, 1],
    ["um RCA a menos", (r) => { r.linhas.pop(); }, 1],
    ["o total sem o desconto", (r) => { r.rodape[rl] += r.rodape.at(-2); }, 1],
  ];
  const erros = casos.filter(([nome, mexer, n]) => {
    const r = feito();
    mexer(r);
    const difs = conferir(r);
    if (difs.length !== n) console.log(`✗ ${nome}: ${difs.length} diferença(s), e não ${n}. ${difs.slice(0, 3).join(" | ")}`);
    return difs.length !== n;
  });
  console.log(erros.length ? "✗ rt33, ensaio: o script não confere" : `✓ rt33, ensaio (${cenario}): ${casos.length} casos, ${feito().linhas.length} RCAs na referência`);
  process.exit(erros.length ? 1 : 0);
}

await entrar();
try {
  const { resultado, segundos } = await apurar(pedido);
  console.log(`rt33 — ${cenario}, base ${base}: novembro/2026, filial ${pedido.filiais.join(", ")}, por RCA: ${s1(segundos)} s\n`);
  const total = (chave) => Number(resultado.rodape[resultado.colunas.findIndex((c) => c.chave === chave)]);
  if (!resultado.colunas.some((c) => c.chave === "VLCBS_LIQ")) throw new Error(`a grade veio sem a CBS: a regra está desligada nesta API. Para ligá-la só no terminal dela: $env:Bases__${base}__Regras__DescontaCbsIbs = "true"`);
  const reais = (n) => n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  for (const [nome, chave] of [["CBS Líq.", "VLCBS_LIQ"], ["IBS Líq.", "VLIBS_LIQ"], ["Receita Líq.", "RECEITA_LIQUIDA"], ["Lucro Bruto", "LB"]]) console.log(`${nome.padEnd(13)} ${reais(total(chave)).padStart(16)}`);
  console.log("");
  const difs = conferir(resultado);
  relatar(difs, resultado.linhas.length);
  process.exit(difs.length ? 1 : 0);
} catch (e) {
  console.error(`\n✗ parou: ${e.message}`);
  process.exit(1);
}
