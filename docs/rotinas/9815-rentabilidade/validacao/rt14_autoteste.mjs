/**
 * rt14 — autoteste da lógica de comparação, SEM API e SEM banco (tarefa 14).
 *
 *   node docs/rotinas/9815-rentabilidade/validacao/rt14_autoteste.mjs
 *
 * Prova o que o `rt14_numeros_contra_9815.mjs` vai fazer contra a API real, com os `export.tsv` de verdade
 * (os que o rt00 gera; sem eles, rode o rt00 antes):
 *   1. o parser: pt-BR do rodapé, decimal com ponto, vazio;
 *   2. TODA exportação de cenário contra um "resultado" montado dela mesma deve dar BATE — o que também prova que
 *      cada cabeçalho das planilhas casa com o catálogo de colunas e de dimensões da API (lidos do C#);
 *   3. perturbações no R01 que devem dar DIVERGE com a mensagem certa (linha a menos, linha a mais, valor 0,01 fora,
 *      rodapé errado, coluna-chave ausente) e as que NÃO devem (0,004 de ruído; rótulo Ven./Fat.; coluna só de um lado);
 *   4. os tempos do monitor (R01 tem duas apurações; R39 é um monitor para quatro);
 *   5. os pacotes da apuração, que o `_apurar.mjs` junta para este script e para os outros que chamam a API.
 */
import assert from "node:assert/strict";
import { once } from "node:events";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { juntador } from "./_apurar.mjs";
import {
  colunasChave, colunasDeAgrupamento, compararResultado, descontoQueA9815NaoFaz, lerCatalogoDeColunas, lerDimensoes, lerTsv,
  normalizarChave, normalizarRotulo, parseNumero, referenciaDe, serialParaIso, temposDoMonitor, textoDaDivergencia,
} from "./_rt14_comparar.mjs";

const RAIZ = path.resolve(import.meta.dirname, "../../../..");
const REF = path.join(RAIZ, "docs/rotinas/9815-rentabilidade/referencia-oficial");
const FEATURE = path.join(RAIZ, "api-new-kpi/Application/Features/Rentabilidade");
const cenarios = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "cenarios.json"), "utf8"));
const dimensoes = lerDimensoes(fs.readFileSync(path.join(FEATURE, "CatalogoDeDimensoes.cs"), "utf8"));
const catalogo = lerCatalogoDeColunas(fs.readFileSync(path.join(FEATURE, "CatalogoDeColunas.cs"), "utf8"));

let conferencias = 0;
function confere(condicao, mensagem) {
  conferencias++;
  assert.ok(condicao, mensagem);
}
function igual(real, esperado, mensagem) {
  conferencias++;
  assert.deepEqual(real, esperado, mensagem);
}

