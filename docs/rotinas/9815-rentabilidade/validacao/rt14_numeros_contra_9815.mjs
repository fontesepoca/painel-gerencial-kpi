/**
 * rt14 — homologa os números da web contra as exportações da 9815 e mede o tempo (tarefa 14).
 *
 *   $env:KPI_LOGIN = "<login>"; $env:KPI_SENHA = "<senha>"
 *   node docs/rotinas/9815-rentabilidade/validacao/rt14_numeros_contra_9815.mjs --rotulo fiel
 *
 * Para cada cenário do `cenarios.json`, o script manda o corpo da apuração para `POST /api/rentabilidade/apuracao`,
 * lê o fluxo NDJSON até o pacote `fim` e compara com o `export.tsv` da 9815 (o que o rt00 gera a partir
 * dos .xlsx de `referencia-oficial/`; sem ele, rode o rt00 antes).
 *
 * ESTE SCRIPT FALA COM A API REAL, e a API fala com o Oracle da base escolhida. Quem o roda é o Gabriel.
 *
 * Opções
 *   --rotulo <nome>   nome da rodada; grava `validacao/tempos/<nome>.tsv` (padrão: fiel)
 *   --so R01,R22      só esses cenários (a tabela de tempos do rótulo é mesclada, não apagada)
 *   --detalhe         imprime TODAS as divergências (sem ele, até 10 por cenário)
 *   --tempos-9815     não chama a API: lê os monitores da 9815 e (re)gera `TEMPO_DE_RESPOSTA.md`,
 *                     preenchendo "web fiel" e "web final" com `tempos/fiel.tsv` e `tempos/final.tsv`
 *                     quando existirem, e o ganho quando o cenário tiver os dois. O que está escrito à mão a partir
 *                     de "## Onde vai o tempo" ou "## Como reverter" é preservado
 *
 * Ambiente
 *   KPI_LOGIN, KPI_SENHA   obrigatórios; nunca impressos nem gravados
 *   KPI_BASE               Epoca (padrão) ou MinasRural. No Minas Rural os cenários são os do `cenarios_minas_rural.json`
 *                          (o monitor não funciona na 9815 de lá: só a exportação) e os tempos saem em `<rótulo>_minas_rural.tsv`
 *   API_URL                padrão http://localhost:5207
 *
 * Como cada cenário é tratado
 *   BATE                     todas as linhas, colunas e o rodapé dentro da tolerância
 *   DIVERGE                  qualquer diferença (linha a mais, linha a menos, valor, rodapé)
 *   ESPERADO (mês aberto)    o R18 (dezembro ainda aberto): compara e lista, mas não conta como falha
 *   ESPERADO (divergência aprovada nº 4)   o R11, enquanto a web devolver zero linhas (DIVERGENCIAS.md)
 *   SEM REFERÊNCIA           não há `export.tsv` (R43, R47+): não chama a API
 *   RECUSADO: <razão>        a API devolveu 400/401/403 ou o pacote `falha`; conta como falha
 *   TEMPO ESGOTADO           20 minutos sem o `fim`; conta como falha
 *   ERRO: <razão>            a conexão caiu; conta como falha
 *   (o `cenarios.json` não marca recusa esperada: se um cenário passar a ser recusado de propósito, ele sairá aqui
 *    como RECUSADO e é preciso decidir se entra na lista de exceções)
 *
 * Apurações em série: R36a/b, R37a/b, R39a–d e R40a–c são cenários próprios no `cenarios.json`. O `export.tsv` é o da
 * ÚLTIMA apuração da série; as anteriores estão em `export_a.tsv`, `export_b.tsv`… (ver `referenciaDe`).
 *
 * Comparação (decisão do controlador): casa as linhas pela 1ª coluna de cada dimensão do cenário (o código; texto com trim,
 * número sem zeros à esquerda); meio centavo nos valores; nos percentuais e colunas de 3+ casas, meia unidade da última casa
 * exibida. O rodapé que a API calculou também é comparado. Tempo: do envio do POST ao pacote `fim`.
 *
 * Saída: 0 só se nenhum cenário divergir, vier VAZIO (zero linhas nos dois lados), for recusado, estourar o tempo ou der erro.
 * Reprova também: coluna NUMÉRICA da planilha sem par na web, planilha sem linha de rodapé e célula não numérica.
 */
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { juntador } from "./_apurar.mjs";
import {
  colunasChave, compararResultado, descontoQueA9815NaoFaz, lerDimensoes, lerTsv, referenciaDe, temposDoMonitor, textoDaDivergencia,
} from "./_rt14_comparar.mjs";

