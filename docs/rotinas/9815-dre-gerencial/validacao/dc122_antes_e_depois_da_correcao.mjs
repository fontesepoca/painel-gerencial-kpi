/**
 * dc122 — a correção de DESPESAS FINANCEIRAS e RECEITA VENDA ATIVO não mexe em mais nada
 * (30/12/2026, DIVERGENCIAS.md §28).
 *
 * QUEM RODA É O GABRIEL — o script fala com a API, e a API com o Oracle. São duas rodadas, com
 * as credenciais só na sessão do terminal ($env:KPI_LOGIN e $env:KPI_SENHA):
 *
 *   1. com a API SEM a correção:
 *      node docs/rotinas/9815-dre-gerencial/validacao/dc122_antes_e_depois_da_correcao.mjs antes
 *   2. reinicie a API, já com a correção
 *   3. com a API COM a correção:
 *      node docs/rotinas/9815-dre-gerencial/validacao/dc122_antes_e_depois_da_correcao.mjs depois
 *
 * O QUE ELE ACEITA que mude, e só em C. Custo Principal:
 *   - DESPESAS FINANCEIRAS (8101): uma linha só, com o mesmo valor de antes;
 *   - RECEITA VENDA ATIVO (8501): ganha exatamente a venda medida no banco em 30/12/2026;
 *   - LUCRO LIQUIDO: muda pelas duas coisas acima, e passa a ser igual ao da Conta Gerencial.
 * Qualquer outra diferença é falha: outra linha, outro mês, outra análise, outra ordem.
 *
 * Só uma troca de ordem é aceita, e sai avisada: a das linhas "soltas". A consulta da 9815, que é a
 * nossa, numera os centros na hora (`rownum`), pela ordem do código. Um centro que aparece em mais de
 * um bloco empata consigo mesmo, e o banco troca os números entre as linhas dele. Foi o que a filial 7
 * mostrou em 30/12/2026: a `NÃO USA/NÃO INFORMADO` do fim da lista, zerada, andou uma posição.
 *
 * Para repetir um cenário só, o número dele no fim: "depois 8".
 *
 * Só usa meses fechados: em dezembro os lançamentos ainda entram, e o banco mudaria entre as
 * duas rodadas. Se mudar mesmo assim, a Conta Gerencial muda junto — o código dela não foi
 * tocado —, e o cenário sai como "o banco mudou", e não como defeito.
 *
 * Um pedido por vez, como um usuário: a base é a de produção.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import "./_autenticar.mjs";
import { postar } from "./_postar.mjs";

const API = process.env.API ?? "http://localhost:5207";
const ARQUIVO = path.join(process.env.DC122_PASTA ?? os.tmpdir(), "dc122_antes.json");
const RODADA = process.argv[2];
const SO_O_CENARIO = process.argv[3];

/** `venda`: o que a RECEITA VENDA ATIVO perdia em cada mês, medido no banco em 30/12/2026. */
const CENARIOS = [
  { filiais: ["24", "34"], de: "2026-10-01", ate: "2026-11-30", regime: "competencia", todas: true, venda: { "11/2026": 120074.4 } },
  { filiais: ["28"], de: "2026-07-01", ate: "2026-09-30", regime: "competencia", todas: true, venda: { "07/2026": 215000, "08/2026": 225000, "09/2026": 230000 } },
  { filiais: ["24", "34"], de: "2026-10-01", ate: "2026-10-31", regime: "caixa", venda: {} },
  { filiais: ["25"], de: "2026-03-01", ate: "2026-04-30", regime: "caixa", venda: { "03/2026": 105000, "04/2026": 72500 } },
  { filiais: ["28"], de: "2025-03-01", ate: "2025-03-31", regime: "competencia", venda: { "03/2025": 115000 } },
  { filiais: ["24", "34"], de: "2026-07-01", ate: "2026-09-30", regime: "competencia", venda: {} },
  { filiais: ["7", "12", "25"], de: "2026-06-01", ate: "2026-07-31", regime: "competencia", venda: {} },
  { filiais: ["7"], de: "2026-08-01", ate: "2026-08-31", regime: "caixa", venda: {} },
];

/** O lançamento de R$ 0,01 que criava a segunda linha da DESPESAS FINANCEIRAS. O duplo clique tem de listá-lo. */
const DO_SEGUNDO_LUGAR = { filial: "34", mes: "10/2026", recNum: 20887615 };

