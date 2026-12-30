namespace Epoca.Kpi.Api.Domain.Entities;

/// <summary>O cabeçalho a gravar na <c>TAB_PRE_PEDIDO_CAB</c> (spec 2026-12-11, 7.3).</summary>
public sealed record CabecalhoPrePedidoNovo(
    int CodFornec,
    int CodPlPag,
    int CodFuncLanc,
    string? Obs1,
    string? Obs2,
    string? Obs3,
    long? Substitui = null);

/// <summary>
/// O resultado da gravação (etapa 4): <c>gravado</c> (commitado) ou <c>substituidoMudou</c> (o pré-pedido
/// a substituir não era mais Liberado quando a trava chegou; nada foi gravado).
/// </summary>
public sealed record ResultadoDaGravacao(string Tipo, long CodPrePedido, string Posicao, string? PosicaoDoSubstituido = null)
{
    public const string Gravado = "gravado";
    public const string SubstituidoMudou = "substituidoMudou";
}

/// <summary>O plano de uma filial, a gravar na <c>TAB_PRE_PEDIDO_PRAZO</c> (spec 2026-12-16, P2).</summary>
public sealed record PrazoPrePedidoNovo(string CodFilial, int CodPlPag);

/// <summary>Um termo de negociação, a gravar na <c>TAB_PRE_PEDIDO_TERMO</c>: <c>Dados</c> é o JSON (spec 2026-12-29, T6).</summary>
public sealed record TermoPrePedidoNovo(int NroTermo, string CodFilial, string Dados);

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
