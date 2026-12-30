#:project ../../../../api-new-kpi/api-new-kpi.csproj
#:property PublishAot=false

// dc120 — DESPESAS FINANCEIRAS (8101) aparece uma vez só e soma uma vez só (30/12/2026, DIVERGENCIAS.md §28).
//
// O defeito: com as filiais 24 e 34 em 2026 a linha saía DUAS vezes, com o mesmo valor, e o LUCRO
// LIQUIDO descontava os R$ 26.401,41 em dobro. O bloco de uma linha vem da CONTA do lançamento, e
// não do centro: um único lançamento de R$ 0,01 (RECNUM 20887615, filial 34, outubro/2026), numa
// conta que fica depois do RESULTADO OPERACIONAL, criou uma segunda linha do centro 8101. A regra
// da §24 desce a primeira para o mesmo lugar, e as duas passavam a ler a MESMA soma.
//
// O que este teste cobra: uma linha, o valor uma vez em todos os totais, e o duplo clique com os
// lançamentos dos dois lugares — senão o R$ 0,01 estaria na célula e não na lista.
//
// Rode da RAIZ do repositório:
//   dotnet run docs/rotinas/9815-dre-gerencial/validacao/dc120_despesas_financeiras_numa_linha_so.cs -p:BaseOutputPath="$TEMP/dc120/"
//
// Não toca no banco: a estrutura e as despesas são montadas à mão.

using System.Reflection;
using Epoca.Kpi.Api.Application.Common.Bases;
using Epoca.Kpi.Api.Application.Features.DreGerencial;
using Epoca.Kpi.Api.Application.Features.DreGerencial.Dtos;
using Epoca.Kpi.Api.Domain.Entities;
using Epoca.Kpi.Api.Domain.Interfaces;
using Epoca.Kpi.Api.Infrastructure.Persistence.Queries;
using Microsoft.Extensions.Logging.Abstractions;

var falhas = 0;
var n = 0;
void Afirmar(bool ok, string oque, string detalhe = "")
{
    n++;
    Console.WriteLine($"  {(ok ? "ok   " : "FALHA")} {oque}{(detalhe.Length > 0 ? "   " + detalhe : "")}");
    if (!ok) falhas++;
}

LinhaEstruturaDre Linha(int id, string chave, string nome, string flags) => new()
{
    Id = id, CodGruConta = chave, Grupo = nome, InfContas = "N",
    AntesRo = flags[..1], AntesLl = flags[1..2], AntesLf = flags[2..],
};

const string Financeiras = "DESPESAS FINANCEIRAS";
const string Lucro = "LUCRO LIQUIDO";

// A estrutura como o banco a entrega: a 8101 nos dois blocos quando existe o lançamento "de depois".
List<LinhaEstruturaDre> Estrutura(bool nosDoisLugares)
{
    var e = new List<LinhaEstruturaDre>
    {
        Linha(10, "1001", "ADMINISTRATIVO", "SSS"),
        Linha(11, "8101", Financeiras, "SSS"),
        Linha(20, "-20", "Sub-Total -> Despesas Operacionais", "SSS"),
        Linha(30, "-30", "RESULTADO OPERACIONAL", "NSS"),
        Linha(31, "8001", "RECEITAS FINANCEIRAS", "NSS"),
    };
    if (nosDoisLugares) e.Add(Linha(32, "8101", Financeiras, "NSS"));
    e.Add(Linha(33, "8501", "RECEITA VENDA ATIVO", "NSS"));
    e.Add(Linha(40, "-40", Lucro, "NNS"));
    return e;
}

DespesaDre Despesa(string mes, string chave, string flags, decimal valor) => new()
{
    GrupoConta = chave,
    AntesRo = flags[..1], AntesLl = flags[1..2], AntesLf = flags[2..],
    MesAno = $"{mes}/2026", Mes = mes, Ano = 2026, VlRealizado = valor, QdeReg = 1,
};

ColunaApuracao Coluna(int mes, List<DespesaDre> despesas, List<DespesaDre>? abertos = null, List<DespesaDre>? confirmados = null)
{
    var inicio = new DateOnly(2026, mes, 1);
    return new($"{mes:00}/2026", $"{mes:00}/2026", inicio, inicio.AddMonths(1).AddDays(-1), despesas, null,
        Abertos: abertos, Confirmados: confirmados);
}

ApuracaoDto Montar(List<LinhaEstruturaDre> estrutura, string[] centros, ColunaApuracao[] colunas, string analise = "ccusto-principal") =>
    MontadorDre.Montar(
        estrutura, colunas,
        new DespesasFiltroDto(["24", "34"], colunas[0].DataInicio, colunas[^1].DataFim, "competencia", analise),
        0, [], centros);

List<LinhaDreDto> Linhas(ApuracaoDto a, string nome) => a.Linhas.Where(l => l.Descricao == nome).ToList();
decimal Valor(ApuracaoDto a, string nome) => Linhas(a, nome).Single().Total.Valor;
int Pos(ApuracaoDto a, string nome) => a.Linhas.ToList().FindIndex(l => l.Descricao == nome);

