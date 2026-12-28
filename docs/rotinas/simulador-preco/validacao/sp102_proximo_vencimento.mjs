/**
 * sp102: o "Próx. venc." na grade (spec 2026-12-28-simulador-proximo-vencimento; aprovada pelo Gabriel em
 * 28/12/2026): a menor data de validade do que há em estoque, por filial e produto, da VW_DTVALIDADE_HARPIA —
 * o "Prox Vencimento" da 9815. Só leitura, no fim do grupo Estoque. Vermelho se venceu, âmbar até 90 dias.
 * Desde a conferência do mesmo dia, a data vem numa consulta À PARTE: a view lê outro banco, e a falha dela não pode
 * derrubar a grade. Lê o SQL, o C# e a tela como texto. Sem banco (ver a sp101 e a sp103).
 *
 *   node --experimental-strip-types --no-warnings --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs docs/rotinas/simulador-preco/validacao/sp102_proximo_vencimento.mjs
 */
import { readFileSync } from "node:fs";

const ler = (c) => readFileSync(c, "utf8").replace(/\r\n/g, "\n");
const queries = ler("api-new-kpi/Infrastructure/Persistence/Queries/SimuladorPrecoQueries.cs");
const servico = ler("api-new-kpi/Application/Features/SimuladorPreco/SimuladorPrecoService.cs");
const repositorio = ler("api-new-kpi/Infrastructure/Persistence/Repositories/SimuladorPrecoRepository.cs");
const entidade = (() => { try { return ler("api-new-kpi/Domain/Entities/VencimentoDoProduto.cs"); } catch { return ""; } })();
const dtos = ler("api-new-kpi/Application/Features/SimuladorPreco/Dtos/SimuladorPrecoDtos.cs");
const tipos = ler("client-new-kpi/types/simulador-preco.ts");
const lib = ler("client-new-kpi/lib/simuladorPreco.ts");
const tabela = ler("client-new-kpi/components/simulador-preco/TabelaSimulador.tsx");
const css = ler("client-new-kpi/app/globals.css");

let conferencias = 0;
let falhas = 0;
function ok(condicao, descricao, detalhe = "") {
  conferencias++;
  if (!condicao) {
    falhas++;
    console.log(`FALHA  ${descricao}${detalhe ? `\n       ${detalhe}` : ""}`);
  }
}
const eq = (a, b, d) => ok(JSON.stringify(a) === JSON.stringify(b), d, `esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`);

// ── 1. O SQL: À PARTE da consulta da grade (a view lê outro banco e pode falhar), com a conta da 9815 ──
const constantes = Object.fromEntries([...queries.matchAll(/const string (\w+) = \$*"""([\s\S]*?)"""/g)].map((m) => [m[1], m[2].replace(/\s+/g, " ").trim()]));
const paginada = constantes.ConsultaPaginada ?? "HARPIA";
const vencimentos = constantes.ProximosVencimentos ?? "";
ok(!/HARPIA|PROXVENCIMENTO/.test(paginada) && !/HARPIA/.test(constantes.Consulta ?? "HARPIA"),
  "a consulta da grade NÃO lê a view: em 28/12/2026 o ORA-02019 dela derrubou a grade inteira na homologação");
