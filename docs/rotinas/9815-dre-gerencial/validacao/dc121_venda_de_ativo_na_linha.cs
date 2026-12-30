#:project ../../../../api-new-kpi/api-new-kpi.csproj
#:property PublishAot=false

// dc121 — a venda de ativo chega à linha RECEITA VENDA ATIVO em C. Custo Principal (30/12/2026, DIVERGENCIAS.md §28).
//
// O defeito: desde 22/09/2026 a chave das linhas é a conta principal (8501), mas a venda de ativo
// — a única despesa com a chave escrita à mão no SQL — continuou saindo como 85, os dois dígitos de
// antes (§12). Sem linha com essa chave, o valor sumia: a RECEITA VENDA ATIVO saía 0,00 e o LUCRO
// LIQUIDO ficava menor que o das outras análises. Só nas filiais 25, 28 e 34, as que vendem ativo.
//
// A chave usada aqui é LIDA do SQL da API, e não repetida: é o que liga a consulta ao montador.
// Que ela é a mesma na apuração e no duplo clique quem confere é a dc61, no fonte.
//
// Rode da RAIZ do repositório:
//   dotnet run docs/rotinas/9815-dre-gerencial/validacao/dc121_venda_de_ativo_na_linha.cs -p:BaseOutputPath="$TEMP/dc121/"
//
// Não toca no banco.

using System.Text.RegularExpressions;
using Epoca.Kpi.Api.Application.Features.DreGerencial;
using Epoca.Kpi.Api.Application.Features.DreGerencial.Dtos;
using Epoca.Kpi.Api.Domain.Entities;
using Epoca.Kpi.Api.Infrastructure.Persistence.Queries;

var falhas = 0;
var n = 0;
void Afirmar(bool ok, string oque, string detalhe = "")
{
    n++;
    Console.WriteLine($"  {(ok ? "ok   " : "FALHA")} {oque}{(detalhe.Length > 0 ? "   " + detalhe : "")}");
    if (!ok) falhas++;
}

/// A chave que a consulta de despesas escreve na venda de ativo (o `union all` de PCNFSAID/PCPREST).
string ChaveDaVenda(string sql) =>
    Regex.Match(sql, @"union all\s+select '(\d+)' as GRUPOCONTA", RegexOptions.IgnoreCase) is { Success: true } m
        ? m.Groups[1].Value
        : throw new InvalidOperationException("não achei a venda de ativo na consulta");

LinhaEstruturaDre Linha(int id, string chave, string nome, string flags) => new()
{
    Id = id, CodGruConta = chave, Grupo = nome, InfContas = "N",
    AntesRo = flags[..1], AntesLl = flags[1..2], AntesLf = flags[2..],
};

DespesaDre Despesa(string chave, string flags, decimal valor, int lancamentos) => new()
{
    GrupoConta = chave,
    AntesRo = flags[..1], AntesLl = flags[1..2], AntesLf = flags[2..],
    MesAno = "08/2026", Mes = "08", Ano = 2026, VlRealizado = valor, QdeReg = lancamentos,
};

// A filial 28 em agosto/2026, reduzida: uma despesa, e os 225.000,00 do caminhão vendido.
ApuracaoDto Montar(string analise, string chaveDaDespesa, string linhaDaVenda, string nomeDaVenda, string sql) =>
    MontadorDre.Montar(
        [
            Linha(10, chaveDaDespesa, "DESPESA COMUM", "SSS"),
            Linha(20, "-20", "Sub-Total -> Despesas Operacionais", "SSS"),
            Linha(30, "-30", "RESULTADO OPERACIONAL", "NSS"),
            Linha(31, linhaDaVenda, nomeDaVenda, "NSS"),
            Linha(40, "-40", "LUCRO LIQUIDO", "NNS"),
        ],
        [new ColunaApuracao("08/2026", "Ago/2026", new DateOnly(2026, 8, 1), new DateOnly(2026, 8, 31),
            // `0 as QdeReg`: é assim que a consulta traz a venda (§6).
            [Despesa(chaveDaDespesa, "SSS", -1000m, 3), Despesa(ChaveDaVenda(sql), "NSS", 225000m, 0)], null)],
        new DespesasFiltroDto(["28"], new DateOnly(2026, 8, 1), new DateOnly(2026, 8, 31), "competencia", analise),
        0, [], ["8101"]);

Console.WriteLine("\n══ dc121 — a venda de ativo na linha dela ══\n");

// As linhas que o cadastro tem para a venda em cada análise. Na C. Custo Principal é a 8501, em toda filial (medido em 30/12/2026).
var analises = new (string Analise, string Despesa, string Linha, string Nome, string Sql)[]
{
    ("grupo-contas", "300", "400", "Outras Receitas", DreGerencialQueries.DespesasGrupoDeContas),
    ("conta-gerencial", "3000001", "4000004", "Receita Com Venda De Ativo", DreGerencialQueries.DespesasContaGerencial),
    ("ccusto-principal", "1001", "8501", "RECEITA VENDA ATIVO", DreGerencialQueries.DespesasCCustoPrincipal),
    ("centro-custo", "1001.01", "8501", "RECEITA VENDA ATIVO", DreGerencialQueries.DespesasCentroCusto),
};

foreach (var (analise, despesa, chave, nome, sql) in analises)
{
    var a = Montar(analise, despesa, chave, nome, sql);
    var venda = a.Linhas.Single(l => l.Descricao == nome);
    var lucro = a.Linhas.Single(l => l.Descricao == "LUCRO LIQUIDO").Total.Valor;

    Afirmar(venda.Total.Valor == 225000m, $"{analise}: a linha {nome} recebe a venda", $"{venda.Total.Valor}");
    Afirmar(lucro == 224000m, $"{analise}: e ela entra no LUCRO LIQUIDO", $"{lucro}");
    Afirmar(!venda.SemMovimento, $"{analise}: a linha aparece sem precisar de \"Mostrar zeradas\"");
    Afirmar(venda.Detalhe is { Tipo: "lancamentos", Bloco: "pos-operacional" } d && d.Chave == ChaveDaVenda(sql),
        $"{analise}: o duplo clique procura pela chave que a consulta escreve", $"{venda.Detalhe?.Chave} · {ChaveDaVenda(sql)}");
}

Console.WriteLine(falhas == 0 ? $"\n✓ dc121 passou — {n} conferências\n" : $"\n✗ {falhas} falha(s) de {n}\n");
return falhas == 0 ? 0 : 1;