// Setembro: a 8101 só no lugar de sempre. Outubro: o mesmo, mais o centavo no outro lugar.
ColunaApuracao[] doisMeses =
[
    Coluna(9, [Despesa("09", "1001", "SSS", -100m), Despesa("09", "8101", "SSS", -30m), Despesa("09", "8001", "NSS", 50m)]),
    Coluna(10, [Despesa("10", "1001", "SSS", -100m), Despesa("10", "8101", "SSS", -12m), Despesa("10", "8101", "NSS", 0.01m), Despesa("10", "8001", "NSS", 50m)]),
];

Console.WriteLine("\n══ dc120 — DESPESAS FINANCEIRAS numa linha só ══\n");

// ── 1. Com lançamento nos dois lugares ──────────────────────────────────────────────────────
var a = Montar(Estrutura(true), ["8101"], doisMeses);
Afirmar(Linhas(a, Financeiras).Count == 1, "a linha aparece uma vez", $"apareceu {Linhas(a, Financeiras).Count}");
var linha = Linhas(a, Financeiras)[0];
Afirmar(linha.Total.Valor == -41.99m, "com os lançamentos dos dois lugares", $"{linha.Total.Valor}");
Afirmar(linha.Valores.Select(v => v.Valor).SequenceEqual([-30m, -11.99m]), "mês a mês", string.Join(" · ", linha.Valores.Select(v => v.Valor)));
Afirmar(Valor(a, Lucro) == -141.99m, "o LUCRO LIQUIDO desconta uma vez", $"{Valor(a, Lucro)}");
Afirmar(Valor(a, Lucro) == Valor(Montar(Estrutura(true).Where(l => l.Id != 32).ToList(), ["8101"], doisMeses), Lucro),
    "e é o mesmo de quando a segunda linha nem existe");
Afirmar(Valor(a, "Sub-Total -> Despesas Operacionais") == -200m, "o Sub-Total segue sem a 8101", $"{Valor(a, "Sub-Total -> Despesas Operacionais")}");
Afirmar(Pos(a, Financeiras) == Pos(a, Lucro) - 1, "no lugar da §24: logo antes do LUCRO LIQUIDO",
    string.Join(" | ", a.Linhas.Select(l => l.Descricao)));
// A ordem que cada usuário salvou guarda esta chave: com outra, a linha dele sairia do lugar.
Afirmar(Linhas(a, Financeiras).Select(l => l.ChaveOrdem).SequenceEqual(["8101|NSS"]), "com a chave de ordem de sempre",
    string.Join(" · ", Linhas(a, Financeiras).Select(l => l.ChaveOrdem)));
// O cadastro já teve linha repetida (PNEUS E CAMARAS, §14): duas iguais também são uma só.
var repetida = Montar([Linha(9, "8101", Financeiras, "SSS"), .. Estrutura(true)], ["8101"], doisMeses);
Afirmar(Linhas(repetida, Financeiras).Count == 1 && Valor(repetida, Lucro) == -141.99m, "a mesma linha repetida no cadastro também não soma de novo",
    $"{Linhas(repetida, Financeiras).Count} linha(s) · {Valor(repetida, Lucro)}");

// ── 2. O duplo clique soma a célula ─────────────────────────────────────────────────────────
// O bloco diz em que lugar o detalhamento procura. A soma tem de ser a da célula, em todo caso.
Afirmar(linha.Detalhe is { Bloco: "antes-do-lucro", Chave: "8101" }, "com lançamento nos dois lugares, procura nos dois",
    $"{linha.Detalhe?.Bloco}/{linha.Detalhe?.Chave}");
var soUm = Montar(Estrutura(false), ["8101"], [doisMeses[0]]);
Afirmar(Linhas(soUm, Financeiras).Single().Detalhe is { Bloco: "operacional" }, "sem o segundo, continua no lugar de sempre",
    $"{Linhas(soUm, Financeiras).Single().Detalhe?.Bloco}");
var vazia = Montar(Estrutura(true), ["8101"], [doisMeses[0]]);
Afirmar(Linhas(vazia, Financeiras) is [{ Detalhe.Bloco: "operacional", Total.Valor: -30m }],
    "a segunda linha sem valor nenhum também some, e o duplo clique não muda",
    string.Join(" · ", Linhas(vazia, Financeiras).Select(l => $"{l.Total.Valor}/{l.Detalhe?.Bloco}")));

var dois = DreDetalheQueries.PredicadoDoBloco("antes-do-lucro");
Afirmar(dois.Contains("LUCRO LIQUIDO") && !dois.Contains("RESULTADO OPERACIONAL"), "a consulta pega tudo o que fica antes do LUCRO LIQUIDO, dos dois lados do RESULTADO OPERACIONAL");
Afirmar(dois.Contains("@@OU_CONTA_SUBIDA@@"), "inclusive as contas que a base sobe (Manutencao De Veiculos, PNEUS E CAMARAS)");
var recusado = false;
try { DreDetalheQueries.PredicadoDoBloco("operacional or 1=1"); } catch (ArgumentOutOfRangeException) { recusado = true; }
Afirmar(recusado, "bloco fora da lista é recusado antes de virar SQL");

