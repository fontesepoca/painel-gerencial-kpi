// ============================================================================
// sp6: a consulta PAGINADA do simulador, pela API, com a sessão de quem roda
//
// Desde 24/11/2026 cada página é uma consulta ao Oracle (spec 2026-11-24-simulador-
// paginacao-no-backend). Este script confere, contra o banco de verdade, o que os
// testes sem banco não alcançam:
//   - página 1 e página 2 sem linha repetida entre elas (a ordem é estável);
//   - VÁRIAS FILIAIS (01/12/2026), com "7,27" no 1º argumento: as linhas de cada produto
//     seguidas e na ordem da filial, a página sem cortar produto, cada filial igual a ela mesma
//     consultada sozinha, e a região escolhida recusada;
//   - o total igual ao da consulta inteira de antes (filial 7, região 90: 9.811);
//   - a página 1 começando na classe A;
//   - a busca "VANISH" (32 na medição da sp14), a classe A sozinha (1.102) e uma busca
//     com "%" (texto, não curinga — não pode dar erro);
//   - os códigos do "ver só os simulados" trazendo só esses produtos;
//   - as recusas: página 0, classe "D", busca de 61 caracteres, 501 códigos, fornecedor 0 ou
//     negativo, 51 fornecedores;
//   - vários fornecedores (24/11/2026): com dois ou mais na linha de comando ("234,500"), o
//     total da lista é a soma dos totais de cada um; a lista vazia é recusada (fornecedor obrigatório desde 01/12/2026);
//   - coluna sempre nula ou zero (alias que o Dapper não casou — armadilha 4 da 9815);
//   - a REGIÃO DO VÍNCULO (25/11/2026, spec 2026-11-25-simulador-regiao-pelo-vinculo-do-
//     comprador): a região não vai mais no pedido. A resposta traz `numRegiao`, e ela tem de
//     ser a mesma que `GET /vinculos` dá para a filial. Com uma terceira filial na linha de
//     comando (uma em que você NÃO tem vínculo), confere a recusa com a mensagem.
//
// O total de 9.811 só é conferido quando o vínculo da filial 7 for a região 90 (a medição
// de 24/11). Com outra região, o total é impresso e não comparado.
//
// Grava a união das páginas 1, 2 e 50 em JSON no formato { produtos: [...] }: é a
// entrada da parte 2 da sp8 (o recálculo da tela contra o SQL).
// A credencial vem do ambiente e nunca é impressa:
//
//   node --env-file=.env.validacao \
//     --import ./docs/rotinas/9815-dre-gerencial/validacao/_autenticar.mjs \
//     docs/rotinas/simulador-preco/validacao/sp6_consulta_pela_api.mjs <filiais, ex.: 7 ou 7,27> <fornecedores, ex.: 234,500> [filial sem vínculo]
//
// Os fornecedores são obrigatórios desde 01/12/2026 (antes, "-" era "todos").
// ============================================================================
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { postar } from "../../9815-dre-gerencial/validacao/_postar.mjs";

const API = process.env.API ?? "http://localhost:5207";
// Várias filiais desde 01/12/2026 (spec 2026-12-01-simulador-varias-filiais): "7" ou "7,27".
const [argFiliais, argFornecedores, filialSemVinculo] = process.argv.slice(2);
const filiais = argFiliais ? argFiliais.split(",").map((x) => x.trim()).filter(Boolean) : [];
const codFilial = filiais.join("_");
const fornecedor = argFornecedores && argFornecedores !== "-" ? argFornecedores : undefined;

if (filiais.length === 0 || !fornecedor) {
  console.error("Uso: sp6_consulta_pela_api.mjs <filiais, ex.: 7 ou 7,27> <fornecedores, ex.: 234,500> [filial sem vínculo]");
  process.exit(2);
}

// Sem numRegiao desde 25/11/2026: a API tira a região do vínculo do comprador.
const filtro = {
  filiais,
  fornecedores: fornecedor ? fornecedor.split(",").map(Number) : [],
};

let conferencias = 0;
let falhas = 0;
function ok(condicao, descricao, detalhe = "") {
  conferencias++;
  console.log(`${condicao ? "ok   " : "FALHA"}  ${descricao}${detalhe ? ` — ${detalhe}` : ""}`);
  if (!condicao) falhas++;
}