const PRINCIPAL = "ccusto-principal";
const CONTROLE = "conta-gerencial";
const NOMES = {
  [PRINCIPAL]: "C. Custo Principal", [CONTROLE]: "Conta Gerencial",
  "grupo-contas": "Grupo de Contas", "centro-custo": "Centro de Custo",
};
const analisesDe = (c) => [PRINCIPAL, CONTROLE, ...(c.todas ? ["grupo-contas", "centro-custo"] : [])];

const reais = (v) => (v ?? 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dia = (iso) => iso.split("-").reverse().join("/");
const nome = (c) => `${c.filiais.join(", ")} · ${dia(c.de)} a ${dia(c.ate)} · ${c.regime === "caixa" ? "caixa" : "competência"}`;
const perto = (a, b, folga = 0.005) => Math.abs((a ?? 0) - (b ?? 0)) <= folga;
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

async function pedir(rota, corpo) {
  for (let vez = 1; ; vez++) {
    let motivo;
    try {
      const r = await postar(`${API}/api/dre-gerencial/${rota}`, corpo);
      if (r?.sucesso) return r.dados;
      motivo = r?.erros?.[0] ?? r?.mensagem ?? "resposta sem sucesso";
    } catch (e) {
      motivo = e.code ? `${e.code} ${e.message}` : e.message;
    }
    // Uma segunda chance: a conexão com o Oracle às vezes cai no meio.
    if (vez === 2) throw new Error(motivo);
    console.log(`          não respondeu (${motivo}); tentando de novo em 5 s`);
    await espera(5000);
  }
}

/** Uma rodada inteira: todos os cenários, análise por análise. */
async function apurarTudo(cenarios, aoReceber) {
  const total = cenarios.reduce((s, c) => s + analisesDe(c).length, 0);
  const saida = [];
  let n = 0;
  for (const c of cenarios) {
    const porAnalise = {};
    for (const analise of analisesDe(c)) {
      const t = Date.now();
      const dados = await pedir("apuracao", {
        filiais: c.filiais, dataInicio: c.de, dataFim: c.ate, regime: c.regime, analise, modo: "meses",
      });
      console.log(`  ${String(++n).padStart(2)}/${total}  ${nome(c)} · ${NOMES[analise]}   ${((Date.now() - t) / 1000).toFixed(1).replace(".", ",")} s`);
      porAnalise[analise] = dados;
      aoReceber?.(c, analise, dados);
    }
    saida.push({ cenario: c, porAnalise });
  }
  return saida;
}

// ── a leitura de uma apuração ────────────────────────────────────────────────────────────────
const VISOES = [["linhas", "todas as baixas"], ["linhasSemEstornos", "sem as estornadas, como a tela abre"]];
const mesesDe = (d) => d.periodos.map((p) => p.mesAno);
const valor = (l, mes) => l?.valores.find((v) => v.mesAno === mes)?.valor ?? 0;
const da = (linhas, chave) => linhas.filter((l) => !l.calculada && l.chave === chave);
const lucro = (linhas) => linhas.find((l) => l.papel === "lucro-liquido");
/** Tudo o que uma linha mostra, para comparar por igualdade. */
const retrato = (l) => JSON.stringify([
  l.chaveOrdem, l.descricao, l.naoSoma, l.calculada, l.detalhe, l.total,
  l.valores.map((v) => [v.mesAno, v.valor, v.provisionado, v.confirmado, v.percentualAv, v.percentualAh]),
]);
const temOsDefeitos = (d) => da(d.linhas, "8101").length > 1;

// ── a comparação ─────────────────────────────────────────────────────────────────────────────
const nomes = (linhas) => linhas.slice(0, 6).map((l) => l.descricao.trim()).join("; ") + (linhas.length > 6 ? ` e mais ${linhas.length - 6}` : "");

/** Um centro tem no máximo três linhas, uma por bloco: o número dele varia até dois, e ainda pode empatar com o vizinho. */
const ANDA_NO_MAXIMO = 3;
/** As linhas que o banco pode numerar de outro jeito: o centro em mais de um bloco, e as que têm o mesmo número. */
function soltas(linhas) {
  const contas = linhas.filter((l) => !l.calculada);
  const repete = (campo, l) => contas.some((x) => x !== l && x[campo] === l[campo]);
  return contas.filter((l) => repete("chave", l) || repete("id", l)).map((l) => l.chaveOrdem);
}

/**
 * A ordem das linhas. As fixas têm de estar iguais; uma solta pode andar um pouco, sem trocar de bloco.
 * O LUCRO LIQUIDO entra: o valor dele pode mudar, o lugar não.
 */
function compararOrdem(antes, depois, podeMudar) {
  const [a, d] = [antes, depois].map((linhas) => linhas.filter((l) => l.calculada || !podeMudar(l)));
  const solta = new Set([...soltas(a), ...soltas(d)]);
  const fixas = (linhas) => linhas.filter((l) => !solta.has(l.chaveOrdem));
  const lugar = (linhas, l) => {
    const acima = fixas(linhas.slice(0, linhas.findIndex((x) => x.chaveOrdem === l.chaveOrdem)));
    return { posicao: acima.length, bloco: acima.findLast((x) => x.calculada)?.chaveOrdem };
  };
  const errada = (l) => {
    const [de, para] = [lugar(a, l), lugar(d, l)];
    return de.bloco !== para.bloco || Math.abs(de.posicao - para.posicao) > ANDA_NO_MAXIMO;
  };
  const antesFixas = fixas(a);
  const fora = [...fixas(d).filter((l, i) => l.chaveOrdem !== antesFixas[i]?.chaveOrdem), ...d.filter((l) => solta.has(l.chaveOrdem) && errada(l))];
  // O aviso só faz sentido quando a ordem está certa e a lista é a mesma.
  const andaram = fora.length || a.length !== d.length ? [] : d.filter((l, i) => l.chaveOrdem !== a[i].chaveOrdem);
  return { fora, andaram };
}

/** As linhas que mudaram entre as duas listas, fora as que podem mudar. A ordem também conta. */
function diferencas(antes, depois, podeMudar) {
  const a = antes.filter((l) => !podeMudar(l));
  const d = depois.filter((l) => !podeMudar(l));
  const achados = [];
  const so = (x, y) => x.filter((l) => !y.some((m) => m.chaveOrdem === l.chaveOrdem));
  const [saiu, entrou] = [so(a, d), so(d, a)];
  if (saiu.length || entrou.length) {
    achados.push(`a lista de linhas mudou (saiu: ${nomes(saiu) || "nada"} · entrou: ${nomes(entrou) || "nada"})`);
  } else {
    const { fora } = compararOrdem(antes, depois, podeMudar);
    if (fora.length) achados.push(`a ordem das linhas mudou: ${nomes(fora)}`);
  }
  for (const l of a) {
    const par = d.find((x) => x.chaveOrdem === l.chaveOrdem);
    if (par && retrato(par) !== retrato(l)) {
      const meses = l.valores.filter((v) => v.valor !== valor(par, v.mesAno))
        .map((v) => `${v.mesAno} de ${reais(v.valor)} para ${reais(valor(par, v.mesAno))}`);
      achados.push(`${l.descricao.trim()}: ${meses.join(", ") || "mudou o detalhe, o percentual ou o provisionado"}`);
    }
  }
  return achados;
}

function conferirPrincipal(c, antes, depois, controle, visao) {
  const falhas = [];
  const notas = [];
  const A = antes[visao], D = depois[visao];
  // Os percentuais do LUCRO LIQUIDO mudam com ele; nenhuma outra linha calculada pode mudar.
  const podeMudar = (l) => (!l.calculada && ["8101", "8501"].includes(l.chave)) || l.papel === "lucro-liquido";
  falhas.push(...diferencas(A, D, podeMudar));

  const fin = [da(A, "8101"), da(D, "8101")];
  const venda = [da(A, "8501"), da(D, "8501")];
  if (fin[0].length > 0 && fin[1].length !== 1) falhas.push(`DESPESAS FINANCEIRAS aparece ${fin[1].length} vezes`);
  if (venda[0].length !== venda[1].length) falhas.push("RECEITA VENDA ATIVO mudou de quantidade de linhas");

  let subiu = 0, entrou = 0, saiu = 0;
  for (const mes of mesesDe(antes)) {
    const custo = valor(fin[0][0], mes);
    if (fin[1].length && !perto(custo, valor(fin[1][0], mes))) {
      falhas.push(`DESPESAS FINANCEIRAS em ${mes}: era ${reais(custo)}, veio ${reais(valor(fin[1][0], mes))}`);
    }
    const ganho = valor(venda[1][0], mes) - valor(venda[0][0], mes);
    const esperado = c.venda[mes] ?? 0;
    if (!perto(ganho, esperado)) {
      falhas.push(`RECEITA VENDA ATIVO em ${mes}: esperava ganhar ${reais(esperado)}, ganhou ${reais(ganho)}`);
    }
    const repetido = custo * Math.max(0, fin[0].length - 1);
    const mudou = valor(lucro(D), mes) - valor(lucro(A), mes);
    // Dois centavos: três parcelas arredondadas cada uma por si.
    if (!perto(mudou, ganho - repetido, 0.02)) {
      falhas.push(`LUCRO LIQUIDO em ${mes}: mudou ${reais(mudou)}, e as duas linhas explicam ${reais(ganho - repetido)}`);
    }
    if (!perto(valor(lucro(D), mes), valor(lucro(controle[visao]), mes), 0.011)) {
      falhas.push(`LUCRO LIQUIDO em ${mes}: ${reais(valor(lucro(D), mes))}, e a Conta Gerencial dá ${reais(valor(lucro(controle[visao]), mes))}`);
    }
    subiu += mudou; entrou += ganho; saiu += repetido;
  }
  notas.push(`DESPESAS FINANCEIRAS: ${fin[0].length} linha(s) → ${fin[1].length}${fin[0].length > 1 ? `, sai ${reais(saiu)} contado a mais` : ""}`);
  notas.push(`RECEITA VENDA ATIVO: ${entrou ? `entra ${reais(entrou)}` : "igual"}`);
  notas.push(`LUCRO LIQUIDO: ${reais(lucro(A).total.valor)} → ${reais(lucro(D).total.valor)}${perto(subiu, 0) ? " (igual)" : ""}`);
  const { andaram } = compararOrdem(A, D, podeMudar);
  if (andaram.length) notas.push(`o banco numerou de outro jeito, e trocaram de lugar: ${nomes(andaram)}`);
  return { falhas, notas };
}

/** O duplo clique nas duas linhas tem de somar a célula — inclusive onde há lançamento nos dois lugares. */
async function conferirDetalhe(c, depois) {
  const falhas = [];
  let celulas = 0;
  for (const chave of ["8101", "8501"]) {
    const linha = da(depois.linhas, chave)[0];
    if (!linha?.detalhe) continue;
    for (const p of depois.periodos) {
      const esperado = valor(linha, p.mesAno);
      if (chave === "8501" && esperado === 0) continue;
      const d = await pedir("detalhe", {
        filiais: c.filiais, dataInicio: p.dataInicio, dataFim: p.dataFim, regime: c.regime, analise: PRINCIPAL,
        tipo: linha.detalhe.tipo, bloco: linha.detalhe.bloco, chave: linha.detalhe.chave, sobra: linha.detalhe.sobra ?? null,
      });
      const lancamentos = d.lancamentos ?? [];
      const soma = lancamentos.reduce((s, l) => s + l.vPago, 0);
      celulas++;
      // A célula é a soma arredondada: meio centavo, e a folga do ponto flutuante.
      if (!perto(soma, esperado, 0.0051)) {
        falhas.push(`duplo clique em ${linha.descricao.trim()}, ${p.mesAno}: a célula tem ${reais(esperado)} e a lista soma ${reais(soma)}`);
      }
      if (chave === "8101" && p.mesAno === DO_SEGUNDO_LUGAR.mes && c.filiais.includes(DO_SEGUNDO_LUGAR.filial)
          && !lancamentos.some((l) => l.recNum === DO_SEGUNDO_LUGAR.recNum)) {
        falhas.push(`duplo clique em ${linha.descricao.trim()}, ${p.mesAno}: falta o lançamento ${DO_SEGUNDO_LUGAR.recNum}, de R$ 0,01`);
      }
    }
  }
  return { falhas, celulas };
}

// ── as duas rodadas ──────────────────────────────────────────────────────────────────────────
async function antes() {
  console.log(`\nAntes da correção · ${API}\n`);
  const rodada = await apurarTudo(CENARIOS, (c, analise, dados) => {
    if (c === CENARIOS[0] && analise === PRINCIPAL && !temOsDefeitos(dados)) {
      throw new Error("esta API já está com a correção. O \"antes\" precisa da versão anterior.");
    }
  });
  fs.writeFileSync(ARQUIVO, JSON.stringify({ em: new Date().toISOString(), rodada }));

  console.log("\nO LUCRO LIQUIDO de hoje, que deveria ser o mesmo nas duas análises:\n");
  console.log(`  ${"".padEnd(56)} ${"C.CUSTO PRINC.".padStart(16)} ${"CONTA GERENCIAL".padStart(16)}`);
  for (const { cenario, porAnalise } of rodada) {
    const [cc, cg] = [PRINCIPAL, CONTROLE].map((a) => lucro(porAnalise[a].linhas).total.valor);
    console.log(`  ${nome(cenario).padEnd(56)} ${reais(cc).padStart(16)} ${reais(cg).padStart(16)}   falta ${reais(cg - cc)}`);
  }
  console.log(`\nO "antes" está guardado. Agora falta reiniciar a API com a correção e rodar o "depois".\n`);
}

async function depois() {
  if (!fs.existsSync(ARQUIVO)) throw new Error('não achei a rodada de "antes" nesta máquina. Rode primeiro com "antes".');
  const guardado = JSON.parse(fs.readFileSync(ARQUIVO, "utf8"));
  console.log(`\nDepois da correção · ${API} · comparando com ${new Date(guardado.em).toLocaleString("pt-BR")}\n`);

  // Os cenários vêm do arquivo: são os que o "antes" de fato apurou.
  const guardados = SO_O_CENARIO === undefined ? guardado.rodada : guardado.rodada.slice(SO_O_CENARIO - 1, SO_O_CENARIO);
  if (guardados.length === 0) throw new Error(`não existe o cenário "${SO_O_CENARIO}": eles vão de 1 a ${guardado.rodada.length}.`);
  const rodada = await apurarTudo(guardados.map((r) => r.cenario), (c, analise, dados) => {
    if (analise === PRINCIPAL && temOsDefeitos(dados)) {
      throw new Error("a API que respondeu ainda está sem a correção: reinicie-a e rode o \"depois\" de novo.");
    }
  });

  console.log("");
  let falhas = 0, mudou = 0;
  for (const [i, { cenario: c, porAnalise: D }] of rodada.entries()) {
    const A = guardados[i].porAnalise;
    const problemas = [];
    // As outras análises não foram tocadas: diferença nelas é lançamento novo no banco.
    const banco = [];
    for (const analise of analisesDe(c).filter((a) => a !== PRINCIPAL)) {
      for (const [visao] of VISOES) banco.push(...diferencas(A[analise][visao], D[analise][visao], () => false).map((x) => `${NOMES[analise]} · ${x}`));
    }
    let notas = [];
    for (const [visao, rotulo] of VISOES) {
      const r = conferirPrincipal(c, A[PRINCIPAL], D[PRINCIPAL], D[CONTROLE], visao);
      problemas.push(...r.falhas.map((f) => `${f} (${rotulo})`));
      notas = r.notas; // as da segunda visão: é a que a tela mostra ao abrir
    }
    const detalhe = c.todas || c.regime === "caixa" ? await conferirDetalhe(c, D[PRINCIPAL]) : { falhas: [], celulas: 0 };
    problemas.push(...detalhe.falhas);

    const situacao = problemas.length === 0 && banco.length === 0 ? "BATE" : banco.length ? "O BANCO MUDOU" : "DIVERGE";
    if (situacao === "DIVERGE") falhas++;
    if (situacao === "O BANCO MUDOU") mudou++;
    console.log(`${situacao}  ${nome(c)}`);
    for (const x of notas) console.log(`        ${x}`);
    console.log(`        as outras linhas: ${problemas.length || banco.length ? "ver abaixo" : "iguais"}${detalhe.celulas ? ` · duplo clique: ${detalhe.celulas} célula(s) conferida(s)` : ""}`);
    for (const x of [...problemas, ...banco].slice(0, 12)) console.log(`        ✗ ${x}`);
  }

  console.log(falhas === 0 && mudou === 0
    ? `\nBATE: ${rodada.length === 1 ? "neste cenário" : `nos ${rodada.length} cenários`} só mudou o que a correção muda, pelos valores medidos.\n`
    : `\n${falhas} cenário(s) com diferença não explicada, ${mudou} em que o banco mudou entre as rodadas.\n`);
  process.exitCode = falhas === 0 && mudou === 0 ? 0 : 1;
}

try {
  if (RODADA !== "antes" && RODADA !== "depois") {
    console.log('Diga qual rodada: "antes" (API sem a correção) ou "depois" (API com a correção).');
    process.exitCode = 2;
  } else {
    await globalThis.__kpiObterToken(); // senha errada para aqui, e não no meio da rodada
    await (RODADA === "antes" ? antes() : depois());
  }
} catch (e) {
  console.log(`\nParei: ${e.message}\n`);
  process.exitCode = 1;
}