// ── 1. o parser e as normalizações ──
igual(parseNumero("7,117"), 7.117, "rodapé pt-BR: 7,117");
igual(parseNumero("1.109,508"), 1109.508, "rodapé pt-BR com milhar: 1.109,508");
igual(parseNumero("100.0001"), 100.0001, "decimal com ponto");
igual(parseNumero("(28,696)"), -28.696, "rodapé entre parênteses é negativo (R05)");
igual(parseNumero("()"), NaN, "parênteses vazios não são número");
igual(parseNumero("38903669.8841"), 38903669.8841, "decimal com ponto, valor grande");
igual(parseNumero(""), null, "vazio é null");
igual(parseNumero("abc"), NaN, "texto não é número: NaN (reprova), nunca 0");
igual(normalizarChave("006890", "CODRCA"), "6890", "código sem zeros à esquerda");
igual(normalizarChave(" 6890 ", "CODRCA"), "6890", "trim");
igual(normalizarChave(12, "PERCICM"), "12", "número do JSON");
igual(normalizarChave("12.0", "PERCICM"), "12", "zero inútil à direita");
igual(normalizarChave("46329", "DATA"), "2026-11-03", "DATA: serial do Excel");
igual(normalizarChave("2026-11-03T00:00:00", "DATA"), "2026-11-03", "DATA: ISO da API");
igual(serialParaIso(46327), "2026-11-01", "serial 46327 = 01/11/2026");
igual(normalizarRotulo("QDE CX Ven."), normalizarRotulo("QDE CX Fat."), "Ven. casa com Fat. (QDE CX)");
igual(normalizarRotulo("QDE Ven."), normalizarRotulo("QDE Fat."), "Ven. casa com Fat. (QDE)");
igual(normalizarRotulo("Pr.Unit"), normalizarRotulo("Preço unit."), "Pr.Unit casa com Preço unit.");
igual(normalizarRotulo("Pr.CX"), normalizarRotulo("Preço caixa"), "Pr.CX casa com Preço caixa");
confere(dimensoes.length === 40, `o catálogo de dimensões deveria ter 40, leu ${dimensoes.length}`);
igual(dimensoes.find((d) => d.chave === "rca").colunas, ["CODRCA", "RCA"], "rca: CODRCA, RCA");
igual(dimensoes.find((d) => d.chave === "icms").colunas, ["PERCICM"], "icms (por constante): PERCICM");
igual(dimensoes.find((d) => d.chave === "data").colunas, ["DATA"], "data (por constante): DATA");
confere(catalogo.length >= 27, `o catálogo de colunas deveria ter 24 + 3, leu ${catalogo.length}`);
igual(catalogo.find((c) => c.chave === "QDECX"), { chave: "QDECX", rotulo: "QDE CX Fat.", tipo: "quantidade", casas: 2 }, "QDECX por constante");
igual(catalogo.find((c) => c.chave === "PzMedio")?.tipo, "dias", "Pz. Médio é dias");

// ── 2. toda exportação contra um resultado montado dela mesma ──

/** Monta o que a API devolveria se acertasse tudo: dimensões como texto, métricas pelo catálogo, rodapé da planilha. */
function resultadoDoTsv(tsv, agrupamentos, rotuloVen) {
  const colsDim = colunasDeAgrupamento(agrupamentos, dimensoes);
  const colunas = [], origem = [];
  const desconhecidas = [];
  tsv.cabecalho.forEach((titulo, h) => {
    if (h === 0 || titulo.trim() === "") return;
    const dim = colsDim.find((c) => c === titulo.trim().toUpperCase() || (c === "CGCENT" && titulo === "CNPJ/CPF"));
    if (dim) { colunas.push({ chave: dim, rotulo: dim, tipo: "texto", casas: 0 }); origem.push(h); return; }
    const m = catalogo.find((c) => normalizarRotulo(c.rotulo) === normalizarRotulo(titulo));
    if (!m) { desconhecidas.push(titulo); return; }
    colunas.push({ ...m, rotulo: rotuloVen ? titulo : m.rotulo });
    origem.push(h);
  });
  const dados = tsv.linhas.filter((l) => l.some((c) => c.trim() !== ""));
  const rodape = dados.pop();
  const valor = (l, k) => {
    const c = colunas[k];
    const t = l[origem[k]] ?? "";
    if (c.tipo === "texto") {
      if (c.chave === "DATA" && /^\d{5}$/.test(t)) return `${serialParaIso(t)}T00:00:00`; // a API manda a data como texto ISO
      return t === "" ? null : t;
    }
    return parseNumero(t);
  };
  return {
    desconhecidas,
    resultado: {
      colunas,
      linhas: dados.map((l) => colunas.map((_, k) => valor(l, k))),
      rodape: colunas.map((c, k) => (c.tipo === "texto" ? null : valor(rodape, k))),
    },
  };
}

