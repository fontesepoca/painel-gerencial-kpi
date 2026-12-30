namespace Epoca.Kpi.Api.Domain.Entities;

/// <summary>O cabeçalho da folha do pré-pedido (spec 2026-12-17-simulador-imprimir-pre-pedido).</summary>
public sealed class CabecalhoDaImpressao
{
    public long CodPrePedido { get; init; }
    public string Posicao { get; init; } = string.Empty;
    public DateTime? DtLanc { get; init; }

    /// <summary>Nulos sem comprador no fornecedor ou fora da <c>PCEMPR</c>.</summary>
    public int? CodComprador { get; init; }
    public string? NomeComprador { get; init; }

    /// <summary>Nula fora da <c>PCPARCELASC</c>.</summary>
    public string? DescricaoDoPlano { get; init; }

    public string? Obs1 { get; init; }
    public string? Obs2 { get; init; }
    public string? Obs3 { get; init; }
    public string? Obs4 { get; init; }
}

/// <summary>Um item da folha. Peso bruto e volume já vêm multiplicados pela quantidade, como no tracer.</summary>
public sealed class ItemDaImpressao
{
    public int NroItem { get; init; }
    public int CodProd { get; init; }
    public string? Descricao { get; init; }
    public string CodFilial { get; init; } = string.Empty;
    public string? RazaoFilial { get; init; }
    public string? CnpjFilial { get; init; }
    public int? CodFornec { get; init; }
    public string? Fornecedor { get; init; }
    public decimal QtPedida { get; init; }
    public decimal PrNet { get; init; }
    public decimal PrCompra { get; init; }
    public decimal PesoBruto { get; init; }
    public decimal Volume { get; init; }
    public decimal BnfDin { get; init; }
    public decimal BnfMerc { get; init; }
    public decimal PrFinal { get; init; }

    /// <summary>As unidades por caixa do cadastro. Nula sem cadastro: só a planilha a usa.</summary>
    public decimal? QtUnitCx { get; init; }

    /// <summary>O código do produto no fornecedor. Texto: tem letra e zero na frente.</summary>
    public string? CodFab { get; init; }

    /// <summary>O código de barras. No banco é NUMBER, e há cadastros que não são um código de barras.</summary>
    public decimal? CodBarras { get; init; }
}

/// <summary>Os contatos de uma filial para o quadro de agendamento (<c>PCFILIAL</c>).</summary>
public sealed class ContatoDaFilial
{
    public string CodFilial { get; init; } = string.Empty;
    public string? Fantasia { get; init; }
    public string? Contato { get; init; }
    public string? EmailAgendamento { get; init; }
    public string? EmailXml { get; init; }
}

/// <summary>Tudo o que o banco devolve para a folha.</summary>
public sealed record DadosDaImpressao(
    CabecalhoDaImpressao Cabecalho,
    IReadOnlyList<ItemDaImpressao> Itens,
    IReadOnlyList<ContatoDaFilial> Contatos);