/** Pede uma página e devolve { pagina, segundos } — ou o envelope de erro em `erro`. */
async function pedir(extra) {
  const inicio = Date.now();
  // O `postar` devolve o envelope já lido: { sucesso, dados, mensagem, erros }.
  const corpo = await postar(`${API}/api/simulador-preco/consulta`, { ...filtro, ...extra });
  const segundos = ((Date.now() - inicio) / 1000).toFixed(1);
  return corpo?.sucesso
    ? { pagina: corpo.dados.pagina, base: corpo.dados.base, regioes: corpo.dados.regioes, totalLinhas: corpo.dados.totalLinhas, segundos }
    : { erro: corpo?.mensagem ?? "sem mensagem", segundos };
}

// A filial entra na chave (01/12/2026): o mesmo produto vem uma vez por filial.
const chave = (p) => `${p.codFilial}@${p.codProd}|${p.codigoTributacao ?? "-"}#${p.ocorrencia}`;
const chaveSemFilial = (p) => `${p.codProd}|${p.codigoTributacao ?? "-"}#${p.ocorrencia}`;

// ── Páginas sem filtro ────────────────────────────────────────────────────────
const p1 = await pedir({ pagina: 1 });
if (p1.erro) {
  console.error(`A página 1 falhou em ${p1.segundos} s: ${p1.erro}`);
  process.exit(1);
}
const regioes = p1.regioes ?? [];
const regiao = regioes.map((r) => `${r.codFilial}:${r.numRegiao}`).join(",");
// Com o fornecedor obrigatório (01/12/2026) a consulta inteira da filial não existe mais, e as
// medições de 24/11 (9.811, VANISH 32, classe A 1.102) deixam de ser conferidas: só impressas.
const ehAMedicao = false;
console.log(`Base: ${p1.base?.rotulo} · filiais:regiões ${regiao} (do vínculo)` +
  (fornecedor ? ` · fornecedores ${fornecedor}` : ""));
console.log(`Página 1: ${p1.segundos} s · ${p1.pagina.itens.length} linhas · ${p1.pagina.totalItens} produtos · ${p1.totalLinhas} linhas no total · ${p1.pagina.totalPaginas} páginas\n`);

const p2 = await pedir({ pagina: 2 });
const p50 = await pedir({ pagina: 50 });
console.log(`Página 2: ${p2.segundos} s · página 50: ${p50.segundos} s`);

// A página é de PRODUTOS (01/12/2026): 100 produtos, com todas as filiais de cada um.
const produtosDaP1 = [...new Set(p1.pagina.itens.map((p) => p.codProd))];
ok(produtosDaP1.length === Math.min(100, p1.pagina.totalItens), "a página 1 tem 100 produtos (ou o total, se menor)",
  `${produtosDaP1.length} produtos em ${p1.pagina.itens.length} linhas`);
ok(p1.totalLinhas >= p1.pagina.totalItens, "totalLinhas ≥ totalItens (produtos)", `${p1.totalLinhas} × ${p1.pagina.totalItens}`);
if (ehAMedicao) ok(p1.pagina.totalItens === 9811, "total = 9.811 (o da consulta inteira, filial 7 região 90)", `veio ${p1.pagina.totalItens}`);
ok(p1.pagina.itens[0]?.classeVenda === "A", "a página 1 começa na classe A", `veio ${p1.pagina.itens[0]?.classeVenda}`);
if (!p2.erro) {
  const naPrimeira = new Set(p1.pagina.itens.map(chave));
  const repetidas = p2.pagina.itens.filter((p) => naPrimeira.has(chave(p)));
  ok(repetidas.length === 0, "nenhuma linha da página 2 repete a página 1", repetidas.map(chave).join(", "));
}
const ocorrencias = p1.pagina.itens.map((p) => p.ocorrencia);
ok(ocorrencias.every((n) => Number.isInteger(n) && n >= 1), "toda linha tem ocorrência ≥ 1 (o Oracle numerou as repetições)");