let planilhas = 0, linhasTotais = 0;
for (const [chave, corpo] of Object.entries(cenarios)) {
  const ref = referenciaDe(REF, chave);
  if (!ref.exportacao) { console.log(`  (sem export.tsv: ${chave})`); continue; }
  const tsv = lerTsv(fs.readFileSync(ref.exportacao, "utf8"));
  const { resultado, desconhecidas } = resultadoDoTsv(tsv, corpo.agrupamentos, false);
  igual(desconhecidas, [], `${chave}: cabeçalho fora do catálogo: ${desconhecidas.join(", ")}`);
  const r = compararResultado(tsv, resultado, colunasChave(corpo.agrupamentos, dimensoes));
  const detalhe = [...r.falhas, ...r.falta, ...r.sobra, ...r.divergentes.slice(0, 3).map(textoDaDivergencia), ...r.rodape.map(textoDaDivergencia)].join(" | ");
  confere(r.status === "BATE", `${chave}: deveria dar BATE contra si mesmo: ${detalhe}`);
  confere(r.linhasRef === resultado.linhas.length && r.comparadas === r.linhasRef, `${chave}: nem todas as linhas foram comparadas (${r.comparadas}/${r.linhasRef})`);
  planilhas++;
  linhasTotais += r.linhasRef;
}
console.log(`  ✓ ${planilhas} planilhas, ${linhasTotais} linhas: cada uma bate com o resultado montado dela mesma`);

// ── 3. perturbações no R01 ──
const r01 = cenarios.R01;
const tsv01 = lerTsv(fs.readFileSync(referenciaDe(REF, "R01").exportacao, "utf8"));
const chaves01 = colunasChave(r01.agrupamentos, dimensoes);
const novo = () => structuredClone(resultadoDoTsv(tsv01, r01.agrupamentos, false).resultado);
const compara = (resultado, tsv = tsv01) => compararResultado(tsv, resultado, chaves01);
const col = (res, rotulo) => res.colunas.findIndex((c) => c.rotulo === rotulo);

