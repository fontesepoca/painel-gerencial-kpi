/**
 * sp94: a trava na redução da margem, no front (spec docs/superpowers/specs/2026-12-22-simulador-trava-da-margem-design.md).
 * A regra do campo, a permissão da sessão e, no texto dos arquivos, as ligações que fazem a trava valer: o quadro
 * usa a regra, a página passa a permissão, a API lê a do token. A recusa na gravação é a sp94 em C#; o login, a tb4.
 *
 *   node --experimental-strip-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs \
 *     docs/rotinas/simulador-preco/validacao/sp94_trava_da_margem.mjs
 */
import { readFileSync } from "node:fs";
import { erroDaMargem, MARGEM_REDUZIDA, podeReduzirMargem } from "@/lib/travaDaMargem.ts";

let conferencias = 0;
let falhas = 0;
function eq(obtido, esperado, descricao) {
  conferencias++;
  const a = JSON.stringify(obtido);
  const b = JSON.stringify(esperado);
  if (a !== b) {
    falhas++;
    console.log(`FALHA  ${descricao}\n       esperado ${b}, veio ${a}`);
  }
}
const ok = (condicao, descricao) => eq(!!condicao, true, descricao);

// ── 1. A regra do campo Margem ──
const minimo = (p) => `Mínimo ${p}% (tabela de preço). Para reduzir, peça o item 17 da rotina 201.`;
eq(erroDaMargem(16.99, 17, false), minimo("17"), "abaixo do piso, sem a permissão");
eq(erroDaMargem(17, 17, false), null, "igual ao piso");
eq(erroDaMargem(30, 17, false), null, "acima do piso");
eq(erroDaMargem(17.4, 17.5, false), minimo("17,5"), "o piso com vírgula");
eq(erroDaMargem(0, 0, false), null, "piso zero: zero passa (D2)");
eq(erroDaMargem(-0.01, 0, false), minimo("0"), "piso zero: negativa não passa (D2)");
eq(erroDaMargem(-1, null, false), minimo("0"), "sem margem na tabela vale zero, como o NVL");
eq(erroDaMargem(0, null, false), null, "sem margem na tabela: zero passa");
eq(erroDaMargem(1, 17, true), null, "com a permissão, qualquer margem");
eq(erroDaMargem(-5, 17, true), null, "com a permissão, até negativa (como hoje)");
eq(erroDaMargem(Number.NaN, 17, false), null, "percentual inválido tem o próprio erro, não este");

// ── 2. A permissão na sessão ──
eq(MARGEM_REDUZIDA, "201/17", "o código da permissão");
eq(podeReduzirMargem({ permissoes: ["201/17"] }), true, "com o item 17");
eq(podeReduzirMargem({ permissoes: [] }), false, "sem o item 17");
eq(podeReduzirMargem({ permissoes: ["201/170", "9815"] }), false, "código parecido não vale");
eq(podeReduzirMargem(null), false, "sem sessão, travado");
eq(podeReduzirMargem(undefined), false, "sessão ainda carregando, travado");
eq(podeReduzirMargem({}), false, "servidor anterior ao campo, travado");

// ── 3. As ligações ──
const ler = (c) => readFileSync(new URL(`../../../../${c}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const quadro = ler("client-new-kpi/components/simulador-preco/QuadroSimulacao.tsx");
const pagina = ler("client-new-kpi/app/simulador-preco/page.tsx");
const servico = ler("api-new-kpi/Application/Features/SimuladorPreco/PrePedidoService.cs");
const controller = ler("api-new-kpi/Controllers/SimuladorPrecoController.cs");
const consultas = ler("api-new-kpi/Infrastructure/Persistence/Queries/PrePedidoQueries.cs");
const permissoes = ler("api-new-kpi/Application/Features/Autenticacao/PermissoesDoWinthor.cs");

ok(/erroDaMargem\(lidos\.margem, props\.produto\.margem, props\.podeReduzirMargem\)/.test(quadro), "o quadro usa a regra, contra a margem do SQL");
ok(/const r = [^\n]*erroMargem === null/.test(quadro), "margem barrada não calcula: Confirmar e Adicionar ficam desligados");
ok(/podeReduzirMargem=\{podeReduzirMargem\(usuario\)\}/.test(pagina), "a página passa a permissão da sessão");
ok(permissoes.includes(`"${MARGEM_REDUZIDA}"`), "a API usa o mesmo código");
ok(/_prePedido\.GravarAsync\([\s\S]{0,160}PermissoesDoWinthor\.PodeReduzirMargem\(User\)/.test(controller), "a permissão da gravação vem do token");
{
  const ordem = ["// 3. filial", "// 4. repetidos", "// 4b. margem", "// 5. cadastro", "_repositorio.GravarAsync("].map((t) => servico.indexOf(t));
  ok(ordem.every((p, i) => p >= 0 && (i === 0 || p > ordem[i - 1])), "a margem é conferida depois da filial e antes de gravar");
}
{
  const sql = consultas.match(/public const string MargemDaTabela = """([\s\S]*?)"""/)?.[1].replace(/\s+/g, " ") ?? "";
  ok(/FROM PCTABPR/.test(sql) && /CODPROD = :pProd/.test(sql) && /NUMREGIAO = :pRegiao/.test(sql), "o piso é a PCTABPR do produto na região");
  ok(sql.indexOf(":pProd") < sql.indexOf(":pRegiao"), "a ordem dos binds: produto, região");
  ok(sql !== "" && !/INSERT|UPDATE|DELETE|MERGE/i.test(sql), "só leitura");
}

console.log(falhas === 0 ? `sp94: ${conferencias} conferências, todas passaram.` : `sp94: ${falhas} FALHA(S) em ${conferencias}.`);
process.exit(falhas === 0 ? 0 : 1);
