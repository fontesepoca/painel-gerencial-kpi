namespace Epoca.Kpi.Api.Domain.Entities;

/// <summary>
/// Uma linha da lista de pré-pedidos, com os nomes das colunas do tracer da 9815
/// (<c>PrePedidoQueries.Lista</c>): o Dapper casa pelo nome, sem diferença de caixa.
/// </summary>
public sealed class LinhaDaListaPrePedido
{
    public long CodPrePedido { get; init; }
    public string Posicao { get; init; } = string.Empty;
    public int CodComprador { get; init; }
    public string? Comprador { get; init; }
    public int CodFornec { get; init; }
    public string? Fornecedor { get; init; }
    public int CodPlPag { get; init; }
    public string? DescPrazo { get; init; }
    public int? CodFuncLanc { get; init; }
    public string? FuncLanc { get; init; }
    public DateTime DtLanc { get; init; }
    public int? CodFuncExp { get; init; }
    public string? FuncExp { get; init; }
    public DateTime? DtExp { get; init; }
    public int? CodFuncCancela { get; init; }
    public string? FuncCan { get; init; }
    public DateTime? DtCancela { get; init; }
    public int? CodFuncLibera { get; init; }
    public string? FuncLibera { get; init; }
    public DateTime? DtLibera { get; init; }
    public string? Obs1 { get; init; }
    public string? Obs2 { get; init; }
    public string? Obs3 { get; init; }
    public string? Obs4 { get; init; }
    public string? MotivoPos { get; init; }

    /// <summary>Σ QTPEDIDA × PRFINAL de todos os itens; nulo num pré-pedido sem item.</summary>
    public decimal? Total { get; init; }
}