{
  const base = novo();
  confere(base.linhas.length === 275, `o R01 tem 275 RCAs, a montagem deu ${base.linhas.length}`);
  igual(compara(base).status, "BATE", "R01 puro: BATE");

  // ruído de 0,004 (abaixo do meio centavo) não é divergência
  const ruido = novo();
  ruido.linhas[2][col(ruido, "Receita Bruta")] += 0.004;
  igual(compara(ruido).status, "BATE", "0,004 de ruído num valor: BATE");

  // um valor 0,01 fora
  const fora = novo();
  const iRb = col(fora, "Receita Bruta");
  const original = fora.linhas[2][iRb];
  fora.linhas[2][iRb] = original + 0.01;
  const r = compara(fora);
  igual(r.status, "DIVERGE", "valor 0,01 fora: DIVERGE");
  igual(r.divergentes.length, 1, "valor 0,01 fora: uma célula só");
  igual(r.divergentes[0].coluna, "Receita Bruta", "valor 0,01 fora: a coluna certa");
  const msg = textoDaDivergencia(r.divergentes[0]);
  confere(msg.startsWith("6892 — GABRIEL LUCCA  DE SOUZA - DIS.CAPIT · Receita Bruta: web 1116058.1110"), `mensagem da divergência: ${msg}`);
  confere(msg.includes("9815 1116058.1010") && msg.includes("dif 0.0100"), `mensagem da divergência: ${msg}`);

  // percentual: meia unidade da 3ª casa
  const perc = novo();
  const iPerc = col(perc, "% LB");
  perc.linhas[0][iPerc] += 0.0004;
  igual(compara(perc).status, "BATE", "0,0004 num percentual (3 casas): BATE");
  perc.linhas[0][iPerc] += 0.0004; // 0,0008 acima
  igual(compara(perc).status, "DIVERGE", "0,0008 num percentual (3 casas): DIVERGE");

  // uma linha a menos na web
  const menos = novo();
  const tirada = menos.linhas.splice(3, 1)[0];
  const rm = compara(menos);
  igual(rm.status, "DIVERGE", "linha a menos: DIVERGE");
  igual(rm.falta, ["6561 — FRANCINEIA GOMES LIMA - DIST. CAPITAL"], "linha a menos: lista código e nome");
  igual(rm.sobra, [], "linha a menos: nada sobra");
  confere(tirada[0] === "6561", "a linha tirada foi a 6561");

  // uma linha a mais na web
  const mais = novo();
  const extra = [...mais.linhas[0]];
  extra[0] = "9999999"; extra[1] = "RCA INVENTADO";
  mais.linhas.push(extra);
  const rx = compara(mais);
  igual(rx.status, "DIVERGE", "linha a mais: DIVERGE");
  igual(rx.sobra, ["9999999 — RCA INVENTADO"], "linha a mais: lista código e nome");

  // rodapé errado (a web calcula; %P.RL é a soma das linhas)
  const rod = novo();
  rod.rodape[col(rod, "Receita Bruta")] += 1;
  const rr = compara(rod);
  igual(rr.status, "DIVERGE", "rodapé errado: DIVERGE");
  igual(rr.rodape.map((d) => d.coluna), ["Receita Bruta"], "rodapé errado: a coluna certa");
  confere(textoDaDivergencia(rr.rodape[0]).startsWith("RODAPÉ · Receita Bruta: web 38903670.8841"), "rodapé errado: mensagem");
  igual(rr.divergentes.length, 0, "rodapé errado: as linhas continuam batendo");

  // o rodapé pt-BR do %MKP (1.109,508) é lido como 1109,508
  const mkp = novo();
  igual(mkp.rodape[col(mkp, "% MKP")], 1109.508, "rodapé do %MKP lido como 1109,508");
  mkp.rodape[col(mkp, "% MKP")] = 1109.52;
  igual(compara(mkp).rodape.map((d) => d.coluna), ["% MKP"], "rodapé do %MKP 0,012 fora: DIVERGE");

  // coluna-chave ausente
  const semChave = novo();
  semChave.colunas.splice(0, 1);
  semChave.linhas.forEach((l) => l.splice(0, 1));
  semChave.rodape.splice(0, 1);
  const rc = compara(semChave);
  igual(rc.status, "DIVERGE", "sem a coluna do código: DIVERGE");
  confere(rc.falhas[0].includes("CODRCA"), "sem a coluna do código: a mensagem diz qual");

  // coluna só de um lado: lista e não quebra
  const semPz = novo();
  const iPz = col(semPz, "Pz. Médio");
  semPz.colunas.splice(iPz, 1);
  semPz.linhas.forEach((l) => l.splice(iPz, 1));
  semPz.rodape.splice(iPz, 1);
  const rp = compara(semPz);
  igual(rp.status, "DIVERGE", "web sem uma coluna numérica da planilha: DIVERGE");
  igual(rp.falhas, ["coluna numérica só na planilha (a web não a devolve, ou o rótulo mudou): Pz. Médio"], "web sem a coluna: a mensagem nomeia a coluna");
  const extraCol = novo();
  extraCol.colunas.push({ chave: "X", rotulo: "Coluna Nova", tipo: "valor", casas: 2 });
  extraCol.linhas.forEach((l) => l.push(1));
  extraCol.rodape.push(1);
  confere(compara(extraCol).avisos.includes("coluna só na web (a planilha não a tem): Coluna Nova"), "web com coluna a mais: avisa");
  igual(compara(extraCol).status, "BATE", "web com coluna a mais: BATE");

  // o código com zero à esquerda e o nome com espaço sobrando ainda casam
  const zeros = novo();
  zeros.linhas[0][0] = `00${zeros.linhas[0][0]}`;
  igual(compara(zeros).status, "BATE", "código com zeros à esquerda: BATE");
}