// ── A região do vínculo (25/11/2026) ─────────────────────────────────────────
ok(regioes.length === filiais.length && regioes.every((r) => Number.isInteger(r.numRegiao) && r.numRegiao > 0),
  "a resposta traz uma região por filial (a do vínculo)", `veio ${regiao}`);
{
  // O `postar` só faz POST; o GET leva o mesmo token que o _autenticar.mjs entrega a ele.
  const token = globalThis.__kpiObterToken ? await globalThis.__kpiObterToken() : null;
  const resposta = await fetch(`${API}/api/simulador-preco/vinculos`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  }).catch(() => null);
  const corpo = resposta ? await resposta.json().catch(() => null) : null;
  if (corpo?.sucesso) {
    for (const r of regioes) {
      const daFilial = corpo.dados.filter((v) => Number(v.codFilial) === Number(r.codFilial));
      ok(daFilial.length === 1 && daFilial[0].numRegiao === r.numRegiao,
        `a região da F${r.codFilial} é a mesma que GET /vinculos dá para ela`,
        JSON.stringify(daFilial));
    }
    console.log(`  vínculos da sessão: ${corpo.dados.map((v) => `${v.codFilial}→${v.numRegiao}`).join(", ")}`);
  } else {
    console.log("  (GET /vinculos não conferido: sem a sessão para o GET; confira na tela)");
  }
}
if (filialSemVinculo) {
  const semVinculo = await pedir({ pagina: 1, filiais: [...filiais, filialSemVinculo] });
  ok(semVinculo.erro?.includes("não tem região vinculada") === true,
    `a filial ${filialSemVinculo}, sem vínculo, é recusada com a mensagem`,
    semVinculo.erro ?? "veio com sucesso");
}

// O fornecedor do produto (spec 2026-11-24-simulador-coluna-codigo-e-fornecedor).
const semFornecedor = p1.pagina.itens.filter((p) => p.codFornec === null || p.codFornec === undefined);
ok(semFornecedor.length === 0, "toda linha da página 1 traz codFornec",
  semFornecedor.map((p) => p.codProd).join(", "));
if (filtro.fornecedores.length > 0) {
  const fora = p1.pagina.itens.filter((p) => !filtro.fornecedores.includes(p.codFornec));
  ok(fora.length === 0, "com filtro de fornecedor, o codFornec de cada linha está na lista",
    fora.map((p) => `${p.codProd}→${p.codFornec}`).join(", "));
}

// A classe de tributação e o CST (spec 2026-11-25-simulador-classe-de-tributacao-e-cst): as duas
// propriedades vêm em toda linha (nulas quando o NCM não tem tributação). A contagem de baixo é o
// sinal do Dapper: se NENHUMA linha com tributação trouxer cClassTrib, desconfie do nome da coluna
// — o Dapper deixa vazio sem erro quando não casa o nome.
// A classe de comissão (SQL v3, 26/11/2026): a propriedade em toda linha.
const semComissao = p1.pagina.itens.filter((p) => !("classeComissao" in p));
ok(semComissao.length === 0, "toda linha da página 1 traz a propriedade classeComissao",
  semComissao.map((p) => p.codProd).join(", "));
const comComissao = p1.pagina.itens.filter((p) => p.classeComissao !== null && p.classeComissao !== undefined);
console.log(`  ${comComissao.length} de ${p1.pagina.itens.length} linhas com classe de comissão` +
  (comComissao.length > 0 ? ` (ex.: ${[...new Set(comComissao.map((p) => p.classeComissao))].slice(0, 5).join(", ")})` : ""));

const semAsChaves = p1.pagina.itens.filter((p) => !("cClassTrib" in p) || !("cst" in p));
ok(semAsChaves.length === 0, "toda linha da página 1 traz as propriedades cClassTrib e cst",
  semAsChaves.map((p) => p.codProd).join(", "));
const comTributacao = p1.pagina.itens.filter((p) => p.codigoTributacao !== null && p.codigoTributacao !== undefined);
const comClasse = comTributacao.filter((p) => p.cClassTrib !== null);
console.log(`  ${comClasse.length} de ${comTributacao.length} linhas com tributação trazem cClassTrib.`);

// ── Filtros ──────────────────────────────────────────────────────────────────
const vanish = await pedir({ pagina: 1, busca: "VANISH" });
ok(!vanish.erro, `busca "VANISH" responde (${vanish.segundos} s)`, vanish.erro ?? `${vanish.pagina?.totalItens} linhas`);
if (ehAMedicao && !vanish.erro) ok(vanish.pagina.totalItens === 32, "busca VANISH = 32 (sp14)", `veio ${vanish.pagina.totalItens}`);

const porCodigo = await pedir({ pagina: 1, busca: String(p1.pagina.itens[0].codProd) });
ok(!porCodigo.erro && porCodigo.pagina.itens.every((p) => p.codProd === p1.pagina.itens[0].codProd),
  "busca pelo código traz só esse produto");

const soA = await pedir({ pagina: 1, classes: ["A"] });
ok(!soA.erro && soA.pagina.itens.every((p) => p.classeVenda === "A"), "classe A sozinha traz só A");
if (ehAMedicao && !soA.erro) ok(soA.pagina.totalItens === 1102, "classe A = 1.102 (sp14)", `veio ${soA.pagina.totalItens}`);

