/**
 * rt30 — a contagem e a conta contra a 9815, e o tempo que as contagens custam (ESPECIFICACAO_COLUNAS_CALCULADAS §8).
 *
 *   $env:KPI_LOGIN = "<login>"; $env:KPI_SENHA = "<senha>"
 *   node --experimental-transform-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/9815-rentabilidade/validacao/rt30_contagem_contra_9815.mjs
 *   …rt30_contagem_contra_9815.mjs --tempo          o tempo com e sem Clientes e Mix (5 apurações, uns 5 minutos)
 *   …rt30_contagem_contra_9815.mjs --ensaio         confere o próprio script, sem API e sem banco
 *
 * ESTE SCRIPT FALA COM A API REAL, e a API fala com o Oracle da base escolhida. Quem o roda é o Gabriel. Ele não depende da chave
 * `ColunasCalculadas`: a contagem vai no pedido da apuração.
 *
 * O cenário é o do R63: filial 7, novembro/2026, por RCA. Sem `--tempo` é uma apuração só, com menos de dois minutos.
 */
import fs from "node:fs";
import path from "node:path";
import * as XLSX from "../../../../client-new-kpi/node_modules/xlsx/xlsx.mjs";
import { chaveDaCalculada, comColunasCalculadas } from "../../../../client-new-kpi/lib/rentabilidade/colunasCalculadas.ts";
import { PEDIDO_BASE, apurar, entrar, s1 } from "./_apurar.mjs";
import { emListas, guardado } from "./_linhas.mjs";

XLSX.set_fs(fs);
const NOVEMBRO = { ...PEDIDO_BASE, inicio: "2026-11-01", fim: "2026-11-30" };
const CONTAGENS = ["CODCLI", "CODPROD"];

/** Código do RCA → clientes e mix, da exportação da 9815 com as duas contagens. */
function contagensDaExportacao() {
  const livro = XLSX.readFile(path.resolve(import.meta.dirname, "../referencia-oficial/R63/export.xlsx"));
  const [cabecalho, ...linhas] = XLSX.utils.sheet_to_json(livro.Sheets[livro.SheetNames[0]], { header: 1, raw: true, defval: null });
  const [rca, clientes, mix] = ["CODRCA", "Clientes", "Mix"].map((nome) => cabecalho.indexOf(nome));
  if (rca < 0 || clientes < 0 || mix < 0) throw new Error("a exportação do R63 mudou de colunas");
  return new Map(linhas.filter((l) => l[rca] !== null).map((l) => [String(l[rca]), { clientes: Number(l[clientes]), mix: Number(l[mix]) }]));
}

/** A conta do R56, Receita Líq. − CMV Liq., feita pelo mesmo código da tela. */
const CONTA = {
  disponivel: true,
  colunas: [{ chave: "RECEITA_LIQUIDA", rotulo: "Receita Líq.", precisaDeCusto: false }, { chave: "CMV_LIQ", rotulo: "CMV Liq.", precisaDeCusto: true }],
  contagens: [],
  calculadas: [{
    codigo: 1, nome: "RL - CMV", ativa: true, soNaWeb: false, textoOriginal: null,
    itens: [{ tipo: "coluna", valor: "RECEITA_LIQUIDA" }, { tipo: "operador", valor: "-" }, { tipo: "coluna", valor: "CMV_LIQ" }],
  }],
};

/** As diferenças, em texto. Vazio: tudo igual. */
function conferir(resultado, esperados) {
  const difs = [];
  const indice = (r, chave) => {
    const i = r.colunas.findIndex((c) => c.chave === chave);
    if (i < 0) throw new Error(`o resultado não trouxe ${chave}: a API já tem o código das colunas calculadas, e a sua matrícula o acesso 15?`);
    return i;
  };
  const [rca, clientes, mix] = [indice(resultado, "CODRCA"), indice(resultado, "CONT_CODCLI"), indice(resultado, "CONT_CODPROD")];
  const vistos = new Set();
  for (const l of resultado.linhas) {
    const codigo = String(l[rca]);
    vistos.add(codigo);
    const na9815 = esperados.get(codigo);
    if (!na9815) { difs.push(`RCA ${codigo}: não está na 9815`); continue; }
    if (Number(l[clientes]) !== na9815.clientes) difs.push(`RCA ${codigo}: ${l[clientes]} clientes na web, ${na9815.clientes} na 9815`);
    if (Number(l[mix]) !== na9815.mix) difs.push(`RCA ${codigo}: mix ${l[mix]} na web, ${na9815.mix} na 9815`);
  }
  for (const codigo of esperados.keys()) if (!vistos.has(codigo)) difs.push(`RCA ${codigo}: falta na web`);
  if (resultado.rodape[clientes] !== null || resultado.rodape[mix] !== null) difs.push("a contagem veio com total");

  const comConta = comColunasCalculadas(guardado(resultado), CONTA);
  const [conta, lucro] = [indice(comConta, chaveDaCalculada(1)), indice(comConta, "LB")];
  for (const l of [...emListas(comConta.linhas), comConta.rodape])
    if (Math.abs(Number(l[conta]) - Number(l[lucro])) > 0.005) difs.push(`Receita Líq. − CMV Liq. = ${l[conta]}, e o Lucro Bruto é ${l[lucro]} (${l[rca] ?? "total"})`);
  return difs;
}

