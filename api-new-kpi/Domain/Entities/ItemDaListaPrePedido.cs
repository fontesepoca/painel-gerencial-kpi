namespace Epoca.Kpi.Api.Domain.Entities;

/// <summary>Um item do pré-pedido, com as colunas da grade que o pré-pedido grava (D19 da etapa 3).</summary>
public sealed class ItemDaListaPrePedido
{
    public string CodFilial { get; init; } = string.Empty;
    public int CodProd { get; init; }

    /// <summary>Nula quando o produto não está na <c>PCPRODUT</c>.</summary>
    public string? Descricao { get; init; }

    public decimal PrCompra { get; init; }
    public decimal PrNet { get; init; }
    public decimal VlSt { get; init; }
    public decimal PercIva { get; init; }
    public decimal PercAliqInt { get; init; }
    public decimal PercAliqExt { get; init; }
    public decimal QtPedida { get; init; }
    public decimal VlIpi { get; init; }
    public decimal PrFinal { get; init; }
}