const abc = await pedir({ pagina: 1, classes: ["A", "B", "C"] });
ok(!abc.erro && abc.pagina.totalItens === p1.pagina.totalItens, "A, B e C juntas = sem filtro (mesmo total)");

const porcento = await pedir({ pagina: 1, busca: "50%" });
ok(!porcento.erro, `busca "50%" não dá erro (o % é texto, não curinga)`, porcento.erro ?? `${porcento.pagina.totalItens} linhas`);

const tres = [...new Set(p1.pagina.itens.map((p) => String(p.codProd)))].slice(0, 3);
const soSimulados = await pedir({ pagina: 1, codigos: tres });
ok(!soSimulados.erro && soSimulados.pagina.itens.length > 0 &&
  soSimulados.pagina.itens.every((p) => tres.includes(String(p.codProd))),
  `"só simulados" com ${tres.join(", ")} traz só esses produtos`);

// ── Várias filiais (01/12/2026, spec 2026-12-01-simulador-varias-filiais) ──
if (filiais.length >= 2) {
  // As linhas de um produto vêm SEGUIDAS e na ordem da filial (como número).
  const itens = p1.pagina.itens;
  const separados = produtosDaP1.filter((cod) => {
    const posicoes = itens.flatMap((p, i) => (p.codProd === cod ? [i] : []));
    return posicoes.at(-1) - posicoes[0] + 1 !== posicoes.length;
  });
  ok(separados.length === 0, "as linhas de cada produto vêm seguidas", separados.join(", "));
  const foraDeOrdem = produtosDaP1.filter((cod) => {
    const doProduto = itens.filter((p) => p.codProd === cod).map((p) => Number(p.codFilial));
    return doProduto.some((n, i) => i > 0 && n < doProduto[i - 1]);
  });
  ok(foraDeOrdem.length === 0, "dentro do produto, as filiais vêm em ordem", foraDeOrdem.join(", "));
  ok(new Set(itens.map((p) => String(p.codFilial).trim())).size >= 2, "a página 1 traz mais de uma filial");
  // A página NÃO corta produto: o último produto da página 1 não aparece na 2.
  if (!p2.erro && itens.length > 0) {
    const ultimo = itens.at(-1).codProd;
    ok(!p2.pagina.itens.some((p) => p.codProd === ultimo), "o último produto da página 1 não continua na página 2",
      `produto ${ultimo}`);
  }
  // Cada filial na consulta junta = a mesma filial consultada sozinha (mesma região, mesmos números).
  for (const fil of filiais) {
    const sozinha = await pedir({ pagina: 1, filiais: [fil] });
    if (sozinha.erro) { ok(false, `F${fil} sozinha responde`, sozinha.erro); continue; }
    const porChave = new Map(sozinha.pagina.itens.map((p) => [chaveSemFilial(p), p]));
    const juntas = itens.filter((p) => String(p.codFilial).trim() === fil);
    const comparadas = juntas.filter((p) => porChave.has(chaveSemFilial(p)));
    const diferentes = comparadas.filter((p) => {
      const q = porChave.get(chaveSemFilial(p));
      return ["vlUltPCompra", "custoCalc", "prFuturo", "prFinal", "vlSt", "margem"].some((c) => p[c] !== q[c]);
    });
    ok(comparadas.length > 0 && diferentes.length === 0,
      `F${fil}: as linhas da consulta junta são iguais às da F${fil} sozinha`,
      `${comparadas.length} comparadas, ${diferentes.length} diferentes${diferentes.length ? ": " + diferentes.slice(0, 5).map(chaveSemFilial).join(", ") : ""}`);
    ok(sozinha.regioes?.[0]?.numRegiao === regioes.find((r) => r.codFilial === fil)?.numRegiao,
      `F${fil}: a mesma região sozinha e junta`);
  }
  const escolhida = await pedir({ pagina: 1, numRegiao: regioes[0].numRegiao });
  ok(escolhida.erro === "Com várias filiais, cada uma usa a região do seu vínculo.",
    "região escolhida com várias filiais é recusada", escolhida.erro ?? "foi aceita");
}

