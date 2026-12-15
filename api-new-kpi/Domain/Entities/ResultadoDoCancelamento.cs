namespace Epoca.Kpi.Api.Domain.Entities;

/// <summary>O resultado do cancelamento (etapa 4, spec 7.2), pelo <see cref="Tipo"/>.</summary>
public sealed record ResultadoDoCancelamento(string Tipo, string? Posicao = null)
{
    /// <summary>Cancelado e commitado.</summary>
    public const string Cancelado = "cancelado";

    /// <summary>Não era mais Liberado nem Exportado quando a trava chegou: nada foi gravado.</summary>
    public const string MudouDePosicao = "mudouDePosicao";
}
