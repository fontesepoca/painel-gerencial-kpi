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
/// <param name="Margem">A margem (%) que o item usou, para a trava da margem (spec 2026-12-22). Não é
/// gravada. Nula = o item entrou no carrinho antes da trava.</param>
/// <param name="NumRegiao">A região do preço do item: é nela que a margem da tabela é lida. Nula = a do
/// vínculo do comprador na filial.</param>
public sealed record ItemDoPrePedidoDto(
    int CodProd,
    string? CodFilial,
    decimal Qtd,
    decimal? NetDigitado,
    decimal PercIpi,
    EsperadoDoItemDto? Esperado,
    decimal? Margem = null,
    int? NumRegiao = null);

/// <summary>O plano de pagamento de uma filial (prazo por filial, spec 2026-12-16, seção 6).</summary>
public sealed record PrazoDaFilialDto(string? CodFilial, int CodPlPag);

/// <summary>O corpo do <c>POST /api/simulador-preco/pre-pedidos</c> (spec 7.2).</summary>
/// <param name="Prazos">Um plano por filial dos itens (16/12/2026; era um <c>CodPlPag</c> só). O plano do
/// cabeçalho é calculado pela API: o da menor filial (P3).</param>
/// <param name="Base">O id da base do carrinho. Diferente da base da sessão (trocada em outra aba) = recusa:
/// o carrinho de uma base nunca é gravado na outra.</param>
/// <param name="Termos">Os termos de negociação (spec 2026-12-29): cada item em um, e só um. Obrigatório.</param>
public sealed record GravarPrePedidoRequest(
    int CodFornec,
    IReadOnlyList<PrazoDaFilialDto>? Prazos,
    IReadOnlyList<string?>? Obs,
    IReadOnlyList<ItemDoPrePedidoDto>? Itens,
    string? Base = null,
    long? Substitui = null,
    IReadOnlyList<TermoDoPedidoDto?>? Termos = null);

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
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] IReadOnlyList<ProdutoFilialDto>? Repetidos = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] long? Substituido = null);

// ── Etapa 3: a lista e os itens (spec docs/superpowers/specs/2026-12-11-simulador-exportar-pre-pedido-design.md) ──

/// <summary>
/// O plano de uma filial, lido da <c>TAB_PRE_PEDIDO_PRAZO</c> (spec 2026-12-16). <c>Descricao</c> como a
/// <c>Prazo</c> da lista ("… dias"); "" quando o plano saiu da <c>PCPARCELASC</c>.
/// </summary>
public sealed record PrazoDaFilialLidoDto(string CodFilial, int CodPlPag, string Descricao);

/// <summary>Quem e quando: lançou, exportou, cancelou ou liberou.</summary>
public sealed record FuncionarioEDataDto(int? Matricula, string? Nome, DateTime Data);

/// <summary>
/// Uma linha da lista (spec 6): as colunas da 9815, na ordem dela. A posição vai crua (<c>L</c>,
/// <c>E</c>…); o nome é do front (D9). <c>Total</c> soma todas as filiais (D15).
/// </summary>
/// <summary>
/// Um pré-pedido pelo número (etapa 4, spec 7.1): cabeçalho, itens e o que impede alterar (D6, D17,
/// D18; vazio = pode alterar). <c>Obs</c> são OBS1..OBS3, vazias como "". <c>Termos</c> é a negociação gravada
/// (spec 2026-12-29); vazia no pré-pedido da 9815 e no de antes dela.
/// </summary>
public sealed record PrePedidoCompletoDto(
    long CodPrePedido,
    string Posicao,
    int CodFornec,
    string Fornecedor,
    int CodPlPag,
    IReadOnlyList<string> Obs,
    IReadOnlyList<ItemDaListaDto> Itens,
    IReadOnlyList<string> ImpedimentosDeAlterar,
    IReadOnlyList<PrazoDaFilialLidoDto> Prazos,
    IReadOnlyList<TermoDoPedidoDto> Termos);

/// <summary>O corpo do <c>POST pre-pedidos/{numero}/cancelar</c> (etapa 4, spec 7.2).</summary>
public sealed record CancelarPrePedidoRequest(string? Motivo);

