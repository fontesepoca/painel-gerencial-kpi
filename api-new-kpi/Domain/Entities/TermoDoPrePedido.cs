namespace Epoca.Kpi.Api.Domain.Entities;

/// <summary>Um termo de negociação lido da <c>TAB_PRE_PEDIDO_TERMO</c> (spec 2026-12-29, seção 6).</summary>
public sealed class TermoDoPrePedido
{
    /// <summary>1, 2, 3… na ordem das filiais. Uma filial tem mais de um quando há outro cenário ou região.</summary>
    public int NroTermo { get; init; }
    public string CodFilial { get; init; } = string.Empty;

    /// <summary>O JSON do termo.</summary>
    public string Dados { get; init; } = string.Empty;
}