ok(/^SELECT X\.CODFILIAL AS CODFILIAL, X\.CODPROD AS CODPROD, MIN\(X\.DTVAL\) AS PROXVENCIMENTO FROM/.test(vencimentos), "a MENOR data, com os aliases que o Dapper casa");
ok(/GROUP BY X\.CODFILIAL, X\.CODPROD$/.test(vencimentos), "por filial e produto");
ok(/FROM VW_DTVALIDADE_HARPIA H WHERE H\.QTEST > 0 /.test(vencimentos), "só o que tem estoque, como a 9815");
ok(/TO_NUMBER\(H\.CODPROD DEFAULT NULL ON CONVERSION ERROR\) AS CODPROD/.test(vencimentos), "o código é texto na view: vira número, e um código inválido não derruba a busca");
ok(/INSTR\(:filiais, ',' \|\| H\.CODFILIAL \|\| ','\) > 0/.test(vencimentos) && /INSTR\(:produtos, ',' \|\| TO_CHAR\(X\.CODPROD\) \|\| ','\) > 0/.test(vencimentos), "só as filiais e os produtos da página");
eq([...vencimentos.matchAll(/:(\w+)/g)].map((m) => m[1]), ["filiais", "produtos"], "dois binds, nesta ordem");
const metodo = repositorio.slice(repositorio.indexOf("ObterProximosVencimentosAsync("));
ok(/parametros\.Add\("filiais"[\s\S]*?parametros\.Add\(\s*"produtos"/.test(metodo.slice(0, 1800)), "o repositório liga os binds na ordem do SQL");
ok(/commandTimeout: TempoLimiteDoVencimento/.test(metodo.slice(0, 1800)) && /TempoLimiteDoVencimento = 5;/.test(repositorio), "espera no máximo 5 s: a grade não fica presa pela data");
const buscar = servico.slice(servico.indexOf("BuscarVencimentosAsync("+"\n") > 0 ? servico.indexOf("BuscarVencimentosAsync("+"\n") : servico.length);
ok(/catch \(Exception e\) when \(!cancellationToken\.IsCancellationRequested\)/.test(buscar), "a falha da data fica no serviço: a grade abre sem ela");
ok(/_logger\.LogWarning\(/.test(buscar) && !/LogWarning\(\s*e\b/.test(buscar) && !/e\.Message/.test(buscar), "o log leva só o tipo e o código: a mensagem do Oracle pode citar o outro banco");
eq((servico.match(/await BuscarVencimentosAsync\(/g) ?? []).length, 1, "só a grade busca a data: o papel não a mostra (V6)");

// ── 2. O C# e os tipos ──
ok(/public DateTime\? ProxVencimento \{ get; init; \}/.test(entidade), "a entidade: data que pode faltar");
ok(!/ProxVencimento/.test(ler("api-new-kpi/Domain/Entities/ProdutoSimulado.cs")), "a linha do SQL da grade não tem a data: ela vem da outra consulta");
ok(/DateTime\? ProxVencimento = null\);/.test(dtos), "o DTO da linha: a data entra depois, e pode faltar");
ok(/bool VencimentoIndisponivel = false\);/.test(dtos), "a resposta diz quando a data não pôde ser buscada");
ok(/vencimentoIndisponivel\?: boolean;/.test(tipos), "o front também sabe");
const daLinha = tipos.slice(tipos.indexOf("export interface ProdutoSimulado {"), tipos.indexOf("\n}", tipos.indexOf("export interface ProdutoSimulado {")));
ok(/proxVencimento: string \| null;/.test(daLinha), "o tipo da linha");
ok(/proxVencimento: null,/.test(lib), "produto novo: sem data");

// ── 3. A regra: dias, cor, texto e dica ──
const regra = await import("@/lib/proximoVencimento").catch(() => null);
ok(regra !== null, "existe lib/proximoVencimento.ts");
if (regra) {
  const { DIAS_DO_AVISO, diasParaVencer, sinalDoVencimento, textoDoVencimento, dicaDoVencimento } = regra;
  const hoje = new Date(2026, 11, 28, 23, 50); // quase meia-noite: a hora não muda o dia
  eq(DIAS_DO_AVISO, 90, "o aviso é de 90 dias");
  eq(diasParaVencer("2027-06-06T00:00:00", hoje), 160, "06/06/2027 visto em 28/12/2026: 160 dias");
  eq(diasParaVencer("2026-12-28T00:00:00", hoje), 0, "vence hoje: 0");
  eq(diasParaVencer("2026-12-27T00:00:00", hoje), -1, "venceu ontem: −1");
  eq([diasParaVencer(null, hoje), diasParaVencer(undefined, hoje), diasParaVencer("lixo", hoje)], [null, null, null], "sem data ou data inválida: nulo");
  eq([-1, 0, 90, 91, null].map(sinalDoVencimento), ["vencido", "perto", "perto", null, null], "vermelho só depois de vencer; âmbar de hoje até 90 dias");
  eq([textoDoVencimento("2027-06-06T00:00:00"), textoDoVencimento(null), textoDoVencimento("lixo")], ["06/06/27", "—", "—"], "dd/mm/aa, ou traço");
  ok(/06\/06\/2027.*160 dias/.test(dicaDoVencimento("2027-06-06T00:00:00", hoje)), "a dica diz a data inteira e quantos dias faltam");
  ok(/hoje/i.test(dicaDoVencimento("2026-12-28T00:00:00", hoje)), "a dica de quem vence hoje");
  ok(/amanhã|1 dia\b/.test(dicaDoVencimento("2026-12-29T00:00:00", hoje)), "1 dia no singular");
  ok(/venceu/i.test(dicaDoVencimento("2026-12-20T00:00:00", hoje)) && /8 dias/.test(dicaDoVencimento("2026-12-20T00:00:00", hoje)), "a dica de quem já venceu");
  ok(/não quer dizer que não vence/i.test(dicaDoVencimento(null, hoje)), "sem data: a dica explica o traço");
  ok(/não foi possível/i.test(dicaDoVencimento(null, hoje, true)) && !/sem data/i.test(dicaDoVencimento(null, hoje, true)), "busca que falhou: a dica não diz que falta data");
}

// ── 4. A coluna: a última do Estoque, só leitura ──
const { COLUNAS_DA_GRADE, GRUPOS_DA_GRADE } = await import("@/lib/colunasDaGrade");
const { GRUPOS_RECOLHIVEIS } = await import("@/lib/gruposRecolhiveis");
eq(COLUNAS_DA_GRADE.filter((c) => c.grupo === "estoque").map((c) => [c.id, c.rotulo, c.posicao]),
  [["estoqueGer", "Estoque ger.", 7], ["qtReserv", "QT reserv.", 8], ["qtBloq", "QT bloq.", 9], ["estoqueDisp", "Estoque disp.", 10], ["proxVencimento", "Próx. venc.", 11]],
  "Estoque com 5 colunas, o Próx. venc. por último");
eq(GRUPOS_RECOLHIVEIS.find((g) => g.id === "estoque"), { id: "estoque", primeira: 7, colunas: 5, fica: 10 }, "encolhido, o Estoque continua no Estoque disp.");
const cabecalho = tabela.slice(tabela.indexOf('<th className="celula-descricao largura-codigo-e-produto'), tabela.indexOf("<CabecalhoReforma />"));
const [disp, venc, vendas] = ["Estoque disp.\n", "Próx. venc.\n", "{meses[3]}</th>"].map((t) => cabecalho.indexOf(t));
ok(disp > 0 && venc > disp && vendas > venc, "no cabeçalho, entre o Estoque disp. e as Vendas", JSON.stringify([disp, venc, vendas]));
const celula = tabela.indexOf("<CelulaDoVencimento data={p.proxVencimento ?? null} novo={novo} indisponivel={vencimentoIndisponivel} />");
ok(celula > tabela.indexOf("{quantidade(p.estoqueDisponivel)}") && celula < tabela.indexOf("{quantidade(p.qtVendMes3)}"), "a célula, na mesma ordem");
ok(/function CelulaDoVencimento[\s\S]{0,700}title=\{dicaDoVencimento\(data, hoje, indisponivel\)\}[\s\S]{0,60}\{textoDoVencimento\(data\)\}/.test(tabela), "a célula mostra a data e, no hover, a dica");
ok(/vencimentoIndisponivel && <span className="block font-normal normal-case tracking-normal">indisponível<\/span>/.test(cabecalho), "busca que falhou: o título diz \"indisponível\", sem precisar do hover");
ok(/vencimentoIndisponivel=\{consulta\.data\?\.vencimentoIndisponivel \?\? false\}/.test(ler("client-new-kpi/app/simulador-preco/page.tsx")), "a página passa o aviso da resposta");
ok(!/data-campo="proxVencimento"/.test(tabela), "só leitura: fora do Tab e das setas");
ok(/COR_DO_VENCIMENTO = \{[^}]*vencido: "[^"]*--negative[^}]*perto: "[^"]*--warning/.test(tabela), "as cores são as variáveis dos dois temas");

// ── 5. As faixas de cor do globals.css andaram junto, e o papel não mudou ──
for (const id of ["entrada", "custo", "saida"]) {
  const g = GRUPOS_DA_GRADE.find((x) => x.id === id);
  eq(css.split(`:nth-child(n + ${g.primeira}):nth-child(-n + ${g.ultima})`).length - 1, 4, `${id}: a faixa ${g.primeira}–${g.ultima}, no cabeçalho e no corpo, nos dois temas`);
}
ok(!/proxVencimento/.test(ler("client-new-kpi/components/simulador-preco/relatorio/BlocoDoProduto.tsx")), "o papel não mostra a data (V6)");

console.log(`sp102: ${conferencias} conferências, ${falhas} falha(s).`);
if (falhas > 0) process.exit(1);