// ── as três maneiras de aprovar sem comparar, agora reprovadas (rodada de correção 1) ──
{
  // coluna renomeada na API: o rótulo mudou, a coluna sairia da conferência em silêncio
  const ren = novo();
  ren.colunas[col(ren, "Receita Bruta")].rotulo = "Faturamento Bruto";
  const r = compara(ren);
  igual(r.status, "DIVERGE", "coluna renomeada na API: DIVERGE");
  confere(r.falhas.includes("coluna numérica só na planilha (a web não a devolve, ou o rótulo mudou): Receita Bruta"), `coluna renomeada: mensagem ${r.falhas}`);
  confere(r.avisos.includes("coluna só na web (a planilha não a tem): Faturamento Bruto"), "coluna renomeada: a de fora aparece como aviso");

  // zero linhas dos dois lados
  const vazioTsv = { cabecalho: tsv01.cabecalho, linhas: [] };
  const vazioWeb = novo();
  vazioWeb.linhas = [];
  const rv = compara(vazioWeb, vazioTsv);
  igual(rv.status, "VAZIO", "zero linhas dos dois lados: VAZIO");
  confere(rv.falhas.includes("zero linhas nos dois lados: nada foi comparado"), "zero linhas: a mensagem");
  // só o rodapé na planilha e nenhuma linha na web também é vazio de dados, mas com o rodapé ainda conferido
  const soRodape = { cabecalho: tsv01.cabecalho, linhas: [tsv01.linhas[tsv01.linhas.length - 1]] };
  igual(compara(vazioWeb, soRodape).status, "VAZIO", "só o rodapé, sem linhas: VAZIO");

  // planilha sem a linha de rodapé
  const semRod = { cabecalho: tsv01.cabecalho, linhas: tsv01.linhas.slice(0, -1) };
  const rs = compara(novo(), semRod);
  igual(rs.status, "DIVERGE", "TSV sem rodapé: DIVERGE");
  confere(rs.falhas.some((f) => f.startsWith("a planilha não termina com a linha de rodapé")), `TSV sem rodapé: ${rs.falhas}`);

  // célula "abc" (planilha e web): não vira 0
  const iRb = tsv01.cabecalho.indexOf("Receita Bruta");
  const suja = { cabecalho: tsv01.cabecalho, linhas: tsv01.linhas.map((l) => [...l]) };
  suja.linhas[2][iRb] = "abc";
  const rt = compara(novo(), suja);
  igual(rt.status, "DIVERGE", 'célula "abc" na planilha: DIVERGE');
  igual(rt.divergentes.length, 1, 'célula "abc": uma célula só');
  confere(textoDaDivergencia(rt.divergentes[0]).includes('9815 (não numérico: "abc")'), `célula abc: ${textoDaDivergencia(rt.divergentes[0])}`);
  const sujaWeb = novo();
  sujaWeb.linhas[2][col(sujaWeb, "Receita Bruta")] = "abc";
  const rw = compara(sujaWeb);
  igual(rw.status, "DIVERGE", 'célula "abc" na web: DIVERGE');
  confere(textoDaDivergencia(rw.divergentes[0]).includes('web (não numérico: "abc")'), "célula abc na web: a mensagem");
  // e no rodapé
  const rodSujo = novo();
  rodSujo.rodape[col(rodSujo, "Receita Bruta")] = "abc";
  igual(compara(rodSujo).rodape.length, 1, 'rodapé "abc": reprova');

  // uma planilha só com texto numa coluna de texto não vira falha (aviso)
  const so = { cabecalho: [...tsv01.cabecalho, "Observação"], linhas: tsv01.linhas.map((l) => [...l, l.some((c) => c) ? "x" : ""]) };
  const ro = compara(novo(), so);
  igual(ro.status, "BATE", "coluna de TEXTO só na planilha: só aviso");
  confere(ro.avisos.includes("coluna de texto só na planilha (a web não a devolve): Observação"), "coluna de texto: aviso");
  // sem nenhuma métrica casada
  const semMet = novo();
  semMet.colunas = semMet.colunas.slice(0, 2); semMet.linhas = semMet.linhas.map((l) => l.slice(0, 2)); semMet.rodape = semMet.rodape.slice(0, 2);
  confere(compara(semMet).falhas.includes("nenhuma coluna numérica casou entre a planilha e a web: nada foi comparado"), "sem métrica casada: falha");
}

