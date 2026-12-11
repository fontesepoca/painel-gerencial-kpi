using System.Text.Json.Serialization;

namespace Epoca.Kpi.Api.Application.Features.SimuladorPreco.Dtos;

/// <summary>Um plano de pagamento da <c>PCPARCELASC</c>.</summary>
public sealed record PlanoDto(int Codigo, string Descricao);

/// <summary>
/// A lista do quadro de gravação e o plano do fornecedor, que o quadro já deixa marcado (D5).
/// </summary>
public sealed record PlanosDePagamentoDto(IReadOnlyList<PlanoDto> Planos, int? CodParcelaDoFornecedor);

/// <summary>O que o carrinho calculou para o item: a API refaz com o banco de hoje e compara (D12).</summary>
public sealed record EsperadoDoItemDto(decimal Custo, decimal Net, decimal StEntrada, decimal VlIpi);

/// <summary>Um item do pré-pedido, como o front manda (spec 7.2).</summary>
/// <param name="Qtd">Decimal para a API recusar a fracionada com mensagem, e não com erro de formato.</param>
/// <param name="NetDigitado">Nulo = o custo é o da última compra.</param>
public sealed record ItemDoPrePedidoDto(
    int CodProd,
    string? CodFilial,
    decimal Qtd,
    decimal? NetDigitado,
    decimal PercIpi,
    EsperadoDoItemDto? Esperado);

/// <summary>O corpo do <c>POST /api/simulador-preco/pre-pedidos</c> (spec 7.2).</summary>
/// <param name="Base">O id da base do carrinho. Diferente da base da sessão (trocada em outra aba) = recusa:
/// o carrinho de uma base nunca é gravado na outra.</param>
public sealed record GravarPrePedidoRequest(
    int CodFornec,
    int CodPlPag,
    IReadOnlyList<string?>? Obs,
    IReadOnlyList<ItemDoPrePedidoDto>? Itens,
    string? Base = null);

/// <summary>Um campo que mudou entre o carrinho e o banco de hoje.</summary>
public sealed record DiferencaDoItemDto(int CodProd, string CodFilial, string Campo, decimal Carrinho, decimal Hoje);

/// <summary>Produto e filial.</summary>
public sealed record ProdutoFilialDto(int CodProd, string CodFilial);

/// <summary>
/// O resultado da gravação, pelo <c>Tipo</c>: <c>gravado</c> (com o número e a posição),
/// <c>mudou</c> (com as diferenças) ou <c>repetido</c> (com os repetidos). Os três voltam com 200:
/// o <c>apiClient</c> do front, em resposta não-2xx, guarda só a <c>mensagem</c> e descarta os
/// <c>dados</c>, onde vão as diferenças e os repetidos. Só <c>gravado</c> gravou.
/// </summary>
public sealed record RespostaDaGravacaoDto(
    string Tipo,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] long? CodPrePedido = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? Posicao = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] IReadOnlyList<DiferencaDoItemDto>? Diferencas = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] IReadOnlyList<ProdutoFilialDto>? Repetidos = null);
