namespace Epoca.Kpi.Api.Domain.Entities;

/// <summary>O cabeçalho a gravar na <c>TAB_PRE_PEDIDO_CAB</c> (spec 2026-12-11, 7.3).</summary>
public sealed record CabecalhoPrePedidoNovo(
    int CodFornec,
    int CodPlPag,
    int CodFuncLanc,
    string? Obs1,
    string? Obs2,
    string? Obs3);

/// <summary>Um item a gravar na <c>TAB_PRE_PEDIDO_ITEM</c>, já com os valores das colunas.</summary>
public sealed record ItemPrePedidoNovo(
    int NroItem,
    int CodProd,
    string CodFilial,
    decimal QtPedida,
    decimal PrCompra,
    decimal PrNet,
    decimal PrFinal,
    decimal VlSt,
    decimal VlIpi,
    decimal PercIva,
    decimal PercAliqInt,
    decimal PercAliqExt);
