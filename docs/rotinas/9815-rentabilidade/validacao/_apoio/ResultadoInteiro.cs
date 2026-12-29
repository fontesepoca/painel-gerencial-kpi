using System.Text.Json;
using Epoca.Kpi.Api.Application.Common.Bases;
using Epoca.Kpi.Api.Application.Features.Rentabilidade;
using Epoca.Kpi.Api.Application.Features.Rentabilidade.Dtos;

namespace ApoioDaValidacao;

/// <summary>A apuração inteira, juntada dos pacotes como a tela a junta (ESPECIFICACAO_MUITAS_LINHAS §4.2).</summary>
public sealed record ResultadoInteiro(
    IReadOnlyList<ColunaDto> Colunas,
    IReadOnlyList<object?[]> Linhas,
    IReadOnlyList<object?> Rodape,
    decimal? PercentualDespesas,
    DateOnly? EstoqueApuradoEm,
    ApuracaoRentabilidadeDto FiltroAplicado,
    BaseDto Base,
    ComparadoInteiro? Comparacao)
{
    /// <summary><c>null</c> = o fluxo não chegou ao <c>fim</c>. Lança se a quantidade não é a que o <c>fim</c> diz.</summary>
    public static ResultadoInteiro? De(IReadOnlyList<PacoteDaApuracao> pacotes)
    {
        if (pacotes.LastOrDefault()?.Dados is not FimDaApuracao fim) return null;
        var cabecalho = pacotes.Select(p => p.Dados).OfType<CabecalhoDaApuracao>().Single();
        var blocos = pacotes.Select(p => p.Dados).OfType<LinhasDaApuracao>().ToList();
        List<object?[]> linhas = [.. blocos.SelectMany(b => b.Linhas)];
        if (linhas.Count != fim.Quantidade) throw new InvalidOperationException($"O fim diz {fim.Quantidade} linhas, e vieram {linhas.Count}.");

        return new ResultadoInteiro(
            cabecalho.Colunas, linhas, fim.Rodape, cabecalho.PercentualDespesas, cabecalho.EstoqueApuradoEm, cabecalho.FiltroAplicado, cabecalho.Base,
            cabecalho.Comparacao is not { } c ? null : new ComparadoInteiro(
                [.. blocos.SelectMany(b => b.Comparado!).Select(Celulas)], fim.RodapeDoComparado!, c.PercentualDespesas, c.EstoqueApuradoEm));
    }

    /// <summary>As métricas do comparado saem da API já em texto: aqui voltam a ser números.</summary>
    public static object?[] Celulas(LinhaPronta linha) =>
        [.. JsonSerializer.Deserialize<JsonElement[]>(linha.Json)!.Select(v => v.ValueKind == JsonValueKind.Null ? (object?)null : v.GetDecimal())];
}

/// <summary>O segundo período: a linha <c>i</c> é a do mesmo agrupamento da linha <c>i</c> do principal, só com as métricas.</summary>
public sealed record ComparadoInteiro(
    IReadOnlyList<object?[]> Linhas, IReadOnlyList<object?> Rodape, decimal? PercentualDespesas, DateOnly? EstoqueApuradoEm);