// rótulo Ven.: o R02 (VENDA) vem da planilha com "Ven."; a web do tipo venda também; e a planilha "Ven." casa com a "Fat." do catálogo
{
  const r02 = cenarios.R02;
  const tsv02 = lerTsv(fs.readFileSync(referenciaDe(REF, "R02").exportacao, "utf8"));
  confere(tsv02.cabecalho.includes("QDE CX Ven.") && tsv02.cabecalho.includes("QDE Ven."), "o R02 tem mesmo os rótulos Ven.");
  const { resultado } = resultadoDoTsv(tsv02, r02.agrupamentos, true);
  confere(resultado.colunas.some((c) => c.rotulo === "QDE CX Ven."), "a montagem do R02 usa Ven.");
  igual(compararResultado(tsv02, resultado, colunasChave(r02.agrupamentos, dimensoes)).status, "BATE", "R02: web Ven. × planilha Ven.: BATE");
  const comFat = resultadoDoTsv(tsv02, r02.agrupamentos, false).resultado;
  confere(comFat.colunas.some((c) => c.rotulo === "QDE CX Fat."), "a montagem sem Ven. usa Fat.");
  const rf = compararResultado(tsv02, comFat, colunasChave(r02.agrupamentos, dimensoes));
  igual(rf.status, "BATE", "R02: web Fat. × planilha Ven.: BATE (o rótulo que varia casa)");
  igual(rf.avisos.filter((a) => a.startsWith("coluna só")), [], "R02: rótulo Ven./Fat. não vira coluna só de um lado");
}

// chave repetida avisa; R38 tem uma linha de total SEM código no topo e o rodapé no fim
{
  const r38 = cenarios.R38;
  const tsv38 = lerTsv(fs.readFileSync(referenciaDe(REF, "R38").exportacao, "utf8"));
  const { resultado } = resultadoDoTsv(tsv38, r38.agrupamentos, false);
  const r = compararResultado(tsv38, resultado, colunasChave(r38.agrupamentos, dimensoes));
  igual(r.status, "BATE", "R38 (linha sem código no topo): BATE");
  const repetida = structuredClone(resultado);
  repetida.linhas.push([...repetida.linhas[1]]);
  const rr = compararResultado(tsv38, repetida, colunasChave(r38.agrupamentos, dimensoes));
  confere(rr.avisos.some((a) => a.startsWith("chave repetida na web")) && rr.sobra.length === 1, "chave repetida: avisa e conta a sobra");
}

// ── 3b. a base que desconta a CBS e o IBS não se compara com a 9815 (DIVERGENCIAS nº 10) ──
confere(descontoQueA9815NaoFaz([...catalogo, { chave: "VLCBS_LIQ" }])?.includes("DescontaCbsIbs"), "com a CBS na grade: avisa, e diz a chave a desligar");
{
  const antes = process.env.KPI_BASE;
  const chaveDe = (base) => { if (base) process.env.KPI_BASE = base; else delete process.env.KPI_BASE; return descontoQueA9815NaoFaz([{ chave: "VLCBS_LIQ" }]).match(/Bases__(\w+?)__/)?.[1]; };
  confere(chaveDe(null) === "Epoca" && chaveDe("MinasRural") === "MinasRural", "e a chave é a da base em teste: Época sem KPI_BASE, Minas Rural com ela");
  if (antes === undefined) delete process.env.KPI_BASE; else process.env.KPI_BASE = antes;
}
igual(descontoQueA9815NaoFaz(catalogo), null, "sem ela, compara");