const RAIZ = path.resolve(import.meta.dirname, "../../../..");
const PASTA_DA_ROTINA = path.join(RAIZ, "docs/rotinas/9815-rentabilidade");
const REF = path.join(PASTA_DA_ROTINA, "referencia-oficial");
const TEMPOS = path.join(import.meta.dirname, "tempos");
const LIMITE_MS = 20 * 60 * 1000;
const MES_ABERTO = new Set(["R18"]);
// DIVERGENCIAS nº 4: com APENAS, a 9815 mostra a devolução de todos os clientes; a web, só a dos especiais, que no R11 não há.
// Só vale com zero linhas na web: se vier alguma, volta a ser DIVERGE.
const divergenciaAprovada = (chave, c) => !minasRural && chave === "R11" && c.linhasWeb === 0;

// ── argumentos ──
function lerArgumentos(argv) {
  const a = { rotulo: "fiel", so: null, detalhe: false, tempos9815: false };
  for (let i = 0; i < argv.length; i++) {
    const x = argv[i];
    if (x === "--rotulo") a.rotulo = argv[++i];
    else if (x === "--so") a.so = new Set(argv[++i].split(",").map((s) => s.trim().toLowerCase()).filter(Boolean));
    else if (x === "--detalhe") a.detalhe = true;
    else if (x === "--tempos-9815") a.tempos9815 = true;
    else if (x === "--help" || x === "-h") a.ajuda = true;
    else { console.error(`Opção desconhecida: ${x}`); a.ajuda = true; }
  }
  if (!a.rotulo || !/^[\w-]+$/.test(a.rotulo)) { console.error("--rotulo pede um nome simples (letras, dígitos, _ ou -)."); a.ajuda = true; }
  return a;
}

const USO = `Uso (PowerShell):
  $env:KPI_LOGIN = "<login>"; $env:KPI_SENHA = "<senha>"
  node docs/rotinas/9815-rentabilidade/validacao/rt14_numeros_contra_9815.mjs [--rotulo fiel] [--so R01,R22] [--detalhe]
  node docs/rotinas/9815-rentabilidade/validacao/rt14_numeros_contra_9815.mjs --tempos-9815   (só regera o TEMPO_DE_RESPOSTA.md)
Opcionais: KPI_BASE (Epoca | MinasRural; padrão Epoca) e API_URL (padrão http://localhost:5207).`;

const args = lerArgumentos(process.argv.slice(2));
if (args.ajuda) { console.error(USO); process.exit(2); }

// Cada base tem os seus cenários e o seu arquivo de tempos: uma rodada no Minas Rural não compara com a Época nem apaga os tempos dela.
const minasRural = !args.tempos9815 && (process.env.KPI_BASE ?? "").toLowerCase() === "minasrural";
if (minasRural) args.rotulo += "_minas_rural";
const cenarios = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, minasRural ? "cenarios_minas_rural.json" : "cenarios.json"), "utf8"));
const dimensoes = lerDimensoes(fs.readFileSync(path.join(RAIZ, "api-new-kpi/Application/Features/Rentabilidade/CatalogoDeDimensoes.cs"), "utf8"));
const chaves = Object.keys(cenarios);

// ── a tabela de tempos da 9815 (e a página TEMPO_DE_RESPOSTA.md) ──
const s1 = (n) => (n === null || n === undefined ? "" : Number(n).toFixed(1));
function lerTemposWeb(rotulo) {
  const arquivo = path.join(TEMPOS, `${rotulo}.tsv`);
  const mapa = new Map();
  if (!fs.existsSync(arquivo)) return mapa;
  for (const l of fs.readFileSync(arquivo, "utf8").split(/\r?\n/).slice(1)) {
    const [c, seg, linhas] = l.split("\t");
    if (c) mapa.set(c, { segundos: Number(seg), linhas: Number(linhas) });
  }
  return mapa;
}