// ── Fora de linha (02/12/2026, spec 2026-12-02-simulador-fora-de-linha) ──
{
  const comFl = p1.pagina.itens.filter((p) => p.foraDeLinha === "S");
  ok(comFl.length === 0, "com o padrão (Não), nenhuma linha fora de linha", comFl.map((p) => p.codProd).join(", "));
  ok(p1.pagina.itens.every((p) => p.foraDeLinha === "N"), "toda linha traz foraDeLinha (N no padrão)");
  const sim = await pedir({ pagina: 1, incluirForaDeLinha: true });
  ok(!sim.erro && sim.pagina.totalItens >= p1.pagina.totalItens, "com Sim, o total é ≥ o do padrão",
    sim.erro ?? `Sim ${sim.pagina?.totalItens} × Não ${p1.pagina.totalItens}`);
  const fl = (sim.pagina?.itens ?? []).filter((p) => p.foraDeLinha === "S");
  ok(fl.every((p) => ["CADASTRO", "FILIAL", "CADASTRO E FILIAL"].includes(p.motivoForaDeLinha)),
    "com Sim, toda linha S traz o motivo", fl.filter((p) => !p.motivoForaDeLinha).map((p) => p.codProd).join(", "));
  console.log(`  com Sim: ${fl.length} linha(s) fora de linha na página 1` + (fl.length ? ` (ex.: ${fl.slice(0, 5).map((p) => `${p.codProd} ${p.motivoForaDeLinha}`).join("; ")})` : ""));
}

// ── Vários fornecedores (spec 2026-11-24-simulador-varios-fornecedores) ────
if (filtro.fornecedores.length >= 2) {
  let soma = 0;
  for (const um of filtro.fornecedores) {
    const r = await pedir({ pagina: 1, fornecedores: [um] });
    soma += r.pagina?.totalItens ?? Number.NaN;
  }
  ok(soma === p1.pagina.totalItens, "o total da lista = a soma dos totais de cada fornecedor",
    `lista ${p1.pagina.totalItens}, soma ${soma}`);
}
{
  const vazia = await pedir({ pagina: 1, fornecedores: [] });
  ok(vazia.erro === "Escolha ao menos um fornecedor.", "lista vazia de fornecedores é recusada (obrigatório)", vazia.erro ?? "veio sucesso");
}

// ── Recusas ──────────────────────────────────────────────────────────────────
const recusas = [
  [{ pagina: 0 }, "página 0"],
  [{ pagina: 1, classes: ["D"] }, 'classe "D"'],
  [{ pagina: 1, classes: [] }, "nenhuma classe"],
  [{ pagina: 1, busca: "X".repeat(61) }, "busca de 61 caracteres"],
  [{ pagina: 1, codigos: Array.from({ length: 501 }, (_, i) => String(i + 1)) }, "501 códigos"],
  [{ pagina: 1, codigos: ["12,13"] }, 'código "12,13"'],
  [{ pagina: 1, fornecedores: [0] }, "fornecedor 0"],
  [{ pagina: 1, fornecedores: [-1] }, "fornecedor -1"],
  [{ pagina: 1, fornecedores: Array.from({ length: 51 }, (_, i) => i + 1) }, "51 fornecedores"],
  [{ pagina: 1, filiais: [] }, "nenhuma filial"],
  [{ pagina: 1, filiais: Array.from({ length: 11 }, (_, i) => String(i + 1)) }, "11 filiais"],
];
for (const [extra, nome] of recusas) {
  const r = await pedir(extra);
  ok(Boolean(r.erro), `recusa ${nome}`, r.erro ?? "foi aceito");
}

// ── Coluna sempre nula ou zero ───────────────────────────────────────────────
const todas = [p1, p2, p50].flatMap((r) => r.pagina?.itens ?? []);
if (todas.length > 0) {
  const suspeitas = Object.keys(todas[0]).filter((c) =>
    todas.every((p) => p[c] === null || p[c] === 0 || p[c] === ""),
  );
  console.log(suspeitas.length === 0
    ? "\nNenhuma coluna sempre nula ou zero."
    : `\nSempre nulas ou zero (confira se é o dado ou o mapeamento): ${suspeitas.join(", ")}`);
}

const arquivo = join(tmpdir(), `sp6_${codFilial}_${regiao.replaceAll(/[:,]/g, "-")}${fornecedor ? "_" + fornecedor : ""}.json`);
writeFileSync(arquivo, JSON.stringify({ produtos: todas }, null, 2));
console.log(`\n${todas.length} linhas (páginas 1, 2 e 50) gravadas em ${arquivo}`);

console.log(falhas === 0
  ? `\nsp6: ${conferencias} conferências, todas passaram.`
  : `\nsp6: ${falhas} de ${conferencias} conferências FALHARAM.`);
process.exit(falhas === 0 ? 0 : 1);