// ── 3c. os pacotes da apuração, juntados (ESPECIFICACAO_MUITAS_LINHAS §4.2) ──
{
  const { colunas, linhas, rodape } = novo();
  const inteiro = { colunas, percentualDespesas: 33.516, linhas, rodape, comparacao: null };
  const juntar = (quantidade, comparado) => {
    const blocos = [0, 100, 200].map((de) => ({ linhas: linhas.slice(de, de + 100), comparado: comparado?.linhas.slice(de, de + 100) ?? null }));
    const um = juntador();
    return [
      { tipo: "inicio", dados: {} },
      { tipo: "cabecalho", dados: { colunas, percentualDespesas: 33.516, total: null, comparacao: comparado ? { percentualDespesas: 31.2 } : null } },
      { tipo: "aguarde", dados: { segundos: 15 } },
      ...blocos.map((dados) => ({ tipo: "linhas", dados })),
      { tipo: "fim", dados: { quantidade, rodape, rodapeDoComparado: comparado?.rodape ?? null } },
    ].map(um);
  };
  const respostas = juntar(275);
  igual(respostas.slice(0, -1), [null, null, null, null, null, null], "antes do fim, nada");
  igual(respostas.at(-1), inteiro, "275 linhas em três blocos: o resultado inteiro, na ordem");
  const comparado = { linhas: linhas.map((l) => l.slice(2).reverse()), rodape: rodape.slice(2) };
  igual(juntar(275, comparado).at(-1), { ...inteiro, comparacao: { percentualDespesas: 31.2, ...comparado } }, "e as métricas do comparado, na mesma ordem");
  assert.throws(() => juntar(276), /o fim diz 276 linhas, e vieram 275/, "faltou um bloco: não passa por resultado");
  conferencias++;

  // Uma API de mentira que cai depois do primeiro bloco: o script para na hora, em vez de esperar os 20 minutos.
  const servidor = http.createServer((pedido, resposta) => {
    if (pedido.url === "/api/auth/login") return resposta.end(JSON.stringify({ dados: { token: "ensaio" } }));
    resposta.write(`${JSON.stringify({ tipo: "linhas", dados: { linhas: [[1]], comparado: null } })}\n`, () => resposta.destroy());
  }).listen(0, "127.0.0.1");
  await once(servidor, "listening");
  Object.assign(process.env, { API_URL: `http://127.0.0.1:${servidor.address().port}`, KPI_LOGIN: "ensaio", KPI_SENHA: "ensaio" });
  const { apurar, entrar } = await import("./_apurar.mjs?caiu");
  await entrar();
  const erro = await Promise.race([apurar({}).catch((e) => e.message), new Promise((r) => { setTimeout(r, 5_000, "continuou esperando"); })]);
  igual(erro, "a conexão caiu no meio da resposta", "a conexão cortada no meio");
  servidor.close();
}

// ── 4. o monitor ──
{
  const t = (r, indice) => temposDoMonitor(fs.readFileSync(r, "utf8"), indice);
  const r01 = referenciaDe(REF, "R01");
  igual(path.basename(r01.monitor), "R01_monitor.txt", "monitor do R01");
  igual(t(r01.monitor), { principal: 51.092, percentual: 12.929, apuracoes: 2 }, "R01: vale a última das duas apurações");
  const c = referenciaDe(REF, "R39c");
  igual([path.basename(c.monitor), c.indice, path.basename(c.exportacao)], ["R39_monitor_ABCD.txt", 2, "export_c.tsv"], "R39c: monitor único, 3ª apuração, export_c.tsv");
  igual(t(c.monitor, c.indice), { principal: 112.158, percentual: 9.384, apuracoes: 4 }, "R39c: a 3ª apuração");
  const d = referenciaDe(REF, "R39d");
  igual(path.basename(d.exportacao), "export.tsv", "R39d: a última da série é export.tsv");
  const a36 = referenciaDe(REF, "R36a");
  igual([path.basename(a36.monitor), path.basename(a36.exportacao)], ["R36A_data_monitor.txt", "export_a.tsv"], "R36a");
  const r19 = referenciaDe(REF, "R19");
  igual(path.basename(r19.monitor), "R19b_monitor.txt", "R19 usa o monitor do R19b");
  igual(t(r19.monitor), { principal: 121.849, percentual: 17.471, apuracoes: 1 }, "R19: tempos");
  igual(t(referenciaDe(REF, "R58").monitor), { principal: 307.57, percentual: 33.11, apuracoes: 1 }, "R58: tempos");
  igual(referenciaDe(REF, "R43").exportacao, null, "R43 não tem export.tsv");
}

console.log(`rt14_autoteste: ${conferencias} conferências, todas passaram.`);
