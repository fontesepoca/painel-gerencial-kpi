namespace Epoca.Kpi.Api.Domain.Entities;

/// <summary>Uma linha da <c>PCPARCELASC</c>, como o quadro de gravação a mostra.</summary>
public sealed class PlanoDePagamento
{
    public int Codigo { get; init; }

    public string Descricao { get; init; } = string.Empty;
}