function gerarTempoDeResposta() {
  const fiel = lerTemposWeb("fiel"), final = lerTemposWeb("final");
  const linhas = [], semMonitor = [];
  let somaP = 0, somaD = 0;
  for (const chave of chaves) {
    const ref = referenciaDe(REF, chave);
    const agrup = cenarios[chave].agrupamentos.join(" + ");
    let p = null, d = null;
    if (ref.monitor) ({ principal: p, percentual: d } = temposDoMonitor(fs.readFileSync(ref.monitor, "utf8"), ref.indice));
    if (p === null) semMonitor.push(chave);
    else { somaP += p; somaD += d ?? 0; }
    const total = p === null ? null : p + (d ?? 0);
    const w = (m) => (m.has(chave) ? s1(m.get(chave).segundos) : "");
    // O ganho só existe com os dois lados medidos; negativo é a web final mais lenta que a fiel.
    const antes = fiel.get(chave)?.segundos, depois = final.get(chave)?.segundos;
    const temOsDois = antes > 0 && depois !== undefined;
    const ganho = temOsDois ? s1(antes - depois) : "";
    const ganhoPct = temOsDois ? `${s1((100 * (antes - depois)) / antes)}%` : "";
    linhas.push(`| ${chave} | ${agrup} | ${s1(p) || "—"} | ${s1(d) || "—"} | ${s1(total) || "—"} | ${w(fiel)} | ${w(final)} | ${ganho} | ${ganhoPct} |`);
  }
  const md = `# 9815 — Rentabilidade · Tempo de resposta

O tempo que cada cenário leva na rotina Delphi e na web, lado a lado: a medida que a etapa dos ganhos de tempo
(tarefas 15–18) tem de melhorar. Os números da 9815 saem dos monitores de \`referencia-oficial/\`; os da web, do
\`rt14\`.

> **Gerado até o fim da tabela.** Não edite essa parte à mão: o \`rt14_numeros_contra_9815.mjs --tempos-9815\` a regera a partir
> dos monitores e de \`validacao/tempos/fiel.tsv\` e \`validacao/tempos/final.tsv\`. Rode-o de novo depois de cada rodada.
> De "Onde vai o tempo" em diante o texto é escrito à mão, e o gerador o mantém.

## Como cada coluna foi medida

| Coluna | De onde vem |
|---|---|
| **9815 · principal** | o \`Elapsed time\` da consulta principal (\`select '' as Rank …\`) no monitor de SQL da rotina |
| **9815 · %Desp** | o \`Elapsed time\` da consulta do percentual de despesas (\`SELECT decode(Sum(NVL(VLVENDA,0) …\`), que a 9815 roda **antes**, em série |
| **9815 · total** | principal + %Desp: o que o usuário esperou na tela, fora o desenho da grade |
| **Web fiel** | \`validacao/tempos/fiel.tsv\`: do envio do POST ao fim da resposta, com a consulta fiel à 9815 (tarefa 14). Em branco até a rodada ser feita |
| **Web final** | \`validacao/tempos/final.tsv\`, a mesma medida com a configuração final (\`rt14 --rotulo final\`, tarefa 18). Em branco até a rodada ser feita. **Ela não exercita o hint:** com o limiar em 3, só o R58 tem três meses, e o login do Gabriel o recusa (403, filial 24); a coluna mede o efeito do %Desp em paralelo, mais o ruído, e a prova do hint em três meses é a rt16c |
| **Ganho (s) · Ganho (%)** | Web fiel − Web final, em segundos e em % da Web fiel. Negativo é mais lento. Em branco se faltar um dos dois |

Tudo em segundos, com uma casa.

## O que ler com cuidado

- A 9815 foi cronometrada **uma vez por cenário**, em dezembro de 2026, com o Oracle de produção em uso: há ruído de carga e
  de cache. O R01, por exemplo, foi apurado duas vezes (97,0 s e 51,1 s com o **mesmo** SQL); vale a **última** apuração do monitor.
- O Elapsed do monitor é o da consulta no Oracle; **não inclui** o desenho da grade nem a exportação. O tempo da web inclui o
  trânsito pela API (e o cálculo do rodapé), mas não o desenho no navegador.
- Nas apurações em série (R36, R37, R39, R40), cada letra é uma apuração própria, na ordem do monitor.
${semMonitor.length ? `- **Sem tempo da principal na 9815:** ${semMonitor.join(", ")}. O R04 não tem monitor (o arquivo saiu da pasta antes de ser arquivado, ver MEDICOES.md) e o R43 teve a consulta principal recusada pela rotina (\`R43_print_erro.png\`); onde o monitor traz só o %Desp, ele fica na coluna dele. A coluna fica com "—".\n` : ""}

## Cenário a cenário

| Cenário | Agrupamento | 9815 · principal (s) | 9815 · %Desp (s) | 9815 · total (s) | Web fiel (s) | Web final (s) | Ganho (s) | Ganho (%) |
|---|---|---:|---:|---:|---:|---:|---:|---:|
${linhas.join("\n")}
`;
  // O que é escrito à mão vai do primeiro destes títulos até o fim do arquivo, e volta como estava, no mesmo fim de linha.
  const destino = path.join(PASTA_DA_ROTINA, "TEMPO_DE_RESPOSTA.md");
  const antigo = fs.existsSync(destino) ? fs.readFileSync(destino, "utf8") : "";
  const aMao = antigo.replace(/\r\n/g, "\n").match(/^## (?:Onde vai o tempo|Como reverter)[\s\S]*/m)?.[0];
  const pagina = aMao ? `${md}\n${aMao.replace(/\n+$/, "")}\n` : md;
  fs.writeFileSync(destino, antigo.includes("\r\n") ? pagina.replace(/\n/g, "\r\n") : pagina, "utf8");
  console.log(`TEMPO_DE_RESPOSTA.md gerado: ${chaves.length} cenários, ${chaves.length - semMonitor.length} com tempo da 9815` +
    `${fiel.size ? `, ${fiel.size} da web fiel` : ""}${final.size ? `, ${final.size} da web final` : ""}.`);
}

if (args.tempos9815) { gerarTempoDeResposta(); process.exit(0); }

// ── login (o mesmo da DRE) ──
if (!process.env.KPI_LOGIN || !process.env.KPI_SENHA) {
  console.error("Faltam KPI_LOGIN e KPI_SENHA no ambiente.\n\n" + USO);
  process.exit(2);
}
const API = (process.env.API_URL ?? process.env.API ?? "http://localhost:5207").replace(/\/+$/, "");
process.env.API = API; // é a variável que o _autenticar.mjs lê
await import("../../9815-dre-gerencial/validacao/_autenticar.mjs");
const urlApuracao = new URL(`${API}/api/rentabilidade/apuracao`);

// Entra uma vez, já, para um login recusado ou uma API fora do ar sair como mensagem curta (nunca com a senha).
try {
  await globalThis.__kpiObterToken();
} catch (e) {
  console.error(`Login falhou em ${API}: ${e.message}${e.cause?.code ? ` (${e.cause.code})` : ""}`);
  process.exit(2);
}

// ── a chamada: NDJSON em node:http (o fetch do Node desiste sozinho em 300 s; o fluxo manda `aguarde` a cada 15 s, mas o http cru não tem esse relógio) ──
async function apurar(corpo) {
  const token = await globalThis.__kpiObterToken();
  const dados = JSON.stringify({ fornecedorExclusivo: false, ...corpo });
  const t0 = performance.now();

  return new Promise((resolve) => {
    let resolvido = false;
    const fim = (r) => { if (!resolvido) { resolvido = true; clearTimeout(relogio); resolve(r); } };
    let req;
    const relogio = setTimeout(() => { fim({ tipo: "tempo" }); req?.destroy(); }, LIMITE_MS);

    req = http.request(
      {
        hostname: urlApuracao.hostname, port: urlApuracao.port, path: urlApuracao.pathname, method: "POST",
        headers: { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(dados), Authorization: `Bearer ${token}` },
      },
      (res) => {
        res.setEncoding("utf8");
        if (res.statusCode !== 200) {
          let texto = "";
          res.on("data", (p) => (texto += p));
          res.on("end", () => {
            let msg = texto.slice(0, 200);
            try {
              const j = JSON.parse(texto);
              msg = j.mensagem ?? j.title ?? (j.errors ? JSON.stringify(j.errors) : msg);
            } catch { /* fica o texto cru */ }
            fim({ tipo: "recusado", status: res.statusCode, razao: `HTTP ${res.statusCode}: ${msg}` });
          });
          return;
        }
        let resto = "";
        const juntar = juntador();
        const pacote = (linha) => {
          if (!linha.trim()) return;
          let p;
          try { p = JSON.parse(linha); } catch { return fim({ tipo: "erro", razao: `linha do fluxo não é JSON: ${linha.slice(0, 120)}` }); }
          if (p.tipo === "aguarde") process.stdout.write(".");
          else if (p.tipo === "falha") fim({ tipo: "recusado", razao: p.dados?.mensagem ?? "falha sem mensagem" });
          else {
            try {
              const resultado = juntar(p);
              if (resultado) { fim({ tipo: "resultado", resultado, segundos: (performance.now() - t0) / 1000 }); req.destroy(); }
            } catch (e) { fim({ tipo: "erro", razao: e.message }); }
          }
        };
        res.on("data", (parte) => {
          resto += parte;
          const partes = resto.split("\n");
          resto = partes.pop();
          partes.forEach(pacote);
        });
        res.on("end", () => { pacote(resto); fim({ tipo: "erro", razao: "o fluxo terminou sem `fim` nem `falha`" }); });
        res.on("error", () => fim({ tipo: "erro", razao: "a conexão caiu no meio da resposta" })); // cortada no meio, a resposta não emite `end`
      },
    );
    req.on("error", (e) => fim({ tipo: "erro", razao: e.code ?? e.message }));
    req.setTimeout(0);
    req.end(dados);
  });
}

// ── a rodada ──
const AVISOS_MAX = 10;
function imprimirLista(titulo, itens, detalhe, formatar = (x) => x) {
  if (!itens.length) return;
  console.log(`    ${titulo} (${itens.length}):`);
  const mostrar = detalhe ? itens : itens.slice(0, AVISOS_MAX);
  for (const i of mostrar) console.log(`      ${formatar(i)}`);
  if (mostrar.length < itens.length) console.log(`      … e mais ${itens.length - mostrar.length} (use --detalhe para ver todas)`);
}

const selecionados = args.so ? chaves.filter((c) => args.so.has(c.toLowerCase()) || args.so.has(c.replace(/[a-z]$/, "").toLowerCase())) : chaves;
if (!selecionados.length) { console.error(`Nenhum cenário casa com --so (${[...args.so].join(", ")}).`); process.exit(2); }
const desconhecidos = args.so ? [...args.so].filter((s) => !chaves.some((c) => c.toLowerCase() === s || c.replace(/[a-z]$/, "").toLowerCase() === s)) : [];
if (desconhecidos.length) console.error(`Aviso: sem cenário para ${desconhecidos.join(", ")}.`);

console.log(`rt14 — ${selecionados.length} cenário(s) contra ${API}, base ${process.env.KPI_BASE ?? "Epoca"}, rótulo "${args.rotulo}"\n`);

const resumo = [], tempos = [];

// ── os tempos: grava (mesclando com o que já havia no rótulo); roda também quando o script aborta ──
const arquivoTempos = path.join(TEMPOS, `${args.rotulo}.tsv`);
function gravarTempos() {
  fs.mkdirSync(TEMPOS, { recursive: true });
  const acumulado = lerTemposWeb(args.rotulo);
  for (const t of tempos) acumulado.set(t.chave, { segundos: t.segundos, linhas: t.linhas });
  const corpoTsv = ["cenario\tsegundos\tlinhas",
    ...chaves.filter((c) => acumulado.has(c)).map((c) => `${c}\t${acumulado.get(c).segundos.toFixed(1)}\t${acumulado.get(c).linhas}`)].join("\n") + "\n";
  fs.writeFileSync(arquivoTempos, corpoTsv, "utf8");
}
process.on("SIGINT", () => { console.error("\nInterrompido: gravando os tempos já medidos."); if (tempos.length) gravarTempos(); process.exit(130); });

try {
for (const chave of selecionados) {
  const corpo = cenarios[chave];
  const ref = referenciaDe(REF, chave);
  if (!ref.exportacao) {
    console.log(`${chave.padEnd(5)} SEM REFERÊNCIA (não há export.tsv)`);
    resumo.push({ chave, status: "SEM REFERÊNCIA", falha: false });
    continue;
  }

  process.stdout.write(`${chave.padEnd(5)} ${corpo.agrupamentos.join("+")} `);
  let r = await apurar(corpo);
  if (r.tipo === "recusado" && r.status === 401) {
    // O JWT venceu no meio da rodada: entra de novo, uma vez, e repete o cenário.
    process.stdout.write(" (sessão expirada: renovando o login) ");
    try { await globalThis.__kpiRenovarToken(); r = await apurar(corpo); }
    catch (e) { r = { tipo: "erro", razao: `login não renovado: ${e.message}` }; }
  }

  if (r.tipo !== "resultado") {
    const status = r.tipo === "tempo" ? "TEMPO ESGOTADO" : r.tipo === "erro" ? `ERRO: ${r.razao}` : `RECUSADO: ${r.razao}`;
    console.log(`\n${chave.padEnd(5)} ${status}`);
    resumo.push({ chave, status, falha: true });
    continue;
  }

  // Vale para a rodada inteira: para no primeiro cenário, antes de medir ou gravar qualquer coisa.
  const desconto = descontoQueA9815NaoFaz(r.resultado.colunas);
  if (desconto) { console.error(`\n\n${desconto}`); process.exit(2); }

  const tsv = lerTsv(fs.readFileSync(ref.exportacao, "utf8"));
  const c = compararResultado(tsv, r.resultado, colunasChave(corpo.agrupamentos, dimensoes));
  tempos.push({ chave, segundos: r.segundos, linhas: r.resultado.linhas.length });
  const aberto = MES_ABERTO.has(chave);
  const status = c.status === "BATE" ? "BATE" : c.status === "VAZIO" ? "VAZIO" : aberto ? "ESPERADO (mês aberto)"
    : divergenciaAprovada(chave, c) ? "ESPERADO (divergência aprovada nº 4)" : "DIVERGE";
  console.log(`\n${chave.padEnd(5)} ${status}  ${s1(r.segundos)} s · ${c.linhasWeb} linhas na web, ${c.linhasRef} na planilha`);
  if (aberto && c.status === "DIVERGE") console.log("    (dezembro ainda está aberto: a base continua mudando depois da exportação; não se força)");
  c.falhas.forEach((f) => console.log(`    ${f}`));
  imprimirLista("faltam na web (estão na planilha)", c.falta, args.detalhe);
  imprimirLista("a mais na web (não estão na planilha)", c.sobra, args.detalhe);
  imprimirLista("valores diferentes", c.divergentes, args.detalhe, textoDaDivergencia);
  imprimirLista("rodapé diferente", c.rodape, args.detalhe, textoDaDivergencia);
  imprimirLista("avisos (não contam)", c.avisos, args.detalhe);
  resumo.push({ chave, status, falha: status === "DIVERGE" || status === "VAZIO", avisos: c.avisos.length,
    celulas: c.divergentes.length + c.rodape.length + c.falta.length + c.sobra.length + c.falhas.length });
}
} finally {
  if (tempos.length) gravarTempos();
}

// ── o resumo ──
console.log("\n══ Resumo ══");
for (const r of resumo) console.log(`${r.chave.padEnd(5)} ${r.status}${r.celulas ? `  (${r.celulas} diferença(s))` : ""}${r.avisos ? `  [${r.avisos} aviso(s)]` : ""}`);
const contagem = (f) => resumo.filter(f).length;
console.log(`\nBATE ${contagem((r) => r.status === "BATE")} · DIVERGE ${contagem((r) => r.status === "DIVERGE")} · VAZIO ${contagem((r) => r.status === "VAZIO")}` +
  ` · ESPERADO ${contagem((r) => r.status.startsWith("ESPERADO"))} · SEM REFERÊNCIA ${contagem((r) => r.status === "SEM REFERÊNCIA")}` +
  ` · recusados/erro ${contagem((r) => r.falha && r.status !== "DIVERGE" && r.status !== "VAZIO")}`);

console.log(`\n══ Tempos (${args.rotulo}) ══`);
console.log("cenario  segundos  linhas");
for (const t of tempos) console.log(`${t.chave.padEnd(7)}  ${s1(t.segundos).padStart(8)}  ${String(t.linhas).padStart(6)}`);
if (tempos.length) console.log(`total    ${s1(tempos.reduce((s, t) => s + t.segundos, 0)).padStart(8)}`);
console.log(tempos.length ? `\nGravado: ${path.relative(RAIZ, arquivoTempos)}` : "\nNenhum tempo medido: nada gravado.");
const totalAvisos = resumo.reduce((n, r) => n + (r.avisos ?? 0), 0);
if (totalAvisos) console.log(`Avisos não contam como falha, mas leia-os: ${totalAvisos} no total (veja o [N aviso(s)] de cada cenário).`);
console.log("Para atualizar o TEMPO_DE_RESPOSTA.md: node docs/rotinas/9815-rentabilidade/validacao/rt14_numeros_contra_9815.mjs --tempos-9815");

process.exit(resumo.some((r) => r.falha) ? 1 : 0);