// O serviço só deixa passar bloco que conhece, no duplo clique e na exportação dos detalhes.
async Task<string> AbrirDetalhe(string? bloco)
{
    var repositorio = DispatchProxy.Create<IDreGerencialRepository, RepositorioFalso>();
    var servico = new DreGerencialService(repositorio, DispatchProxy.Create<IBaseAtual, BaseFalsa>(), NullLogger<DreGerencialService>.Instance);
    var r = await servico.ObterDetalheAsync(new DetalheFiltroDto(
        ["24", "34"], new DateOnly(2026, 10, 1), new DateOnly(2026, 10, 31), "competencia", "ccusto-principal", "lancamentos", bloco, "8101"));
    return r.Sucesso ? $"consultou {((RepositorioFalso)(object)repositorio).Bloco}" : "recusou";
}

var aberto = await AbrirDetalhe(linha.Detalhe?.Bloco);
Afirmar(aberto == "consultou antes-do-lucro", "o duplo clique da linha chega à consulta com o bloco dela", aberto);
Afirmar(await AbrirDetalhe("qualquer") == "recusou", "e um bloco desconhecido continua recusado");
var lote = new LoteFiltroDto(["24", "34"], "competencia", "ccusto-principal",
    [new(new DateOnly(2026, 10, 1), new DateOnly(2026, 10, 31))], [new(1, "lancamentos", linha.Detalhe?.Bloco, "8101")]);
Afirmar(LoteDeDetalhe.Validar(lote) is null, "e a exportação dos detalhes aceita o bloco da linha", LoteDeDetalhe.Validar(lote) ?? "");

// ── 3. Provisionado e Confirmado também uma vez ─────────────────────────────────────────────
var comAbertos = Montar(Estrutura(true), ["8101"],
[
    Coluna(10, [Despesa("10", "8101", "SSS", -12m)],
        abertos: [Despesa("10", "8101", "SSS", -5m), Despesa("10", "8101", "NSS", -2m)],
        confirmados: [Despesa("10", "8101", "SSS", -3m)]),
]);
var aberta = Linhas(comAbertos, Financeiras);
Afirmar(aberta.Count == 1 && aberta[0].Total.Provisionado == -7m, "o Provisionado da linha soma os dois lugares", $"{aberta[0].Total.Provisionado}");
Afirmar(comAbertos.Linhas.Single(l => l.Descricao == Lucro).Total is { Provisionado: -7m, Confirmado: -3m },
    "e entra uma vez no LUCRO LIQUIDO, como o Confirmado",
    $"{comAbertos.Linhas.Single(l => l.Descricao == Lucro).Total}");
Afirmar(aberta[0].Detalhe is { Bloco: "antes-do-lucro" }, "um título só em aberto no segundo lugar também alarga o duplo clique", $"{aberta[0].Detalhe?.Bloco}");

// ── 4. Onde a regra não vale, nada muda ─────────────────────────────────────────────────────
// Sem a regra da §24 (Minas Rural) as duas linhas são de blocos diferentes, cada uma com o seu valor: é o DRE da 9815.
var semRegra = Montar(Estrutura(true), [], doisMeses);
Afirmar(Linhas(semRegra, Financeiras).Select(l => (l.Total.Valor, l.Detalhe?.Bloco)).SequenceEqual([(-42m, "operacional"), (0.01m, "pos-operacional")]),
    "sem a regra da base, as duas linhas continuam, cada uma com o seu", string.Join(" · ", Linhas(semRegra, Financeiras).Select(l => $"{l.Total.Valor}/{l.Detalhe?.Bloco}")));
Afirmar(Valor(semRegra, Lucro) == Valor(a, Lucro), "e o LUCRO LIQUIDO é o mesmo com e sem a regra", $"{Valor(semRegra, Lucro)}");
var gerencial = Montar(Estrutura(true), ["8101"], doisMeses, "conta-gerencial");
Afirmar(Linhas(gerencial, Financeiras).Count == 2, "nas outras análises a regra não existe");

Console.WriteLine(falhas == 0 ? $"\n✓ dc120 passou — {n} conferências\n" : $"\n✗ {falhas} falha(s) de {n}\n");
return falhas == 0 ? 0 : 1;

/// <summary>Guarda o bloco com que a consulta foi chamada; qualquer outra chamada lança.</summary>
public class RepositorioFalso : DispatchProxy
{
    public string? Bloco { get; private set; }

    protected override object? Invoke(MethodInfo? metodo, object?[]? args)
    {
        if (metodo!.Name != nameof(IDreGerencialRepository.ObterDetalheLancamentosAsync)) throw new NotSupportedException(metodo.Name);
        Bloco = (string)args![5]!;
        return Task.FromResult<IReadOnlyList<DetalheLancamentoDre>>([]);
    }
}

public class BaseFalsa : DispatchProxy
{
    protected override object? Invoke(MethodInfo? metodo, object?[]? args) =>
        new BaseConfigurada("teste", "Base de teste", "", null!);
}