/// <summary>A resposta do cancelamento: o número e a posição nova ('C').</summary>
public sealed record RespostaDoCancelamentoDto(long CodPrePedido, string Posicao);

public sealed record LinhaDaListaDto(
    long CodPrePedido,
    string Posicao,
    string? Motivo,
    int CodComprador,
    string Comprador,
    int CodFornec,
    string Fornecedor,
    int CodPlPag,
    string Prazo,
    decimal Total,
    FuncionarioEDataDto Lancado,
    FuncionarioEDataDto? Exportado,
    FuncionarioEDataDto? Cancelado,
    FuncionarioEDataDto? Liberado,
    IReadOnlyList<string> Obs,
    IReadOnlyList<PrazoDaFilialLidoDto> Prazos);

/// <summary>Um item, com as colunas da grade que o pré-pedido grava (D19).</summary>
public sealed record ItemDaListaDto(
    string CodFilial,
    int CodProd,
    string? Descricao,
    decimal PrCompra,
    decimal PrNet,
    decimal VlSt,
    decimal PercIva,
    decimal PercAliqInt,
    decimal PercAliqExt,
    decimal QtPedida,
    decimal VlIpi,
    decimal PrFinal);

// ── A impressão do pré-pedido (spec 2026-12-17-simulador-imprimir-pre-pedido) ──

/// <summary>
/// Tudo o que a folha precisa. <c>Comprador</c> = "183 - PEDRO VB" ("" sem comprador); <c>Prazo</c> = o do
/// cabeçalho, "028 dias" ("" fora da <c>PCPARCELASC</c>); <c>FornecedorDoCabecalho</c> = "1-COLGATE…", ou
/// "&lt;VARIOS&gt;" com mais de um fornecedor nos produtos (o <c>CASE</c> do tracer); <c>Obs</c> = as não vazias.
/// </summary>
public sealed record ImpressaoDoPrePedidoDto(
    long CodPrePedido,
    string Posicao,
    DateTime? DtLanc,
    string Comprador,
    string FornecedorDoCabecalho,
    string Prazo,
    IReadOnlyList<string> Obs,
    IReadOnlyList<PrazoDaFilialLidoDto> Prazos,
    IReadOnlyList<ItemDaImpressaoDto> Itens,
    IReadOnlyList<ContatoDaFilialDto> Contatos);

/// <summary>Um item da folha. <c>PesoBruto</c> e <c>Volume</c> já multiplicados pela quantidade.</summary>
public sealed record ItemDaImpressaoDto(
    int NroItem,
    int CodProd,
    string? Descricao,
    string CodFilial,
    string? RazaoFilial,
    string? CnpjFilial,
    int? CodFornec,
    string? Fornecedor,
    decimal QtPedida,
    decimal PrNet,
    decimal PrCompra,
    decimal PesoBruto,
    decimal Volume,
    decimal BnfDin,
    decimal BnfMerc,
    decimal PrFinal,
    decimal? QtUnitCx,
    string? CodFab,
    decimal? CodBarras);

/// <summary>Uma linha do quadro de agendamento: Fil, Contato, Email Agendamento e Email XML.</summary>
public sealed record ContatoDaFilialDto(string CodFilial, string? Fantasia, string? Contato, string? EmailAgendamento, string? EmailXml);

// ── Etapa 3: a exportação (spec 7.3) ──

/// <summary>Uma sugestão criada (ou já existente) no WinThor.</summary>
public sealed record SugestaoDto(string CodFilial, long NumSugestao);

/// <summary>
/// O resultado da exportação, pelo <c>Tipo</c>: <c>exportado</c> (com as sugestões), <c>naoLiberado</c>
/// (com a posição) ou <c>jaTemSugestao</c> (com as que já existiam, D17). Os três com 200, como a
/// gravação; só <c>exportado</c> gravou.
/// </summary>
public sealed record RespostaDaExportacaoDto(
    string Tipo,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? Posicao = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] IReadOnlyList<SugestaoDto>? Sugestoes = null);
