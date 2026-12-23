namespace Epoca.Kpi.Api.Application.Features.Rentabilidade;

/// <summary>A apuração passou do <see cref="OpcoesDaRentabilidade.LimiteDeLinhas"/>: a leitura parou e o comando foi cancelado.</summary>
public sealed class LimiteDeLinhasException(int limite)
    : Exception($"A apuração passou do limite de {limite} linhas (Rentabilidade:LimiteDeLinhas).")
{
    public int Limite { get; } = limite;
}
