/**
 * rt31 — cria, renomeia, desliga, muda e exclui uma coluna calculada pela API (ESPECIFICACAO_COLUNAS_CALCULADAS §4.5 e §8).
 *
 *   $env:KPI_LOGIN = "<login>"; $env:KPI_SENHA = "<senha>"
 *   node docs/rotinas/9815-rentabilidade/validacao/rt31_gravar_coluna.mjs             só lê e diz o que faria
 *   node docs/rotinas/9815-rentabilidade/validacao/rt31_gravar_coluna.mjs --gravar    faz
 *
 * COM `--gravar`, ESTE SCRIPT ESCREVE NA `TAB_GER_FORMULA` DE PRODUÇÃO, na matrícula de quem entrou, e apaga o que criou, mesmo que uma
 * conferência falhe. As outras colunas da pessoa são comparadas antes e depois. Quem o roda é o Gabriel. Leva segundos.
 */
import { entrar } from "./_apurar.mjs";

const gravar = process.argv.includes("--gravar");
const col = (valor) => ({ tipo: "coluna", valor }), op = (valor) => ({ tipo: "operador", valor });
const DIVISAO = [col("RECEITA_LIQUIDA"), op("/"), col("pesobruto")];
const COM_CONTAGEM = [col("RECEITA_LIQUIDA"), op("/"), { tipo: "contagem", valor: "CODCLI" }];

let falhas = 0;
function conferir(ok, oque) {
  console.log(`  ${ok ? "✓" : "✗"} ${oque}`);
  if (!ok) falhas++;
}

async function chamar(metodo, codigo, corpo) {
  // O endereço é o do `_apurar.mjs`; o cabeçalho com a sessão, o `_autenticar.mjs` põe.
  const r = await fetch(`${process.env.API}/api/rentabilidade/colunas-calculadas${codigo ? `/${codigo}` : ""}`, {
    method: metodo,
    headers: { "Content-Type": "application/json" },
    ...(corpo ? { body: JSON.stringify(corpo) } : {}),
  });
  const j = await r.json().catch(() => null);
  return { status: r.status, dados: j?.dados ?? null, mensagem: j?.mensagem ?? "sem mensagem" };
}
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

await entrar();
const antes = await chamar("GET");
if (antes.status !== 200) { console.error(`✗ a leitura falhou (${antes.status}): ${antes.mensagem}`); process.exit(1); }
if (!antes.dados.disponivel) { console.error("✗ esta base está com ColunasCalculadas desligada: ligue a chave na API de teste e rode de novo"); process.exit(1); }
console.log(`rt31 — você tem ${antes.dados.calculadas.length} coluna(s) calculada(s)`);
for (const c of antes.dados.calculadas) console.log(`     ${c.codigo}  ${c.ativa ? "ligada   " : "desligada"}  ${c.nome || "(sem nome)"}${c.itens ? "" : `  — a web não lê: ${c.textoOriginal}`}`);
if (!gravar) {
  console.log("\nSem --gravar, nada foi escrito. Com ele: cria \"KPI rt31\", renomeia, desliga, troca a conta, exclui e confere que o resto não mudou.");
  process.exit(0);
}

let codigo = null;
try {
  const criada = await chamar("POST", null, { nome: "KPI rt31", itens: DIVISAO });
  if (criada.status !== 200) throw new Error(`criar: ${criada.status}, ${criada.mensagem}`);
  codigo = criada.dados.codigo;
  console.log(`\nCriada com o código ${codigo}`);
  conferir(criada.dados.ativa && !criada.dados.soNaWeb && igual(criada.dados.itens, DIVISAO), "nasce ligada, com a conta pedida, para as duas telas");
  conferir(antes.dados.calculadas.every((c) => c.codigo !== codigo), "com um código que não era de outra coluna sua");

  const lida = async () => (await chamar("GET")).dados.calculadas.find((c) => c.codigo === codigo);
  conferir(igual(await lida(), criada.dados), "o banco devolve o mesmo que a criação respondeu");

  await chamar("PUT", codigo, { nome: "KPI rt31 ÷ não" });
  conferir((await lida())?.nome === "KPI rt31 ÷ não", "o nome novo, com ÷ e acento");
  await chamar("PUT", codigo, { ativa: false });
  conferir((await lida())?.ativa === false, "desligada");
  await chamar("PUT", codigo, { itens: COM_CONTAGEM });
  const mudada = await lida();
  conferir(mudada?.soNaWeb === true && igual(mudada.itens, COM_CONTAGEM) && mudada.nome === "KPI rt31 ÷ não" && !mudada.ativa, "com contagem na conta passa a ser só da web, e o resto fica");
  const semNome = await chamar("PUT", codigo, { nome: "nome 🙂" });
  conferir(semNome.status === 400, `nome que o banco não guarda é recusado: ${semNome.mensagem}`);
} catch (e) {
  falhas++;
  console.log(`  ✗ parou: ${e.message}`);
} finally {
  if (codigo !== null) {
    const saida = await chamar("DELETE", codigo).catch((e) => ({ status: 0, mensagem: e.message }));
    conferir(saida.status === 200, "excluída");
    if (saida.status !== 200)
      console.log(`\n    A COLUNA ${codigo} FICOU NO BANCO (${saida.status}: ${saida.mensagem}). Exclua pela janela, ou no banco, com a sua matrícula:\n    DELETE FROM tab_ger_formula WHERE codformula = ${codigo} AND matricula = <a sua matrícula>;`);
    else conferir((await chamar("PUT", codigo, { ativa: true })).status === 404, "mudar uma excluída responde 404");
  }
}
const depois = await chamar("GET");
conferir(igual(depois.dados?.calculadas, antes.dados.calculadas), "as suas outras colunas estão como antes");
console.log(falhas ? `\n✗ rt31: ${falhas} falha(s)` : "\n✓ rt31: tudo certo");
process.exit(falhas ? 1 : 0);