function relatar(difs, linhas) {
  if (difs.length === 0) console.log(`✓ ${linhas} RCAs: clientes e mix iguais aos da 9815, e Receita Líq. − CMV Liq. igual ao Lucro Bruto`);
  difs.slice(0, 15).forEach((d) => console.log(`✗ ${d}`));
  if (difs.length > 15) console.log(`  … e mais ${difs.length - 15}`);
}

if (process.argv.includes("--ensaio")) {
  // Um resultado feito da própria exportação passa; com um cliente a mais, um RCA a menos ou o lucro mexido, não.
  const esperados = contagensDaExportacao();
  const colunas = ["CODRCA", "RECEITA_LIQUIDA", "CMV_LIQ", "LB", "CONT_CODCLI", "CONT_CODPROD"].map((chave, i) => ({
    chave, rotulo: chave, tipo: i === 0 ? "texto" : i > 3 ? "quantidade" : "valor", casas: i > 0 && i < 4 ? 2 : 0, explicacao: null,
  }));
  const feito = () => ({ colunas, linhas: [...esperados].map(([c, n]) => [Number(c), 30, 10, 20, n.clientes, n.mix]), rodape: [null, 30, 10, 20, null, null], comparacao: null });
  const casos = [
    ["igual", (r) => r, 0],
    ["um cliente a mais", (r) => { r.linhas[0][4]++; return r; }, 1],
    ["um produto a mais no mix", (r) => { r.linhas[0][5]++; return r; }, 1],
    ["um RCA a menos", (r) => { r.linhas.pop(); return r; }, 1],
    ["o lucro mexido em um centavo", (r) => { r.linhas[3][3] += 0.01; return r; }, 1],
    ["a contagem com total", (r) => { r.rodape[4] = 1; return r; }, 1],
  ];
  const erros = casos.filter(([, mexer, n]) => conferir(mexer(feito()), esperados).length !== n);
  erros.forEach(([nome]) => console.log(`✗ ${nome}`));
  if (esperados.size !== 275) { console.log(`✗ ${esperados.size} RCAs na exportação, e não 275`); erros.push(0); }
  console.log(erros.length ? "✗ rt30, ensaio: o script não confere" : `✓ rt30, ensaio: ${casos.length} casos, ${esperados.size} RCAs na referência`);
  process.exit(erros.length ? 1 : 0);
}

await entrar();
try {
  if (!process.argv.includes("--tempo")) {
    const { resultado, segundos } = await apurar({ ...NOVEMBRO, contagens: CONTAGENS });
    console.log(`rt30 — novembro/2026, filial 7, por RCA, com Clientes e Mix: ${s1(segundos)} s\n`);
    const difs = conferir(resultado, contagensDaExportacao());
    relatar(difs, resultado.linhas.length);
    process.exit(difs.length ? 1 : 0);
  }

  // Ordem espelhada: nem o cache nem a hora favorecem um lado.
  console.log("rt30 — o tempo com e sem Clientes e Mix, novembro/2026, filial 7, por RCA\n");
  const tempos = { sem: [], com: [] }, totais = new Set();
  for (const [nome, lado] of [["aquecimento", null], ["sem", "sem"], ["com", "com"], ["com", "com"], ["sem", "sem"]]) {
    const { resultado, segundos } = await apurar(lado === "com" ? { ...NOVEMBRO, contagens: CONTAGENS } : NOVEMBRO);
    if (lado) tempos[lado].push(segundos);
    totais.add(resultado.rodape[resultado.colunas.findIndex((c) => c.chave === "RECEITA_LIQUIDA")]?.toFixed(2));
    console.log(`${nome.padEnd(12)} ${s1(segundos).padStart(7)} s`);
  }
  if (totais.size !== 1) throw new Error("as passadas deram totais diferentes: os dados mudaram no meio da medição. Rode de novo");
  const media = (l) => l.reduce((s, x) => s + x, 0) / l.length;
  const acrescimo = 100 * (media(tempos.com) / media(tempos.sem) - 1);
  const ruido = Math.max(...Object.values(tempos).map((l) => 100 * (Math.max(...l) / Math.min(...l) - 1)));
  console.log(`\nMédia: ${s1(media(tempos.sem))} s sem, ${s1(media(tempos.com))} s com: ${s1(Math.abs(acrescimo))}% ${acrescimo >= 0 ? "a mais" : "a menos"}. Duas passadas iguais variaram até ${s1(ruido)}%.`);
} catch (e) {
  console.error(`\n✗ parou: ${e.message}`);
  process.exit(1);
}
