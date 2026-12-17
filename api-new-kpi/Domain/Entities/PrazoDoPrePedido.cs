namespace Epoca.Kpi.Api.Domain.Entities;

/// <summary>O plano de uma filial de um pré-pedido, lido da <c>TAB_PRE_PEDIDO_PRAZO</c> (spec 2026-12-16).</summary>
public sealed class PrazoDoPrePedido
{
    public long CodPrePedido { get; init; }
    public string CodFilial { get; init; } = string.Empty;
    public int CodPlPag { get; init; }

    /// <summary>Nula quando o plano não está mais na <c>PCPARCELASC</c>.</summary>
    public string? Descricao { get; init; }
}
