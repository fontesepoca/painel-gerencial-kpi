namespace Epoca.Kpi.Api.Domain.Entities;

/// <summary>
/// A conta de um item com o <c>PCEST</c> de hoje (<c>PrePedidoQueries.ContaDoItem</c>), 6 casas.
/// </summary>
public sealed class ContaDoItemPrePedido
{
    public int CodProd { get; init; }

    /// <summary>O <c>PCPRODUT.CODFORNEC</c>: o item só entra no pré-pedido do próprio fornecedor.</summary>
    public int? CodFornecProduto { get; init; }

    public decimal PercIva { get; init; }
    public decimal PercAliqInt { get; init; }
    public decimal PercAliqExt { get; init; }

    /// <summary>Custo com ST.</summary>
    public decimal Custo { get; init; }
    public decimal Net { get; init; }
    public decimal StEntrada { get; init; }

    /// <summary>O ST a 4 casas, como vai à coluna <c>VLST</c>.</summary>
    public decimal Vlst4 { get; init; }
    public decimal VlIpi { get; init; }
}
